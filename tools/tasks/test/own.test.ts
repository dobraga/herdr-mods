import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { syncOwned } from "../src/tasks.ts";

const spec = () => ({
  folder: "@*",
  tasks: [
    { id: "m.weekly", name: "Weekly", kind: "command", command: "echo hi", schedule: { cron: "0 9 * * 1" }, catchUpMinutes: 1440 },
    { id: "m.ask", name: "Ask", kind: "prompt", prompt: "p", agent: "claude", permission: "read-only", workspace: "root" },
  ],
});
const foreign = { id: "other.x", name: "X", kind: "command", command: "ls" };
const base = () => ({ version: 1, folders: { "@*": [foreign], "/p": [{ id: "m2.y", name: "Y", kind: "command", command: "y" }] } });

describe("syncOwned", () => {
  test("upserts new tasks under the folder, keeping initial schedule", () => {
    const { store, changed } = syncOwned(base(), "m", spec());
    expect(changed).toBe(true);
    expect(store.folders["@*"].map((t: any) => t.id)).toEqual(["other.x", "m.weekly", "m.ask"]);
    expect(store.folders["@*"][1]).toMatchObject({ schedule: { cron: "0 9 * * 1" }, catchUpMinutes: 1440 });
  });
  test("creates the store shape from nothing and does not mutate the input", () => {
    const input = base(); const copy = JSON.stringify(input);
    syncOwned(input, "m", spec());
    expect(JSON.stringify(input)).toBe(copy);
    expect(syncOwned({}, "m", spec()).store.folders["@*"]).toHaveLength(2);
  });
  test("idempotent: second sync reports no change", () => {
    const a = syncOwned(base(), "m", spec()).store;
    const b = syncOwned(a, "m", spec());
    expect(b.changed).toBe(false);
    expect(JSON.stringify(b.store)).toBe(JSON.stringify(a));
  });
  test("managed fields overwritten, user fields kept", () => {
    const a = syncOwned(base(), "m", spec()).store;
    const w = a.folders["@*"][1];
    w.schedule = { cron: "5 5 * * *" }; w.paused = true; w.catchUpMinutes = 5; w.command = "tampered";
    const s = spec(); s.tasks[0].name = "Weekly 2"; s.tasks[0].command = "echo new";
    const { store, changed } = syncOwned(a, "m", s);
    expect(changed).toBe(true);
    expect(store.folders["@*"][1]).toMatchObject({ name: "Weekly 2", command: "echo new", schedule: { cron: "5 5 * * *" }, paused: true, catchUpMinutes: 5 });
  });
  test("stale owned ids are removed, foreign ids untouched", () => {
    const a = syncOwned(base(), "m", spec()).store;
    const s = spec(); s.tasks.pop();
    const { store } = syncOwned(a, "m", s);
    expect(store.folders["@*"].map((t: any) => t.id)).toEqual(["other.x", "m.weekly"]);
    expect(store.folders["/p"][0].id).toBe("m2.y"); // "m2." is not "m."
  });
  test("rejects ids without the owner prefix", () => {
    const s = spec(); s.tasks[1].id = "other.ask";
    expect(() => syncOwned(base(), "m", s)).toThrow(/must start with "m\."/);
    s.tasks[1].id = "mx";
    expect(() => syncOwned(base(), "m", s)).toThrow();
  });
  test("empty task list removes all owned ids", () => {
    const a = syncOwned(base(), "m", spec()).store;
    const { store } = syncOwned(a, "m", { folder: "@*", tasks: [] });
    expect(store.folders["@*"]).toEqual([foreign]);
  });
});

describe("herdr-tasks own (CLI)", () => {
  const cli = join(import.meta.dir, "../src/cli.ts");
  const run = (data: string, ...a: string[]) => spawnSync(process.execPath, [cli, ...a], { env: { ...process.env, HERDR_TASKS_DATA: data, HERDR_TASKS_STATE: join(data, "state") }, encoding: "utf8" });
  test("sync twice writes once, --remove deletes owned only", async () => {
    const d = mkdtempSync(join(tmpdir(), "own-"));
    const f = join(d, "spec.json"); writeFileSync(f, JSON.stringify(spec()));
    const tf = join(d, "tasks.json"); writeFileSync(tf, JSON.stringify(base()));
    expect(run(d, "own", "m", f).status).toBe(0);
    const bytes = readFileSync(tf, "utf8"); const m1 = statSync(tf).mtimeMs;
    await Bun.sleep(20);
    expect(run(d, "own", "m", f).stdout).toContain("unchanged");
    expect(readFileSync(tf, "utf8")).toBe(bytes);
    expect(statSync(tf).mtimeMs).toBe(m1);
    expect(run(d, "own", "m", "--remove").status).toBe(0);
    const j = JSON.parse(readFileSync(tf, "utf8"));
    expect(j.folders["@*"]).toEqual([foreign]);
    expect(run(d, "own", "m", join(d, "nope.json")).status).toBe(1);
  });
});

test("moving an owned task to another folder keeps the user's schedule and pause", () => {
  const store = { version: 1, folders: { "/old": [{ id: "m.t", name: "T", kind: "prompt", prompt: "x", schedule: "0 9 * * *", paused: true }] } };
  const { store: next } = syncOwned(store, "m", { folder: "/new", tasks: [{ id: "m.t", name: "T2", kind: "prompt", prompt: "y" }] });
  expect(next.folders["/old"]).toEqual([]);
  expect(next.folders["/new"][0]).toMatchObject({ id: "m.t", name: "T2", schedule: "0 9 * * *", paused: true });
});
