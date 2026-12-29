import { test } from "node:test";
import assert from "node:assert/strict";
import { canvasModel, centerPct, edgesBetween, newDraft, normalizeParallel, keepLayer, insertAt, layerEnd, problemsByNode, branchEnd, dropBranch, pickCheckStep, checkFields, hookText, hookSteps } from "../mods/dg-tasks/graph.js";
import { levelsOf, validateWorkflow, eventProblems, availableVars } from "../mods/dg-tasks/workflows.js";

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

// s1, then condition c1 with two Yes steps and one No step, then the join j.
const cond = (id, extra = {}) => ({ id, kind: "condition", check: { step: "s1", field: "exit_code", op: "equals", value: "0" }, ...extra });
const on = (id, of, side, extra = {}) => cmd(id, { branch: { of, on: side }, ...extra });
const branched = () => [cmd("s1"), cond("c1"), on("y1", "c1", "yes"), on("y2", "c1", "yes"), on("n1", "c1", "no"), cmd("j")];

test("canvas: a condition draws its yes and no lanes; a short lane passes through", () => {
  const { layers } = model({ name: "W", schedule: null, steps: branched() });
  assert.deepEqual(layers.map((l) => l.map((n) => n.key)), [["trigger"], ["s1"], ["c1"], ["y1", "n1"], ["y2", "pass-c1-no-1"], ["j"]]);
  assert.deepEqual(layers[3].map((n) => n.label), ["Yes", "No"]);
  assert.deepEqual(layers[4].map((n) => n.label), [null, null]);
  assert.deepEqual(layers[3].map((n) => n.lane), ["yes", "no"]);
  const pass = layers[4][1];
  assert.deepEqual([pass.type, pass.lane, pass.stepId], ["pass", "no", null]);
  const c = layers[2][0];
  assert.deepEqual([c.type, c.title, c.text, c.icon, c.branchEnd], ["condition", "If", 's1 exit code is "0"', "condition", 5]);
  // a condition with no branch steps draws no branch row
  const bare = model({ name: "W", schedule: null, steps: [cmd("s1"), cond("c1"), cmd("j")] }).layers;
  assert.deepEqual(bare.map((l) => l.map((n) => n.key)), [["trigger"], ["s1"], ["c1"], ["j"]]);
});

test("canvas: edges fan out of a condition, run in lanes and fan into the next row", () => {
  const { edges } = model({ name: "W", schedule: null, steps: branched() });
  assert.deepEqual(edges, [[[0, 0]], [[0, 0]], [[0, 0], [0, 1]], [[0, 0], [1, 1]], [[0, 0], [1, 0]]]);
  const plain = model({ name: "W", schedule: null, steps: [cmd("a"), cmd("b"), cmd("c", { parallel: true }), cmd("d")] });
  assert.deepEqual(plain.edges, plain.layers.slice(1).map((b, k) => edgesBetween(plain.layers[k].length, b.length)));
});

test("canvas: insert points skip the branch rows", () => {
  const { rows } = model({ name: "W", schedule: null, steps: branched() });
  assert.deepEqual(rows.map((r) => r.end), [0, 1, null, null, 5, 6]);
  assert.deepEqual(rows.map((r) => r.side), [false, true, false, false, false, true]);
  assert.deepEqual(rows.map((r) => r.branch), [false, false, false, true, true, false]);
  // a condition with no branch steps: "+" under it adds a plain step right after it
  assert.equal(model({ name: "W", schedule: null, steps: [cmd("s1"), cond("c1")] }).rows[2].end, 2);
  const steps = [cmd("a"), cmd("b", { parallel: true }), { id: "p", kind: "approval" }, cmd("c")];
  const plain = model({ name: "W", schedule: null, steps }).rows;
  assert.deepEqual(plain.map((r) => r.end), plain.map((_r, k) => layerEnd(steps, k - 1)));
  assert.deepEqual(plain.map((r) => r.side), [false, true, false, true]);
});

test("nodes: an alert card shows its level and the message of the last run", () => {
  const steps = [cmd("s1"), { id: "a1", kind: "alert", level: "info", message: "said {{steps.s1.stdout}}" }, { id: "a2", kind: "alert", level: "warn", message: "careful" }];
  const [, , info, warn] = model({ name: "W", schedule: null, steps }).layers;
  assert.deepEqual([info[0].type, info[0].title, info[0].icon, info[0].text], ["alert", "Info", "alert-info", "said {{steps.s1.stdout}}"]);
  assert.deepEqual([warn[0].type, warn[0].title, warn[0].icon], ["alert", "Warning", "alert-warn"]);
  const run = { status: "done", steps: [{ id: "s1", status: "done" }, { id: "a1", status: "done", level: "info", message: "said hi" }] };
  assert.equal(model({ name: "W", schedule: null, steps }, run).layers[2][0].text, "said hi");
  // a missing level reads as info
  assert.equal(model({ name: "W", schedule: null, steps: [{ id: "a1", kind: "alert", message: "x" }] }).layers[1][0].title, "Info");
  // a branch step not taken
  const skipped = { status: "done", steps: [{ id: "s1", status: "done" }, { id: "c1", status: "done" }, { id: "y1", status: "skipped", reason: "branch not taken" }] };
  const y1 = model({ name: "W", schedule: null, steps: branched() }, skipped).layers[3][0];
  assert.deepEqual([y1.key, y1.status, y1.reason], ["y1", "skipped", "branch not taken"]);
});

test("editing: removing a condition frees its branch steps; branch steps never run alongside", () => {
  const steps = [...branched(), cond("c2"), on("z1", "c2", "yes")];
  dropBranch(steps, "c1");
  assert.deepEqual(steps.map((s) => s.branch ?? null), [null, null, null, null, null, null, null, { of: "c2", on: "yes" }]);
  assert.equal(branchEnd(branched(), 1), 5);
  assert.equal(branchEnd([cmd("s1"), cond("c1"), cmd("j")], 1), 2); // no branch steps: right after the condition
  const norm = normalizeParallel([cmd("s1"), cond("c1", { parallel: true }), on("y1", "c1", "yes", { parallel: true }), on("n1", "c1", "no", { parallel: true }), cmd("j", { parallel: true }), cmd("k", { parallel: true })]);
  assert.deepEqual(norm.map((s) => s.parallel), [undefined, false, false, false, false, true]);
});

test("editing: picking the step a condition checks picks that step's first field", () => {
  const steps = [cmd("s1"), { id: "a1", kind: "alert", level: "info", message: "hi" }, { id: "t1", kind: "task", ref: "x" }, cond("c1", { check: { step: "s1", field: "exit_code", op: "equals", value: "0" } })];
  const vars = availableVars(steps, 3);
  assert.deepEqual(pickCheckStep(vars, "s1", "exit_code"), { step: "s1", field: "stdout" });
  assert.deepEqual(pickCheckStep(vars, "a1", "exit_code"), { step: "a1", field: "response" });
  assert.deepEqual(pickCheckStep(vars, "", "stdout"), { step: null, field: "stdout" }); // no step: the field stays
  // a saved task's kind is known only at run time: every field is offered
  assert.deepEqual(checkFields(vars, "t1"), ["exit_code", "stdout", "stderr", "response", "failed"]);
  assert.deepEqual(checkFields(vars, "a1"), ["response"]);
  // the picked field is valid for the step it checks
  const picked = steps.map((s) => (s.id === "c1" ? { ...s, check: { ...s.check, ...pickCheckStep(vars, "a1", s.check.field) } } : s));
  assert.deepEqual(validateWorkflow(picked), []);
});

test("hook presets pass validation and the event rule", () => {
  for (const mode of ["triage", "plan", "act"]) {
    const steps = hookSteps(mode);
    assert.deepEqual(validateWorkflow(steps), [], mode);
    const task = { id: "h", name: "H", kind: "workflow", steps, schedule: { on: { source: "herdr" } }, ...(mode === "act" ? { actOnEvents: true } : {}) };
    assert.deepEqual(eventProblems(task, [task]), [], mode);
  }
  assert.deepEqual(hookSteps("triage").map((s) => s.id), ["lookup", "triage"]);
  assert.deepEqual(hookSteps("plan").map((s) => s.id), ["lookup", "plan", "ask", "act"]);
  assert.deepEqual(hookSteps("act").map((s) => s.id), ["lookup", "plan", "act"]);
  assert.equal(hookSteps("plan")[2].expiresHours, 48);
  // "act" without the switch would act before anyone approves
  assert.equal(eventProblems({ steps: hookSteps("act"), schedule: { on: {} } }).length, 1);
});

test("a hook's trigger in words, on the text and on the canvas card", () => {
  assert.equal(hookText({ source: "herdr", kinds: ["blocked"] }), "On an event: Herdr agents, blocked");
  assert.equal(hookText({ source: "ci", contains: "prod" }), 'On an event: ci, with "prod"');
  assert.equal(hookText({}), "On an event: any script");
  const task = { name: "H", schedule: { on: { source: "herdr" } }, steps: [cmd("s1")] };
  const { layers } = canvasModel({ task, lastRun: null, running: false, taskById: () => null, scheduleText: (t) => hookText(t.schedule.on) });
  assert.equal(layers[0][0].text, "On an event: Herdr agents");
});
