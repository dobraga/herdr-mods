import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStore, needsBackup, scheduled } from "../mods/dg-tasks/store.js";

const file = (...tasks) => JSON.stringify({ version: 1, folders: { "/p": tasks }, pins: {} });

test("a stored set loads as a workflow", () => {
  const steps = [{ id: "s1", kind: "task", ref: "a" }, { id: "s2", kind: "set", ref: "b" }];
  const [t] = parseStore(file({ id: "w", name: "W", kind: "set", steps, schedule: { cron: "0 9 * * *" } })).folders["/p"];
  assert.equal(t.kind, "workflow");
  assert.equal(t.steps[0].kind, "task");
  assert.equal(t.steps[1].kind, "workflow"); // a nested set step becomes a workflow step
  assert.deepEqual(t.schedule, { cron: "0 9 * * *" });
});

test("stored commands and prompts load as one-step workflows", () => {
  const list = parseStore(file(
    { id: "c", name: "C", kind: "command", command: "make", cwd: "sub", pinned: true, schedule: null },
    { id: "s", name: "S", kind: "script", command: "npm test" },
    { id: "p", name: "P", kind: "prompt", prompt: "review", agent: "claude", model: "m", workspace: "worktree" },
  )).folders["/p"];
  assert.deepEqual(list[0].steps, [{ id: "s1", kind: "command", command: "make", cwd: "sub" }]);
  assert.equal(list[0].kind, "workflow");
  assert.equal(list[0].pinned, true); // task-level fields stay
  assert.equal(list[0].command, undefined);
  assert.deepEqual(list[1].steps, [{ id: "s1", kind: "command", command: "npm test" }]);
  assert.deepEqual(list[2].steps, [{ id: "s1", kind: "prompt", prompt: "review", agent: "claude", model: "m", permission: "read-only" }]);
  assert.equal(list[2].workspace, "worktree"); // the workspace stays on the task
  assert.equal(list[2].prompt, undefined);
});

test("a store with legacy kinds needs a backup, a converted one does not", () => {
  const legacy = file({ id: "c", name: "C", kind: "command", command: "make" });
  assert.equal(needsBackup(legacy), true);
  assert.equal(needsBackup(file({ id: "w", name: "W", kind: "workflow", steps: [{ id: "s1", kind: "command", command: "make" }] })), false);
  const converted = JSON.stringify(parseStore(legacy));
  assert.equal(needsBackup(converted), false); // an already-converted store needs none
  assert.equal(needsBackup(""), false);
  assert.equal(needsBackup("not json"), false);
});

test("scheduled counts at triggers and skips paused ones", () => {
  const store = parseStore(file(
    { id: "a", name: "A", kind: "workflow", steps: [], schedule: { at: "2030-01-01T00:00:00.000Z" } },
    { id: "b", name: "B", kind: "workflow", steps: [], schedule: { cron: "0 * * * *" }, paused: true },
    { id: "c", name: "C", kind: "workflow", steps: [], schedule: null },
  ));
  assert.deepEqual(scheduled(store).map((x) => x.task.id), ["a"]);
});

test("isCorrupt: only non-empty text that is not a store counts", async () => {
  const { isCorrupt } = await import("../mods/dg-tasks/store.js");
  assert.equal(isCorrupt(""), false);
  assert.equal(isCorrupt(null), false);
  assert.equal(isCorrupt('{"version":1,"folders":{}}'), false);
  assert.equal(isCorrupt('{"version":1,"folders":{"/a":[{"id":"x"}],}}'), true);
  assert.equal(isCorrupt("[]"), true);
});
