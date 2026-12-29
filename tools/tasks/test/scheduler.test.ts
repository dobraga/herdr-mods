import { describe, expect, test } from "bun:test";
import { mkdtempSync, readdirSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Scheduler, type Deps } from "../src/scheduler.ts";
import { accept, loadQueue, recentEvents, saveQueue, type EventInput } from "../src/events.ts";
import type { State } from "../src/schedule.ts";
import type { Run } from "../src/history.ts";
import type { Task } from "../src/tasks.ts";

const t = (y: number, mo: number, d: number, h: number, mi: number) => new Date(y, mo - 1, d, h, mi);

function rig(tasks: Task[], start: Date, run: (task: Task) => Promise<any> = async () => ({ status: "done", exit_code: 0, seconds: 0 })) {
  let clock = start;
  let saved: State = { last: {} };
  const history: (Partial<Run> & { run_id: string })[] = [];
  const logs: string[] = [];
  const executed: string[] = [];
  const deps: Deps = {
    now: () => clock,
    loadTasks: () => tasks,
    loadState: () => saved,
    saveState: (s) => { saved = JSON.parse(JSON.stringify(s)); },
    append: (r) => history.push(r),
    execute: async (task) => { executed.push(task.id); return run(task); },
    log: (m) => logs.push(m),
  };
  return { deps, history, logs, executed, set: (d: Date) => { clock = d; }, saved: () => saved };
}
const cmd = (id: string, cron: string, extra: Partial<Task> = {}): Task => ({ id, name: id, kind: "command", folder: "/p", command: "true", schedule: { cron }, ...extra });
const statuses = (h: any[], id?: string) => h.filter((r) => !id || r.task === id).map((r) => r.status);

describe("Scheduler", () => {
  test("registers a new task, then fires it on the dot", async () => {
    const r = rig([cmd("a", "0 9 * * *")], t(2026, 8, 10, 8, 30));
    const s = new Scheduler(r.deps);
    s.tick();
    expect(r.executed).toEqual([]); // registered, not fired
    r.set(t(2026, 8, 10, 9, 0));
    s.tick();
    await s.idle();
    expect(r.executed).toEqual(["a"]);
    expect(statuses(r.history)).toEqual(["running", "done"]);
    expect(r.history[0].trigger).toBe("cron");
  });

  test("sleep: wakes inside the window, runs late and records how late", async () => {
    const r = rig([cmd("a", "0 9 * * *")], t(2026, 8, 10, 8, 0));
    const s = new Scheduler(r.deps);
    s.tick(); // registered at 08:00
    r.set(t(2026, 8, 10, 10, 30)); // the lid was shut across 09:00
    s.tick();
    await s.idle();
    expect(r.history[0]).toMatchObject({ status: "running", trigger: "catchup", late_seconds: 90 * 60 });
  });

  test("sleep: past the window the run is recorded as missed, not executed", async () => {
    const r = rig([cmd("a", "0 9 * * *")], t(2026, 8, 10, 8, 0));
    const s = new Scheduler(r.deps);
    s.tick();
    r.set(t(2026, 8, 10, 17, 0));
    s.tick();
    await s.idle();
    expect(r.executed).toEqual([]);
    expect(r.history.map((h) => h.status)).toEqual(["missed"]);
    expect(r.history[0].reason).toContain("catch-up window");
  });

  test("overlap: a run still going makes the next one a recorded skip", async () => {
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const r = rig([cmd("a", "* * * * *")], t(2026, 8, 10, 8, 0), async () => { await gate; return { status: "done", exit_code: 0, seconds: 0 }; });
    const s = new Scheduler(r.deps);
    s.tick();
    r.set(t(2026, 8, 10, 8, 1)); s.tick();
    expect(s.busy()).toBe(true);
    r.set(t(2026, 8, 10, 8, 2)); s.tick();
    expect(statuses(r.history)).toEqual(["running", "skipped"]);
    expect(r.history[1].reason).toBe("previous run still running");
    release();
    await s.idle();
    expect(s.busy()).toBe(false);
    r.set(t(2026, 8, 10, 8, 3)); s.tick();
    await s.idle();
    expect(r.executed.length).toBe(2); // the skipped minute did not queue anything
  });

  test("restart: state persisted by one scheduler stops a new one replaying the occurrence", async () => {
    const r = rig([cmd("a", "0 9 * * *")], t(2026, 8, 10, 8, 30));
    const first = new Scheduler(r.deps);
    first.tick();
    r.set(t(2026, 8, 10, 9, 0));
    first.tick();
    await first.idle();
    const second = new Scheduler(r.deps); // a restarted daemon reads the saved state
    second.tick();
    await second.idle();
    expect(r.executed).toEqual(["a"]);
  });

  test("a failing run is recorded failed with its exit code; an exception is a failed run", async () => {
    const r = rig([cmd("a", "* * * * *"), cmd("b", "* * * * *")], t(2026, 8, 10, 8, 0), async (task) => {
      if (task.id === "a") return { status: "failed", exit_code: 3, seconds: 1, tail: "boom" };
      throw new Error("spawn exploded");
    });
    const s = new Scheduler(r.deps);
    s.tick();
    r.set(t(2026, 8, 10, 8, 1)); s.tick();
    await s.idle();
    const final = r.history.filter((h) => h.status === "failed");
    expect(final.map((h) => `${h.task}:${h.exit_code}`).sort()).toEqual(["a:3", "b:-1"]);
    expect(final.find((h) => h.task === "b")?.error).toBe("spawn exploded");
  });

  test("schedules prompt tasks like any other, and ignores unscheduled and paused tasks", async () => {
    const r = rig([
      { id: "p", name: "p", kind: "prompt", folder: "/p", prompt: "hi", agent: "claude", schedule: { cron: "* * * * *" } },
      { id: "n", name: "n", kind: "command", folder: "/p", command: "true", schedule: null },
      cmd("z", "* * * * *", { paused: true }),
    ], t(2026, 8, 10, 8, 0));
    const s = new Scheduler(r.deps);
    s.tick();
    r.set(t(2026, 8, 10, 8, 5)); s.tick();
    await s.idle();
    expect(r.executed).toEqual(["p"]);
  });

  test("global pause: what comes due is recorded as skipped and never caught up after resuming", async () => {
    let paused = true;
    const r = rig([cmd("a", "* * * * *")], t(2026, 8, 10, 8, 0));
    const s = new Scheduler({ ...r.deps, paused: () => paused });
    s.tick();
    r.set(t(2026, 8, 10, 8, 3)); s.tick();
    await s.idle();
    expect(r.executed).toEqual([]);
    expect(r.history.map((h) => `${h.status}:${h.reason}`)).toEqual(["skipped:all tasks are paused"]);
    paused = false;
    r.set(t(2026, 8, 10, 8, 3)); s.tick(); // same minute: nothing new is due, the holiday is not replayed
    await s.idle();
    expect(r.executed).toEqual([]);
    r.set(t(2026, 8, 10, 8, 4)); s.tick();
    await s.idle();
    expect(r.executed).toEqual(["a"]);
  });

  test("a manual fire runs now and still respects the overlap guard", async () => {
    let release!: () => void;
    const gate = new Promise<void>((res) => (release = res));
    const r = rig([cmd("a", "0 9 * * *")], t(2026, 8, 10, 8, 0), async () => { await gate; return { status: "done", exit_code: 0, seconds: 0 }; });
    const s = new Scheduler(r.deps);
    s.fire(r.deps.loadTasks()[0], "manual");
    s.fire(r.deps.loadTasks()[0], "manual");
    expect(statuses(r.history)).toEqual(["running", "skipped"]);
    release();
    await s.idle();
  });
});

describe("Scheduler with an at trigger", () => {
  test("runs a one-off task once at its time", async () => {
    const task: Task = { id: "o", name: "o", kind: "workflow", folder: "/p", steps: [{ id: "s1", kind: "command", command: "true" }], schedule: { at: t(2026, 8, 10, 15, 0).toISOString() } };
    const r = rig([task], t(2026, 8, 10, 14, 0));
    const s = new Scheduler(r.deps);
    s.tick();
    expect(r.executed).toEqual([]);
    r.set(t(2026, 8, 10, 15, 0));
    s.tick();
    r.set(t(2026, 8, 10, 15, 1));
    s.tick();
    await s.idle();
    expect(r.executed).toEqual(["o"]);
  });
});

/** A scheduler with a mailbox in a temp dir; `send` stamps events with the fake clock. */
function hooks(tasks: Task[], run?: (task: Task) => Promise<any>) {
  const r = rig(tasks, t(2026, 8, 10, 8, 0), run);
  const dir = mkdtempSync(join(tmpdir(), "events-"));
  const got: string[] = [];
  const execute = r.deps.execute;
  const deps: Deps = { ...r.deps, events: dir, execute: (task, runId, event) => { got.push(`${task.id}:${event?.title}`); return execute(task, runId, event); } };
  const send = (title: string, extra: Partial<EventInput> = {}) => accept(dir, { source: "test", key: title, title, ...extra }, deps.now().getTime());
  return { ...r, deps, dir, got, send, s: new Scheduler(deps) };
}
const hook = (id: string, on: NonNullable<NonNullable<Task["schedule"]>["on"]> = { source: "test" }, extra: Partial<Task> & { maxPerHour?: number } = {}): Task => {
  const { maxPerHour, ...rest } = extra;
  return { id, name: id, kind: "workflow", folder: "/p", steps: [{ id: "s1", kind: "command", command: "true" }], schedule: { on, maxPerHour }, ...rest };
};
const skips = (h: any[]) => h.filter((r) => r.status === "skipped").map((r) => `${r.task}:${r.event?.title}:${r.reason}`);
/** A run that stays going until released. */
function gate() {
  let open!: () => void;
  const wait = new Promise<void>((res) => (open = res));
  return { open, run: async () => { await wait; return { status: "done", exit_code: 0, seconds: 0 }; } };
}

describe("Scheduler with hooks", () => {
  test("an event starts every hook that matches it", async () => {
    const r = hooks([
      hook("any", {}), hook("named"), hook("kind", { source: "test", kinds: ["bad"] }), hook("text", { contains: "DISK" }),
      hook("other", { source: "ci" }), hook("herdr", { source: "herdr" }), hook("off", { source: "test" }, { paused: true }),
      cmd("cron", "0 9 * * *"),
    ]);
    r.send("disk full", { kind: "bad" });
    r.s.tick();
    await r.s.idle();
    expect(r.got.sort()).toEqual(["any:disk full", "kind:disk full", "named:disk full", "text:disk full"]);
    expect(recentEvents(r.dir)[0].hooks.sort()).toEqual(["any", "kind", "named", "text"]);
    expect(r.history.filter((h) => h.task === "named")[0]).toMatchObject({ status: "running", trigger: "event", event: { source: "test", kind: "bad", title: "disk full" } });
    r.got.length = 0;
    r.send("blocked", { source: "herdr" }); // no source means every emit source, never Herdr
    r.s.tick();
    await r.s.idle();
    expect(r.got).toEqual(["herdr:blocked"]);
  });

  test("an event survives a restart and still runs once", async () => {
    const r = hooks([hook("a")]);
    r.send("one");
    const second = new Scheduler(r.deps); // the daemon restarted before it ever saw the event
    second.tick();
    await second.idle();
    const third = new Scheduler(r.deps);
    third.tick();
    r.send("one");
    third.tick();
    await third.idle();
    expect(r.got).toEqual(["a:one"]);
  });

  test("a daemon that died before marking a queued event does not queue it twice", async () => {
    const g = gate();
    const r = hooks([hook("a")], g.run);
    r.send("one");
    r.s.tick();
    const { id } = r.send("two");
    r.s.tick(); // queued behind "one"
    rmSync(join(r.dir, `${id}.routed`));
    r.s.tick();
    expect(loadQueue(r.dir).queue).toEqual([{ taskId: "a", eventId: id }]);
    g.open();
    await r.s.idle();
  });

  test("events for a busy hook wait their turn", async () => {
    const g = gate();
    const r = hooks([hook("a")], g.run);
    r.send("one");
    r.set(t(2026, 8, 10, 8, 1));
    r.send("two");
    r.send("three", { title: "three" });
    r.s.tick();
    r.s.tick();
    expect(r.got).toEqual(["a:one"]);
    expect(loadQueue(r.dir).queue).toHaveLength(2);
    g.open();
    await r.s.idle();
    // A Retry or an Approve of the hook in another process holds the queue too.
    const elsewhere = [{ run_id: "x", task: "a", status: "running" as const, at: "" }];
    r.s.tick(elsewhere);
    expect(r.got).toEqual(["a:one"]);
    r.s.tick();
    await r.s.idle();
    r.s.tick();
    await r.s.idle();
    expect(r.got.slice(1).sort()).toEqual(["a:three", "a:two"]);
    expect(skips(r.history)).toEqual([]);
    expect(loadQueue(r.dir).queue).toEqual([]);
  });

  test("the hourly limit holds events back", async () => {
    const r = hooks([hook("a", { source: "test" }, { maxPerHour: 2 }), hook("b")]);
    for (let i = 0; i < 12; i++) r.send(`e${i}`);
    for (let i = 0; i < 14; i++) { r.s.tick(); await r.s.idle(); }
    expect(r.got.filter((x) => x.startsWith("a:"))).toHaveLength(2);
    expect(r.got.filter((x) => x.startsWith("b:"))).toHaveLength(10); // the default
    r.set(t(2026, 8, 10, 8, 59));
    new Scheduler(r.deps).tick(); // the start times are saved, not held in memory
    expect(r.got).toHaveLength(12);
    r.set(t(2026, 8, 10, 9, 0));
    r.s.tick();
    await r.s.idle();
    expect(r.got).toHaveLength(14);
  });

  test("events waiting over a day are dropped with a record", async () => {
    const r = hooks([hook("a", { source: "test" }, { maxPerHour: 1 })]);
    r.send("one");
    r.send("two");
    r.s.tick();
    await r.s.idle();
    saveQueue(r.dir, { ...loadQueue(r.dir), starts: { a: [t(2026, 8, 11, 8, 0).getTime()] } }); // still at its limit a day later
    r.set(t(2026, 8, 11, 8, 0));
    r.s.tick();
    expect(skips(r.history)).toEqual([]); // exactly a day is not over it
    r.set(t(2026, 8, 11, 8, 1));
    r.s.tick();
    await r.s.idle();
    expect(r.got).toHaveLength(1);
    expect(skips(r.history)).toHaveLength(1);
    expect(skips(r.history)[0]).toContain("waited more than 24 hours");
    expect(loadQueue(r.dir).queue).toEqual([]);
  });

  test("events during a global pause are recorded and dropped", async () => {
    let paused = false;
    const g = gate();
    const r = hooks([hook("a"), hook("off", { source: "test" }, { paused: true })], g.run);
    const s = new Scheduler({ ...r.deps, paused: () => paused });
    r.send("one");
    s.tick();
    r.send("two");
    s.tick(); // queued
    paused = true;
    r.send("three");
    s.tick();
    expect(skips(r.history).sort()).toEqual(["a:three:all tasks are paused", "a:two:all tasks are paused"]);
    paused = false;
    g.open();
    await s.idle();
    s.tick();
    await s.idle();
    expect(r.got).toEqual(["a:one"]);
    expect(recentEvents(r.dir).find((e) => e.title === "three")!.hooks).toEqual([]);
  });

  test("events are forgotten after 30 days, with their mark", async () => {
    const r = hooks([hook("a")]);
    r.send("old");
    r.s.tick();
    await r.s.idle();
    const day = 86_400_000;
    for (const n of readdirSync(r.dir)) utimesSync(join(r.dir, n), new Date(r.deps.now().getTime() - 31 * day), new Date(r.deps.now().getTime() - 31 * day));
    r.s.tick();
    expect(readdirSync(r.dir)).toEqual(["queue.json"]);
    expect(r.send("old").duplicate).toBe(false);
  });
});
