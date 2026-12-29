#!/usr/bin/env bun
// herdr-tasks: scheduler for workflows: shell commands, scripts and agent prompts as steps (see NOTICE.md for the design it is ported from).
//
//   herdr-tasks daemon [--standby]        run the scheduler (the login service does this)
//   herdr-tasks ls --json                 our tasks with next run and last run, and the scheduler's pid (0 = stopped)
//   herdr-tasks history --json [--task id] [--limit n]
//   herdr-tasks run <task-id> [--wait|--foreground]    run a task now (detached unless --wait or --foreground)
//   herdr-tasks run <id> --from <step> --retry-of <run> [--approve]   resume at a step; with --approve the step is an approval step and the waiting run continues under its own run id
//   herdr-tasks reject <run-id> --step <step>   end a run waiting at that approval step: it becomes "cancelled" and the steps after it do not run
//   herdr-tasks pause|resume <task-id> | --all     pause one task, or every task (a global flag the daemon honours)
//   herdr-tasks stop <run-id> | --all     ask running runs to stop: the step's processes are killed and the run ends "cancelled"
//   herdr-tasks emit --source <name> [--kind k] [--key k] [--title t] [--body-file f | -] [--url u] [--ref r] [--folder d]
//                                         send an event to the hooks; a repeated key is ignored; prints {id, duplicate}
//   herdr-tasks events [--limit n]        the latest events, one JSON object per line, with the hooks each was queued for
//   herdr-tasks worktrees prune           remove clean worktrees that never got commits of their own
//   herdr-tasks import-automations [file] [--dry-run] one-time import of a herdr-automations automations.yaml
//   herdr-tasks own <owner> <file> | <owner> --remove   sync the tasks a mod owns ({"folder","tasks":[...]}, ids start "<owner>."); idempotent, user fields kept
//   herdr-tasks seen <run-id> | --all     mark runs as read
//   herdr-tasks next "<cron>" [--count n] --json     validate a cron and list the next runs
//   herdr-tasks service install|uninstall|status
//   herdr-tasks ask --agent a [--model m] [--effort e] [--prompt-file f] [--timeout s]   one headless question (prompt on stdin or in a file), answer as JSON; used by the Inbox
//   herdr-tasks version

import { spawn } from "node:child_process";
import { runDaemon, lockHolder, writeRunDocument, writeRunResults, readRunResults, loadState } from "./daemon.ts";
import { executeTask } from "./exec.ts";
import { append, expired, latest, markSeen, newRunId, rejection } from "./history.ts";
import { accept, recentEvents, summary } from "./events.ts";
import { cronProblem, nextRuns } from "./cron.ts";
import { nextRun } from "./schedule.ts";
import { paths, stopFile } from "./paths.ts";
import * as service from "./service.ts";
import { applyOwned, loadTasks, setPaused, type Task } from "./tasks.ts";
import { pruneWorktrees } from "./worktree.ts";
import { importAutomations } from "./import.ts";
import { HEADLESS } from "./agents.ts";
import { runArgv } from "./runner.ts";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

const VERSION = "0.1.0";
const args = process.argv.slice(2);
const flag = (n: string) => args.includes(n);
const opt = (n: string) => { const i = args.indexOf(n); const v = i >= 0 ? args[i + 1] : undefined; return v !== undefined && v.startsWith("--") ? undefined : v; };
/** A non-negative integer option, `dflt` when absent; anything else is an error instead of an empty result. */
const intOpt = (n: string, dflt: number, max = Infinity) => { const v = opt(n); if (v === undefined) return dflt; const k = Number(v); if (!Number.isInteger(k) || k < 0) die(`${n} needs a non-negative integer, got "${v}"`); return Math.min(k, max); };
const json = (v: unknown) => console.log(JSON.stringify(v, null, 2));
const die = (m: string, code = 1): never => { console.error(`error: ${m}`); process.exit(code); };

const p = paths();
const [cmd, sub] = args;

/**
 * Start a detached copy of ourselves and answer at once (exec-style callers give up after 30 s).
 * `hc exec` (the panel on a remote machine) kills everything in its cgroup when it returns, even a setsid child:
 * on Linux with systemd the copy goes into its own user unit, which outlives the call.
 */
function detach(argvTail: string[], answer: unknown) {
  const argv = [process.execPath, process.argv[1], ...argvTail];
  const unit = process.platform === "linux" && !process.env.HERDR_TASKS_NO_SYSTEMD && Bun.which("systemd-run");
  const child = unit
    ? spawn(unit, ["--user", "--collect", "--quiet", ...Object.entries(process.env).filter(([k, v]) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) && !/^(HC_SCOPE|INVOCATION_ID|JOURNAL_STREAM|NOTIFY_SOCKET|MAINPID|LISTEN_\w+|SYSTEMD_EXEC_PID)$/.test(k) && v !== undefined && !v.includes("\n")).map(([k, v]) => `--setenv=${k}=${v}`), "--", ...argv], { detached: true, stdio: "ignore", env: process.env })
    : spawn(argv[0], argv.slice(1), { detached: true, stdio: "ignore", env: process.env });
  child.unref();
  json(answer);
}

/** Two Approve calls in the same instant both pass the `waiting` check in `run`; only the one that creates this claim file continues. A claim whose process is gone is taken over. */
function claimApproval(runsDir: string, runId: string, step: string): boolean {
  mkdirSync(runsDir, { recursive: true });
  const file = join(runsDir, `${runId}.${step}.approve`);
  for (let i = 0; i < 2; i++) {
    try { writeFileSync(file, String(process.pid), { flag: "wx" }); return true; } catch (e: any) {
      if (e?.code !== "EEXIST") throw e;
      const pid = Number(readFileSync(file, "utf8"));
      let alive = false;
      if (!Number.isInteger(pid) || pid <= 0) alive = Date.now() - statSync(file).mtimeMs < 5000; // empty or half-written: its owner is still starting
      else try { process.kill(pid, 0); alive = true; } catch { /* gone */ }
      if (alive) return false;
      rmSync(file, { force: true });
    }
  }
  return false;
}

/** Run a task in this process, record it in history and exit with its status. Shared by `run`. */
async function runNow(task: Task, o: { from?: string; retryOf?: string; approve?: boolean; wait?: boolean }): Promise<never> {
  const { from, retryOf, approve } = o;
  const prior = retryOf ? readRunResults(p.runs, retryOf) : null;
  if (from && !prior?.results) die(`run ${retryOf ?? "(none)"} has no saved results to resume from`);
  // Approve continues the waiting run under its own id (one record: waiting, then running, then done); anything else is a new run.
  const run_id = approve ? retryOf! : newRunId(task.id);
  if (approve && !claimApproval(p.runs, run_id, from!)) die(`run ${run_id} is already being approved`);
  // A run of an event stays one when retried or approved: the event comes back with the saved results.
  const event = prior?.event;
  const about = event ? { event: summary(event) } : {};
  const stop = stopFile(p.runs, run_id);
  rmSync(stop, { force: true }); // a stop that came too late for the part of this run before its approval
  if (approve) append(p.history, { run_id, task: task.id, name: task.name, status: "running", pid: process.pid, seen: false });
  else append(p.history, { run_id, task: task.id, name: task.name, status: "running", trigger: "manual", ...about, started: new Date().toISOString(), pid: process.pid });
  const { output, results, ...res } = await executeTask(task, {
    worktrees: p.worktrees, tasks: loadTasks(p.tasks), event, stopped: () => existsSync(stop),
    ...(from ? { from, seed: prior?.results, reuse: prior?.worktree && prior.branch ? { path: prior.worktree, branch: prior.branch } : undefined } : {}),
    ...(approve ? { approve: from } : {}),
  });
  rmSync(stop, { force: true });
  if (results) writeRunResults(p.runs, run_id, { results, worktree: res.worktree, branch: res.branch, event });
  // An approval continues the waiting run under its own id: keep the document of the steps that ran before it.
  let doc = output;
  if (doc && approve) { try { doc = `${readFileSync(`${p.runs}/${run_id}.md`, "utf8").trimEnd()}\n\n---\n\n## After approval\n\n${doc}`; } catch {} }
  append(p.history, { run_id, task: task.id, name: task.name, ...res, ...(doc ? { output_file: writeRunDocument(p.runs, run_id, doc) } : {}) });
  if (o.wait) json({ run_id, ...res });
  process.exit(res.status === "done" || res.status === "waiting" ? 0 : 1);
}

async function main() {
  switch (cmd) {
    case "version": console.log(VERSION); return;

    case "ask": {
      // A one-shot question for other tools (the Inbox classifier): no tools are needed, so it runs read-only from an empty
      // temp dir. Prompt on stdin; prints {answer, error?}. Same agent table as scheduled prompts.
      const agent = opt("--agent") ?? "claude";
      const h = HEADLESS[agent] ?? die(`agent "${agent}" has no headless mode`);
      const file = opt("--prompt-file"); // exec-style callers cannot pipe stdin
      const prompt = (file ? readFileSync(file, "utf8") : await Bun.stdin.text()).trim() || die("ask needs the prompt on stdin or --prompt-file");
      const cwd = mkdtempSync(join(tmpdir(), "herdr-ask-"));
      try {
        const o = await runArgv(h.argv(prompt, { model: opt("--model") || undefined, effort: opt("--effort") || undefined, permission: "read-only" }), { cwd, timeoutMs: intOpt("--timeout", 60) * 1000 });
        const r = h.read(o.stdout);
        json({ answer: r.answer, ...(o.error || r.error || o.failed ? { error: o.error ?? r.error ?? (o.stderr.trim().slice(-300) || `exit ${o.exit_code}`) } : {}) });
        process.exitCode = o.failed || r.error ? 1 : 0; // not process.exit(): the finally must remove the temp dir
        return;
      } finally { rmSync(cwd, { recursive: true, force: true }); }
    }

    case "daemon": await runDaemon({ standby: flag("--standby"), tickMs: process.env.HERDR_TASKS_TICK_MS ? Number(process.env.HERDR_TASKS_TICK_MS) : undefined }); return;

    case "ls": {
      const runs = latest(p.history);
      const now = new Date();
      const state = loadState(p.stateFile);
      json({
        scheduler: lockHolder(p.lock),
        paused_all: existsSync(p.pauseFlag),
        tasks: loadTasks(p.tasks).map((t) => ({
          id: t.id, name: t.name, kind: t.kind, folder: t.folder, cron: t.schedule?.cron ?? null, ...(t.schedule?.at ? { at: t.schedule.at } : {}), ...(t.schedule?.on ? { on: t.schedule.on } : {}), paused: Boolean(t.paused),
          next: t.paused ? null : (t.schedule?.cron ? nextRun(t.schedule.cron, now) : t.schedule?.at ? nextRun({ at: t.schedule.at, last: state.last[t.id] }, now) : null)?.toISOString() ?? null,
          last: runs.find((r) => r.task === t.id && r.status !== "running" && r.status !== "skipped") ?? null,
        })),
      });
      return;
    }

    case "history": {
      const task = opt("--task");
      const limit = intOpt("--limit", 200);
      json(latest(p.history).filter((r) => !task || r.task === task).slice(0, limit));
      return;
    }

    case "run": {
      const id = sub ?? die("run needs a task id");
      const task = loadTasks(p.tasks).find((t) => t.id === id) ?? die(`no task "${id}"`);
      // Retry: `--from <step-id> --retry-of <run-id>` resumes a workflow at a step with the earlier run's results and worktree.
      // Approve: the same, for the approval step a run is waiting at; that run continues under its own run id.
      const from = opt("--from"), retryOf = opt("--retry-of"), approve = flag("--approve");
      if (approve) {
        if (!from || !retryOf) die("--approve needs --from <approval step> and --retry-of <run>");
        if (task.steps.find((s) => s.id === from)?.kind !== "approval") die(`step ${from} is not an approval step`);
        const waiting = latest(p.history).find((r) => r.run_id === retryOf);
        if (!waiting || waiting.task !== id || waiting.status !== "waiting") die(`run ${retryOf} is not waiting`);
        if (expired(waiting, Date.now())) die(`run ${retryOf} can no longer be approved: its approval expired`);
      }
      if (!flag("--wait") && !flag("--foreground")) return detach(["run", id, "--foreground", ...args.slice(2).filter((a) => a !== "--wait" && a !== "--foreground")], { started: true, task: id });
      await runNow(task, { from, retryOf, approve, wait: flag("--wait") });
      return;
    }

    case "reject": {
      // Reject: a run waiting at an approval step ends there as "cancelled". Nothing runs, so it answers at once.
      const runId = sub ?? die("reject needs a run id and --step <approval step>");
      const step = opt("--step") ?? die("reject needs --step <approval step>");
      const rec = rejection(latest(p.history).find((r) => r.run_id === runId), runId, step);
      if (typeof rec === "string") die(rec);
      append(p.history, rec);
      json({ run_id: runId, status: "cancelled" });
      return;
    }

    case "pause":
    case "resume": {
      const paused = cmd === "pause";
      if (flag("--all")) {
        mkdirSync(dirname(p.pauseFlag), { recursive: true });
        if (paused) writeFileSync(p.pauseFlag, new Date().toISOString());
        else rmSync(p.pauseFlag, { force: true });
        return;
      }
      if (!setPaused(p.tasks, sub ?? die(`${cmd} needs a task id or --all`), paused)) die(`no task "${sub}"`);
      return;
    }

    case "stop": {
      // The process running the step watches for the file, so this answers at once.
      const running = latest(p.history).filter((r) => r.status === "running").map((r) => r.run_id);
      const ids = flag("--all") ? running : [sub ?? die("stop needs a run id or --all")];
      if (!flag("--all") && !running.includes(ids[0])) die(`run ${ids[0]} is not running`);
      mkdirSync(p.runs, { recursive: true });
      for (const id of ids) writeFileSync(stopFile(p.runs, id), new Date().toISOString());
      json({ stopping: ids });
      return;
    }

    case "emit": {
      // Flags and values in pairs: a title or a reference may itself start with dashes.
      const names = ["source", "kind", "key", "title", "body-file", "url", "ref", "folder"];
      const f: Record<string, string> = {};
      for (let i = 1; i < args.length; i += 2) {
        const name = args[i].replace(/^--/, "");
        if (!args[i].startsWith("--") || !names.includes(name)) die(`emit does not take "${args[i]}"`);
        f[name] = args[i + 1] ?? die(`${args[i]} needs a value`);
      }
      const source = f.source || die("emit needs --source <name>");
      if (source === "herdr") die('the source "herdr" is kept for Herdr\'s own events');
      const file = f["body-file"];
      const body = file === undefined ? "" : file === "-" ? await Bun.stdin.text() : readFileSync(file, "utf8");
      json(accept(p.events, { source, kind: f.kind, key: f.key, title: f.title, body, url: f.url, ref: f.ref, folder: f.folder }));
      return;
    }

    case "events": {
      for (const e of recentEvents(p.events, intOpt("--limit", 20))) console.log(JSON.stringify(e));
      return;
    }

    case "worktrees": {
      if (sub !== "prune") die("worktrees needs: prune");
      json(await pruneWorktrees(p.worktrees));
      return;
    }

    case "import-automations": {
      const file = sub && !sub.startsWith("--") ? sub : join(p.home, ".config/herdr/plugins/config/dnzzl.automations/automations.yaml");
      if (!existsSync(file)) die(`no such file: ${file}`);
      const parsed = (Bun as any).YAML.parse(readFileSync(file, "utf8"));
      const store = existsSync(p.tasks) ? JSON.parse(readFileSync(p.tasks, "utf8")) : { version: 1, folders: {} };
      const { store: next, report } = importAutomations(parsed, store, p.home);
      if (!flag("--dry-run") && report.added.length) {
        mkdirSync(dirname(p.tasks), { recursive: true });
        const tmp = `${p.tasks}.tmp`;
        writeFileSync(tmp, JSON.stringify(next, null, 2) + "\n");
        renameSync(tmp, p.tasks);
      }
      json({ file, dryRun: flag("--dry-run"), ...report });
      return;
    }

    case "own": {
      const owner = sub && !sub.startsWith("--") ? sub : die("own needs an owner and a file, or --remove");
      if (flag("--remove")) {
        if (!existsSync(p.tasks)) return;
        const wrote = applyOwned(p.tasks, owner, { folder: "@*", tasks: [] });
        console.log(wrote ? `removed ${owner}.* tasks` : "nothing to remove");
        return;
      }
      const file = args[2] && !args[2].startsWith("--") ? args[2] : die("own needs an owner and a file, or --remove");
      if (!existsSync(file)) die(`no such file: ${file}`);
      const spec = JSON.parse(readFileSync(file, "utf8"));
      console.log(applyOwned(p.tasks, owner, spec) ? `synced ${owner}.* tasks` : "unchanged");
      return;
    }

    case "seen": {
      if (flag("--all")) markSeen(p.history, latest(p.history).filter((r) => r.status !== "running" && !r.seen).map((r) => r.run_id));
      else markSeen(p.history, [sub ?? die("seen needs a run id or --all")]);
      return;
    }

    case "next": {
      const expr = sub ?? die("next needs a cron expression");
      const problem = cronProblem(expr);
      if (problem) { json({ problem }); process.exit(1); }
      json({ next: nextRuns(expr, new Date(), intOpt("--count", 3, 100)).map((d) => d.toISOString()) });
      return;
    }

    case "service": {
      if (sub === "install") {
        const exe = process.env.HERDR_TASKS_BIN ?? process.argv[1].replace(/src\/cli\.ts$/, "bin/herdr-tasks");
        const env: Record<string, string> = { HOME: p.home, PATH: process.env.PATH ?? "/usr/local/bin:/usr/bin:/bin" };
        for (const k of ["HERDR_TASKS_STATE", "HERDR_TASKS_DATA"]) if (process.env[k]) env[k] = process.env[k]!;
        console.log(`installed ${service.install({ exe, logs: p.log, env })}`);
      } else if (sub === "uninstall") { service.uninstall(); console.log("uninstalled"); }
      else if (sub === "status") json({ ...service.status(), scheduler: lockHolder(p.lock) });
      else die("service needs install, uninstall or status");
      return;
    }

    default:
      console.log("usage: herdr-tasks daemon|ls|history|run|reject|pause|resume|stop|emit|events|worktrees|import-automations|own|seen|next|service|ask|version (see the header of src/cli.ts)");
      process.exit(cmd ? 2 : 0);
  }
}

main().catch((e) => die(e instanceof Error ? e.message : String(e)));
