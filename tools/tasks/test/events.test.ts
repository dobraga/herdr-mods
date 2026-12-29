import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { accept, loadEvent, matches, recentEvents } from "../src/events.ts";
import { herdrWatcher, lineReader, wantsHerdr } from "../src/herdr-events.ts";
import type { Task } from "../src/tasks.ts";

const CLI = join(import.meta.dir, "../src/cli.ts");
const tmp = () => mkdtempSync(join(tmpdir(), "mail-"));
const NOW = Date.parse("2026-08-10T08:00:10Z");

/** `herdr-tasks` with a temp state dir. */
function cliEnv() {
  const home = tmp();
  const env = { ...process.env, HERDR_TASKS_HOME: home } as Record<string, string | undefined>;
  delete env.HERDR_TASKS_STATE;
  delete env.HERDR_TASKS_DATA;
  const run = (args: string[], input?: string) => Bun.spawnSync([process.execPath, CLI, ...args], { env, stdin: input === undefined ? undefined : Buffer.from(input) });
  const spawn = (args: string[]) => Bun.spawn([process.execPath, CLI, ...args], { env, stdout: "pipe" });
  return { home, run, spawn, dir: join(home, ".local/state/herdr/tasks/events") };
}

describe("mailbox", () => {
  test("the same key is accepted once", () => {
    const dir = tmp();
    const first = accept(dir, { source: "ci", key: "1", title: "a" }, NOW);
    expect(first.duplicate).toBe(false);
    expect(accept(dir, { source: "ci", key: "1", title: "changed" }, NOW + 86_400_000)).toEqual({ id: first.id, duplicate: true });
    expect(loadEvent(dir, first.id)!.title).toBe("a");
    expect(accept(dir, { source: "other", key: "1" }, NOW).duplicate).toBe(false);
    expect(readdirSync(dir).filter((f) => f.endsWith(".tmp"))).toEqual([]);
  });

  test("without a key the same fields in the same minute are one event", () => {
    const dir = tmp();
    expect(accept(dir, { source: "ci", title: "a" }, NOW).duplicate).toBe(false);
    expect(accept(dir, { source: "ci", title: "a" }, NOW + 40_000).duplicate).toBe(true);
    expect(accept(dir, { source: "ci", title: "b" }, NOW).duplicate).toBe(false);
    expect(accept(dir, { source: "ci", title: "a" }, NOW + 60_000).duplicate).toBe(false);
  });

  test("a long body and title are cut and leading dashes go from the title", () => {
    const dir = tmp();
    const { id } = accept(dir, { source: "ci", title: " -- --help " + "x".repeat(400), body: "y".repeat(30_000) }, NOW);
    const e = loadEvent(dir, id)!;
    expect(e.title).toStartWith("help x");
    expect(e.title).toHaveLength(300);
    expect(e.body).toHaveLength(20_000);
  });

  test("a hook matches by source, kind and text, the folder included", () => {
    const task = (on?: object) => ({ id: "a", name: "a", kind: "workflow", folder: "/p", steps: [], schedule: on ? { on } : null }) as Task;
    const event = { id: "e", source: "ci", kind: "red", title: "Build", body: "main failed", folder: "/src/App" };
    expect(matches(task(), event)).toBe(false);
    expect(matches(task({ source: "ci", kinds: [], contains: "" }), event)).toBe(true);
    expect(matches(task({ kinds: ["green"] }), event)).toBe(false);
    for (const contains of ["BUILD", "Failed", "src/app"]) expect(matches(task({ contains }), event)).toBe(true);
    expect(matches(task({ contains: "deploy" }), event)).toBe(false);
  });

  test("emit puts an event in the mailbox and events lists it, newest first", () => {
    const { run, dir } = cliEnv();
    const first = run(["emit", "--source", "ci", "--kind", "red", "--key", "7", "--title", "--broken", "--body-file", "-", "--url", "u", "--ref", "r", "--folder", "/p"], "line one\nline two");
    expect(first.exitCode).toBe(0);
    const { id, duplicate } = JSON.parse(first.stdout.toString());
    expect(duplicate).toBe(false);
    expect(loadEvent(dir, id)).toMatchObject({ source: "ci", kind: "red", key: "7", title: "broken", body: "line one\nline two", url: "u", ref: "r", folder: "/p" });
    Bun.sleepSync(5);
    expect(run(["emit", "--source", "ci", "--title", "later"]).exitCode).toBe(0);
    const lines = run(["events"]).stdout.toString().trim().split("\n").map((l) => JSON.parse(l));
    expect(lines.map((l) => l.title)).toEqual(["later", "broken"]);
    expect(Object.keys(lines[1])).toEqual(["id", "at", "source", "kind", "title", "hooks"]);
    expect(run(["events", "--limit", "1"]).stdout.toString().trim().split("\n")).toHaveLength(1);
    expect(recentEvents(dir, 0)).toEqual([]);
  });

  test("emit refuses the Herdr source, a missing source and unknown flags", () => {
    const { run } = cliEnv();
    for (const [args, why] of [
      [["--source", "herdr"], "kept for Herdr"], [["--title", "x"], "needs --source"],
      [["--source", "ci", "--titel", "x"], 'does not take "--titel"'], [["--source", "ci", "--title"], "needs a value"],
    ] as [string[], string][]) {
      const r = run(["emit", ...args]);
      expect(r.exitCode).toBe(1);
      expect(r.stderr.toString()).toContain(why);
    }
  });

  test("two emit processes racing on one key give one event", async () => {
    const { spawn, dir } = cliEnv();
    const both = [1, 2].map(() => spawn(["emit", "--source", "ci", "--key", "same", "--title", "t"]));
    const answers = await Promise.all(both.map(async (p) => JSON.parse(await new Response(p.stdout).text())));
    expect(answers.map((a) => a.duplicate).sort()).toEqual([false, true]);
    expect(answers[0].id).toBe(answers[1].id);
    expect(readdirSync(dir)).toEqual([`${answers[0].id}.json`]);
  });
});

// The shapes of `hc events` 0.1.23, with made-up values; the last line is cut off.
const status = (terminal: string, state: string, status_ms: number, extra: object = {}) =>
  JSON.stringify({ jsonrpc: "2.0", method: "event", params: { type: "status", terminal, seq: status_ms, data: { records: {}, reported: true, status: { app: "claude", state, ...extra }, status_ms } } });
const created = (terminal: string, data: object) => JSON.stringify({ jsonrpc: "2.0", method: "event", params: { type: "created", terminal, seq: 1, data } });
const snapshot = JSON.stringify({ channel: null, seq: 10, terminals: [
  { address: "t1", created_ms: 100, cwd: "/src/app", parent: null, title: "shell", state: "live", status: { app: "claude", state: "done", title: "Fix login", msg: "old answer" }, status_ms: 5 },
  { address: "t2", created_ms: 200, cwd: "/src/app", parent: "t1", title: "helper", state: "live", status: { app: "claude", state: "working" }, status_ms: 6 },
  { address: "t3", created_ms: 300, cwd: "/src/lib", parent: null, title: "plain", state: "live", status: null, status_ms: null },
] });
const read = (lines: string[]) => { const line = lineReader(); return lines.map(line).filter(Boolean); };

describe("Herdr events", () => {
  test("a herdr status line becomes an event", () => {
    const cut = status("t1", "error", 30).slice(0, 60);
    expect(read([
      snapshot,
      status("t1", "working", 20),
      status("t1", "blocked", 21, { msg: "May I run it?" }),
      created("t4", { created_ms: 400, cwd: "/src/new", parent: null }),
      status("t4", "done", 22, { title: "New work", msg: "All done." }),
      cut,
    ])).toEqual([
      { source: "herdr", kind: "blocked", key: "t1:100:21", title: "Fix login", body: "May I run it?", ref: "t1", folder: "/src/app" },
      { source: "herdr", kind: "done", key: "t4:400:22", title: "New work", body: "All done.", ref: "t4", folder: "/src/new" },
    ]);
  });

  test("the first snapshot, sub-agents and working states give no event", () => {
    expect(read([
      snapshot,
      status("t1", "done", 5), // the status the snapshot had, sent again
      status("t2", "done", 40),
      created("t5", { created_ms: 500, cwd: "/src/app", parent: "t1" }),
      status("t5", "blocked", 41),
      status("t3", "working", 42),
      status("t3", "idle", 43),
      status("unknown", "done", 44),
      JSON.stringify({ jsonrpc: "2.0", method: "heartbeat" }),
      JSON.stringify({ jsonrpc: "2.0", method: "event", params: { type: "removed", terminal: "t3", seq: 9, data: {} } }),
      status("t3", "done", 45),
      "not json",
      "null",
    ])).toEqual([]);
  });

  test("Herdr is listened to only for a hook that is not paused", () => {
    const task = (source: string, paused = false) => ({ id: "a", name: "a", kind: "workflow", folder: "/p", steps: [], paused, schedule: { on: { source } } }) as Task;
    expect(wantsHerdr([task("herdr")])).toBe(true);
    expect(wantsHerdr([task("herdr", true), task("ci"), task("")])).toBe(false);
  });

  test("the watcher reads lines, restarts an ended process and stops", async () => {
    const dir = tmp();
    const sample = join(dir, "sample");
    await Bun.write(sample, `${snapshot}\n${status("t1", "blocked", 21)}\n`);
    const got: string[] = [];
    const logs: string[] = [];
    const watcher = herdrWatcher({ onEvent: (e) => got.push(e.key!), log: (m) => logs.push(m), argv: ["sh", "-c", `echo . >> ${dir}/starts; cat ${sample}`], restartMs: 20 });
    watcher.want(true);
    watcher.want(true);
    const starts = () => readFileSync(join(dir, "starts"), "utf8").trim().split("\n").length;
    while (got.length < 2) await Bun.sleep(10);
    watcher.want(false);
    await Bun.sleep(100);
    const after = starts();
    await Bun.sleep(100);
    expect(starts()).toBe(after);
    expect(got.slice(0, 2)).toEqual(["t1:100:21", "t1:100:21"]);
    expect(logs[0]).toContain("restarting");
  });
});
