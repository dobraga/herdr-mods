import { test } from "node:test";
import assert from "node:assert/strict";
import { canvasModel, centerPct, edgesBetween, newDraft, normalizeParallel, keepLayer, insertAt, layerEnd, problemsByNode } from "../mods/dg-tasks/graph.js";
import { levelsOf, validateWorkflow } from "../mods/dg-tasks/workflows.js";

const cmd = (id, extra = {}) => ({ id, kind: "command", command: `run ${id}`, ...extra });
const model = (task, lastRun = null, running = false, taskById = () => null) =>
  canvasModel({ task, lastRun, running, taskById, scheduleText: (t) => t.schedule.cron ?? "at" });

test("edges: one to many fans out", () => {
  assert.deepEqual(edgesBetween(1, 3), [[0, 0], [0, 1], [0, 2]]);
  assert.deepEqual(edgesBetween(3, 1), [[0, 0], [1, 0], [2, 0]]);
  assert.deepEqual(edgesBetween(2, 3).length, 6);
});

test("edges: equal layers run in lanes", () => {
  assert.deepEqual(edgesBetween(2, 2), [[0, 0], [1, 1]]);
  assert.deepEqual(edgesBetween(1, 1), [[0, 0]]);
  assert.equal(centerPct(0, 1), 50);
  assert.equal(centerPct(0, 2), 25);
  assert.equal(centerPct(1, 2), 75);
});

test("nodes: trigger first, then one row per layer", () => {
  const task = { name: "W", schedule: null, steps: [cmd("s1"), cmd("s2", { parallel: true }), { id: "s3", kind: "approval", message: "Ship it?" }, { id: "s4", kind: "prompt", agent: "claude", prompt: "summarise" }] };
  const { layers } = model(task);
  assert.deepEqual(layers.map((l) => l.map((n) => n.key)), [["trigger"], ["s1", "s2"], ["s3"], ["s4"]]);
  assert.equal(layers[0][0].text, "Run by hand");
  assert.equal(layers[2][0].type, "approval");
  assert.equal(layers[2][0].text, "Ship it?");
  assert.equal(layers[3][0].icon, "agent:claude");
  assert.equal(model({ ...task, schedule: { cron: "0 9 * * *" }, paused: true }).layers[0][0].text, "0 9 * * * · paused");
});

test("nodes: status comes from the last finished run", () => {
  const task = { name: "W", schedule: null, steps: [cmd("s1"), cmd("s2"), { id: "s3", kind: "task", ref: "gone" }] };
  const run = { status: "done", steps: [{ id: "s1", status: "done" }, { id: "s2", status: "failed", reason: "exit 2" }] };
  const [, a, b, c] = model(task, run).layers;
  assert.equal(a[0].status, "done");
  assert.equal(b[0].status, "failed");
  assert.equal(c[0].status, null); // no record: no status
  assert.equal(model(task, null).layers[1][0].status, null);
  // while a run is going, the trigger is running and the steps show nothing
  const live = model(task, run, true).layers;
  assert.equal(live[0][0].status, "running");
  assert.equal(live[1][0].status, null);
  // a step that points at a deleted task is marked missing
  assert.equal(c[0].missing, true);
  assert.equal(c[0].title, "Task deleted");
  const found = model(task, null, false, (id) => (id === "gone" ? { name: "Backup", steps: [cmd("s1")] } : null)).layers[3][0];
  assert.deepEqual([found.missing, found.title, found.text], [false, "Backup", "run s1"]);
});

test("nodes: a skipped or failed step carries its reason", () => {
  const task = { name: "W", schedule: null, steps: [cmd("s1"), { id: "s2", kind: "approval" }, cmd("s3")] };
  const run = { status: "waiting", steps: [{ id: "s1", status: "done", reason: "ignored" }, { id: "s2", status: "waiting" }, { id: "s3", status: "skipped", reason: "waiting for approval" }] };
  const [, a, b, c] = model(task, run).layers;
  assert.equal(a[0].reason, null); // a done step has no reason
  assert.equal(b[0].status, "waiting");
  assert.equal(b[0].reason, null);
  assert.equal(c[0].status, "skipped");
  assert.equal(c[0].reason, "waiting for approval");
  const failed = model({ ...task, steps: [cmd("s1")] }, { steps: [{ id: "s1", status: "failed", reason: "workflow stopped" }] }).layers[1][0];
  assert.equal(failed.reason, "workflow stopped");
});

test("a new workflow starts with a trigger and one empty step", () => {
  const d = newDraft();
  assert.deepEqual(model(d).layers.map((l) => l.map((n) => n.key)), [["trigger"], ["s1"]]);
  assert.equal(model(d).layers[0][0].text, "Run by hand");
  assert.deepEqual(d.steps, [{ id: "s1", kind: "command", command: "" }]);
  assert.equal(d.selected, "s1");
  // the empty step is a problem of that step, shown once the user saves
  assert.deepEqual(problemsByNode(validateWorkflow(d.steps), d.steps), { s1: ["Step 1: the command is empty."] });
  assert.notEqual(newDraft().steps, d.steps); // a fresh draft each time
});

test("removing the first step of a layer keeps the layer", () => {
  const drop = (steps, i) => { keepLayer(steps, i); steps.splice(i, 1); return normalizeParallel(steps); };
  // the head of a middle layer: the next step becomes the head instead of joining the layer above
  const mid = drop([cmd("a"), cmd("b"), cmd("c", { parallel: true }), cmd("d", { parallel: true }), cmd("e")], 1);
  assert.deepEqual(levelsOf(mid).map((l) => l.map((i) => mid[i].id)), [["a"], ["c", "d"], ["e"]]);
  // the head of the first layer
  const first = drop([cmd("a"), cmd("b", { parallel: true }), cmd("c")], 0);
  assert.deepEqual(levelsOf(first).map((l) => l.map((i) => first[i].id)), [["b"], ["c"]]);
  assert.equal(first[0].parallel, false);
  // a step alongside: its layer shrinks, nothing else moves
  const side = drop([cmd("a"), cmd("b", { parallel: true }), cmd("c")], 1);
  assert.deepEqual(levelsOf(side).map((l) => l.map((i) => side[i].id)), [["a"], ["c"]]);
  // a step after an approval cannot run alongside it
  assert.equal(normalizeParallel([{ id: "x", kind: "approval" }, cmd("y", { parallel: true })])[1].parallel, false);
});

test("insert after a layer starts a new layer", () => {
  const steps = [cmd("a"), cmd("b", { parallel: true }), cmd("c")];
  assert.equal(layerEnd(steps, -1), 0);
  assert.equal(layerEnd(steps, 0), 2);
  assert.equal(layerEnd(steps, 1), 3);
  assert.equal(layerEnd(steps, 5), 3);
  const after = insertAt(steps, layerEnd(steps, 0), cmd("n"));
  assert.deepEqual(after.map((s) => s.id), ["a", "b", "n", "c"]);
  assert.deepEqual(levelsOf(after), [[0, 1], [2], [3]]);
  assert.equal(steps.length, 3); // the given steps are not changed
  const top = insertAt(steps, layerEnd(steps, -1), cmd("t"));
  assert.deepEqual(levelsOf(top).map((l) => l.map((i) => top[i].id)), [["t"], ["a", "b"], ["c"]]);
  // alongside: the new step joins the layer
  const beside = insertAt(steps, layerEnd(steps, 0), cmd("n"), true);
  assert.deepEqual(levelsOf(beside), [[0, 1, 2], [3]]);
});

test("problems map to their node by step number", () => {
  const steps = [cmd("s1"), cmd("build")];
  const out = problemsByNode(["Step 2: the command is empty.", "The workflow has no steps.", "Step 1: no task chosen.", "Step 9: gone."], steps);
  assert.deepEqual(out, { build: ["Step 2: the command is empty."], workflow: ["The workflow has no steps.", "Step 9: gone."], s1: ["Step 1: no task chosen."] });
  assert.deepEqual(problemsByNode([], steps), {});
});
