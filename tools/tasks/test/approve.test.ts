import { describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sweep } from "../src/daemon.ts";

const CLI = join(import.meta.dir, "../src/cli.ts");

function setup() {
  const home = mkdtempSync(join(tmpdir(), "approve-"));
  const store = join(home, ".config/herdr-app/data/tasks/tasks.json");
  mkdirSync(join(home, ".config/herdr-app/data/tasks"), { recursive: true });
  const w = { id: "w", name: "w", folder: home, schedule: null, steps: [
    { id: "s1", kind: "command", command: "echo a" }, { id: "s2", kind: "approval" }, { id: "s3", kind: "command", command: "echo b" },
  ] };
  writeFileSync(store, JSON.stringify({ version: 1, folders: { [home]: [w] } }));
  const env = { ...process.env, HERDR_TASKS_HOME: home } as Record<string, string | undefined>;
  delete env.HERDR_TASKS_STATE;
  delete env.HERDR_TASKS_DATA;
  const cli = (...args: string[]) => spawnSync("bun", [CLI, ...args], { env, encoding: "utf8" });
  const history = () => readFileSync(join(home, ".local/state/herdr/tasks/history.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  return { cli, history, home };
}

describe("approve", () => {
  test("approve continues the same run", () => {
    const { cli, history } = setup();
    const first = cli("run", "w", "--wait");
    expect(first.status).toBe(0);
    const run_id = JSON.parse(first.stdout).run_id;
    const waiting = new Set(history().map((l) => l.run_id));
    expect([...waiting]).toEqual([run_id]);
    expect(history().at(-1).status).toBe("waiting");

    const approved = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(approved.status).toBe(0);
    expect(approved.stderr).toBe("");
    const lines = history();
    expect(new Set(lines.map((l) => l.run_id)).size).toBe(1);
    expect(lines.map((l) => l.status)).toEqual(["running", "waiting", "running", "done"]);
    expect(lines[2].seen).toBe(false);
    const out = JSON.parse(approved.stdout);
    expect(out.run_id).toBe(run_id);
    expect(out.status).toBe("done");
    expect(out.steps.map((s: any) => `${s.id}:${s.status}`)).toEqual(["s1:done", "s2:done", "s3:done"]);
    const cur = cli("history", "--task", "w");
    expect(JSON.parse(cur.stdout)).toHaveLength(1);
  });

  test("approving a run that is not waiting is refused", () => {
    const { cli, history } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    expect(cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait").status).toBe(0);
    const count = history().length;
    for (const extra of [["--wait"], []]) {
      const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", ...extra);
      expect(again.status).toBe(1);
      expect(again.stderr).toContain("is not waiting");
    }
    expect(cli("run", "w", "--from", "s1", "--retry-of", run_id, "--approve").stderr).toContain("is not an approval step");
    expect(cli("run", "w", "--approve").stderr).toContain("--approve needs --from");
    expect(history().length).toBe(count);
  });

  test("a second approval while one holds the claim is refused; a dead claim is taken over", () => {
    const { cli, history, home } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const runs = join(home, ".local/state/herdr/tasks/runs");
    mkdirSync(runs, { recursive: true });
    const claim = join(runs, `${run_id}.s2.approve`);
    writeFileSync(claim, String(process.pid)); // this test process is alive
    const count = history().length;
    const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(again.status).toBe(1);
    expect(again.stderr).toContain("already being approved");
    expect(history().length).toBe(count);
    writeFileSync(claim, "999999999"); // no such process
    expect(cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait").status).toBe(0);
  });
});

test("retry from an unknown step fails instead of rerunning everything", async () => {
  const { executeTask } = await import("../src/exec.ts");
  const r = await executeTask({ id: "x", name: "x", folder: "/tmp", schedule: null, steps: [{ id: "a", kind: "command", command: "echo hi" }] } as any, { from: "zzz", seed: {} });
  expect(r.status).toBe("failed");
  expect(r.error).toContain("unknown step");

});

test("an empty claim file is held while fresh", () => {
    const { cli, home } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const runs = join(home, ".local/state/herdr/tasks/runs");
    mkdirSync(runs, { recursive: true });
    writeFileSync(join(runs, `${run_id}.s2.approve`), "");
    const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(again.stderr).toContain("already being approved");
});

test("a retry that keeps a failed continue-step ends failed with an error and a non-zero exit", async () => {
  const { executeTask } = await import("../src/exec.ts");
  const task: any = { id: "t", name: "t", folder: process.cwd(), kind: "workflow", steps: [{ id: "s1", kind: "command", command: "exit 3", onFailure: "continue" }, { id: "s2", kind: "command", command: "true" }] };
  const first = await executeTask(task, {});
  const r = await executeTask(task, { from: "s2", seed: first.results });
  expect(r.status).toBe("failed");
  expect(r.exit_code).not.toBe(0);
  expect(r.error).toBeTruthy();
});

describe("reject", () => {
  test("reject ends a waiting run as cancelled", () => {
    const { cli, history } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const r = cli("reject", run_id, "--step", "s2");
    expect(r.status).toBe(0);
    expect(r.stderr).toBe("");
    expect(JSON.parse(r.stdout)).toEqual({ run_id, status: "cancelled" });
    const last = history().at(-1);
    expect(last.status).toBe("cancelled");
    expect(last.reason).toBe("rejected at step s2");
    expect(last.seen).toBe(true);
    expect(last.steps.map((s: any) => `${s.id}:${s.status}:${s.reason ?? ""}`)).toEqual(["s1:done:", "s2:skipped:rejected", "s3:skipped:approval rejected"]);
    const cur = JSON.parse(cli("history", "--task", "w").stdout);
    expect(cur).toHaveLength(1);
    expect(cur[0].status).toBe("cancelled");
    const again = cli("run", "w", "--from", "s2", "--retry-of", run_id, "--approve", "--wait");
    expect(again.status).toBe(1);
    expect(again.stderr).toContain("is not waiting");
  });

  test("rejecting a run that is not waiting, or at another step, is refused", () => {
    const { cli, history } = setup();
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    const count = history().length;
    expect(cli("reject", run_id).stderr).toContain("reject needs --step");
    const other = cli("reject", run_id, "--step", "s1");
    expect(other.status).toBe(1);
    expect(other.stderr).toContain(`run ${run_id} is not waiting at step s1`);
    expect(cli("reject", "nope", "--step", "s2").stderr).toContain("run nope is not waiting");
    expect(cli("reject").stderr).toContain("reject needs a run id");
    expect(history().length).toBe(count);
    expect(cli("reject", run_id, "--step", "s2").status).toBe(0);
    expect(history().length).toBe(count + 1);
    const second = cli("reject", run_id, "--step", "s2");
    expect(second.status).toBe(1);
    expect(second.stderr).toContain("is not waiting");
  });
});

/** A temp store with these tasks, the CLI on it, and a way to wait for a history line. */
function box(tasks: (home: string) => object[]) {
  const home = mkdtempSync(join(tmpdir(), "events-cli-"));
  mkdirSync(join(home, ".config/herdr-app/data/tasks"), { recursive: true });
  writeFileSync(join(home, ".config/herdr-app/data/tasks/tasks.json"), JSON.stringify({ version: 1, folders: { [home]: tasks(home) } }));
  const env = { ...process.env, HERDR_TASKS_HOME: home, HERDR_TASKS_TICK_MS: "50" } as Record<string, string | undefined>;
  delete env.HERDR_TASKS_STATE;
  delete env.HERDR_TASKS_DATA;
  const state = join(home, ".local/state/herdr/tasks");
  const historyFile = join(state, "history.jsonl");
  const cli = (...args: string[]) => spawnSync(process.execPath, [CLI, ...args], { env, encoding: "utf8" });
  const start = (...args: string[]) => spawn(process.execPath, [CLI, ...args], { env, stdio: "ignore" });
  const history = () => (existsSync(historyFile) ? readFileSync(historyFile, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
  const until = async (find: (lines: any[]) => any) => {
    for (let i = 0; i < 200; i++) { const found = find(history()); if (found) return found; await Bun.sleep(25); }
    throw new Error(`timed out; history: ${JSON.stringify(history())}`);
  };
  return { home, state, historyFile, cli, start, history, until };
}
const ended = (child: ReturnType<typeof spawn>) => new Promise((res) => child.once("exit", res));

describe("event runs", () => {
  const title = 'echo "title=$HERDR_EVENT_TITLE"';
  const hook = (home: string) => [{ id: "h", name: "h", folder: home, schedule: { on: { source: "ci" } }, steps: [
    { id: "s1", kind: "command", command: title }, { id: "s2", kind: "approval" }, { id: "s3", kind: "command", command: title },
  ] }];

  test("approve restores the event of the run", async () => {
    const { cli, start, history, until, state } = box(hook);
    const daemon = start("daemon");
    try {
      expect(cli("emit", "--source", "ci", "--title", "red build").status).toBe(0);
      const waiting = await until((h) => h.find((l) => l.status === "waiting"));
      const first = history()[0];
      expect(first).toMatchObject({ status: "running", trigger: "event", event: { source: "ci", title: "red build" } });
      const saved = () => JSON.parse(readFileSync(join(state, "runs", `${waiting.run_id}.json`), "utf8"));
      await until(() => existsSync(join(state, "runs", `${waiting.run_id}.json`)));
      expect(saved().event.title).toBe("red build");

      const approved = cli("run", "h", "--from", "s2", "--retry-of", waiting.run_id, "--approve", "--wait");
      expect(approved.status).toBe(0);
      expect(JSON.parse(approved.stdout).steps[2].tail).toBe("title=red build");
      expect(saved().event.title).toBe("red build");

      // A Retry is a run started by hand that is still an event run.
      const retried = JSON.parse(cli("run", "h", "--from", "s3", "--retry-of", waiting.run_id, "--wait").stdout);
      expect(retried.steps[2].tail).toBe("title=red build");
      expect(history().find((l) => l.run_id === retried.run_id)).toMatchObject({ trigger: "manual", event: { title: "red build" } });
    } finally {
      daemon.kill("SIGTERM");
      await ended(daemon);
    }
  }, 20_000);

  test("an expired approval cannot be approved", () => {
    const { cli, history, historyFile } = box((home) => [{ id: "w", name: "w", folder: home, schedule: null, steps: [
      { id: "s1", kind: "approval", expiresHours: 0.000001 }, { id: "s2", kind: "command", command: "echo b" },
    ] }]);
    const run_id = JSON.parse(cli("run", "w", "--wait").stdout).run_id;
    Bun.sleepSync(20);
    const count = history().length;
    for (const extra of [["--wait"], []]) {
      const late = cli("run", "w", "--from", "s1", "--retry-of", run_id, "--approve", ...extra);
      expect(late.status).toBe(1);
      expect(late.stderr).toContain("its approval expired");
    }
    expect(history().length).toBe(count);
    // The daemon closes it from a minute after its time.
    const at = Date.parse(history().at(-1).expires_at);
    sweep(historyFile, at + 59_000);
    expect(history().length).toBe(count);
    expect(sweep(historyFile, at + 60_000)).toEqual([]);
    expect(history().at(-1)).toMatchObject({ run_id, status: "cancelled", seen: false, at: history()[count - 1].at });
    expect(cli("run", "w", "--from", "s1", "--retry-of", run_id, "--approve", "--wait").stderr).toContain("is not waiting");
  });

  test("stop refuses a run that is not running", () => {
    const { cli, state } = box(hook);
    const run_id = JSON.parse(cli("run", "h", "--wait").stdout).run_id;
    for (const id of [run_id, "nope"]) {
      const r = cli("stop", id);
      expect(r.status).toBe(1);
      expect(r.stderr).toContain(`run ${id} is not running`);
      expect(existsSync(join(state, "runs", `${id}.stop`))).toBe(false);
    }
    expect(cli("stop").stderr).toContain("stop needs a run id or --all");
    expect(JSON.parse(cli("stop", "--all").stdout)).toEqual({ stopping: [] });
  });

  test("stop ends runs of the daemon and runs started by hand", async () => {
    const { cli, start, history, until, state } = box((home) => [
      { id: "h", name: "h", folder: home, schedule: { on: {} }, steps: [{ id: "s1", kind: "command", command: "sleep 30" }] },
      { id: "m", name: "m", folder: home, schedule: null, steps: [{ id: "s1", kind: "command", command: "sleep 30" }] },
    ]);
    const daemon = start("daemon");
    const manual = start("run", "m", "--wait");
    try {
      cli("emit", "--source", "ci", "--title", "x");
      await until((h) => h.filter((l) => l.status === "running").length === 2);
      expect(JSON.parse(cli("stop", "--all").stdout).stopping).toHaveLength(2);
      await until((h) => h.filter((l) => l.status === "cancelled").length === 2);
      for (const l of history().filter((l) => l.status === "cancelled")) expect(l).toMatchObject({ exit_code: 130, error: "stopped" });
      for (const l of history().filter((l) => l.status === "cancelled")) expect(existsSync(join(state, "runs", `${l.run_id}.stop`))).toBe(false);
    } finally {
      daemon.kill("SIGTERM");
      manual.kill("SIGTERM");
      await ended(daemon);
    }
  }, 20_000);
});
