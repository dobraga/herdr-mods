// The workflow canvas as data: the layers of cards (trigger first, then one row per layer of steps) and the lines between
// them, plus the pure helpers of the editor tab (new draft, insert, remove, problems by node). Pure: no UI toolkit import,
// so it is tested with `bun test`. main.js draws it (renderCanvas, renderEditor).

import { levelsOf, soleStep, textOf, runsAlone, describeCheck, FIELD_WORDS } from "./workflows.js";

/** Centre of card `i` of `n` in a row, as a number of percent of the row's width. */
export const centerPct = (i, n) => ((2 * i + 1) / (2 * n)) * 100;

/**
 * The lines from a layer of `a` cards to the next layer of `b` cards, as `[i, j]` pairs of card indices: equal layers run
 * in lanes (each card to the card under it), any other pair of layers fans out (every card to every card).
 */
export function edgesBetween(a, b) {
  const out = [];
  for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) if (a !== b || i === j) out.push([i, j]);
  return out;
}

// One card. `reason` is why a skipped or failed step did not run (from the run's step record), else null.
const node = (key, type, stepId, title, text, icon, status = null, extra = {}) => ({ key, type, stepId, title, text, icon, status, missing: false, reason: null, ...extra });

// `extra` goes on the node as it is (a lane, a label, where a condition's branch steps end).
function stepNode(step, { lastRun, running, taskById }, extra = {}) {
  const rec = running ? null : lastRun?.steps?.find((x) => x.id === step.id) ?? null;
  const status = rec?.status ?? null;
  const reason = status === "skipped" || status === "failed" ? rec?.reason ?? null : null;
  const base = (type, title, text, icon, more) => ({ ...node(step.id, type, step.id, title, text, icon, status, { ...more, ...extra }), reason });
  if (step.kind === "approval") return base("approval", "Approval", step.message || "Continue?", "approval");
  if (step.kind === "alert") return base("alert", step.level === "warn" ? "Warning" : "Info", rec?.message ?? step.message ?? "", step.level === "warn" ? "alert-warn" : "alert-info");
  if (step.kind === "condition") return base("condition", "If", describeCheck(step.check), "condition");
  if (step.kind === "prompt") return base("step", step.agent || "claude", step.prompt ?? "", `agent:${step.agent || "claude"}`);
  if (step.kind === "task") {
    const ref = taskById(step.ref);
    if (!ref) return base("step", "Task deleted", "Pick another task in Edit", "missing", { missing: true });
    const sole = soleStep(ref);
    return base("step", ref.name, step.input || (sole ? textOf(sole) : `${ref.steps?.length ?? 0} steps`), "workflow");
  }
  return base("step", "Command", textOf(step), "command");
}

/**
 * What the canvas draws: `{ layers, edges, rows }`. `layers` are the rows of nodes: the trigger, then one row per layer of
 * steps, except that the branch steps of a condition become rows of two slots, Yes left and No right (a shorter lane gets a
 * `pass` slot, its first row carries the labels Yes and No). `edges[k]` are the `[i, j]` lines from row k to row k + 1: lanes
 * between two branch rows, every pair out of a condition and into the step after its branches, else `edgesBetween`.
 * `rows[k]` = `{end, side, branch}`: `end` is the step index where the "+" under row k adds a step (null inside the branches
 * and under a condition that has branch steps), `side` whether the row may get a step alongside, `branch` whether it is a
 * branch row. `lastRun` is the last finished history run of the task (or null), `running` whether one is running now (then
 * the trigger shows running and the steps show nothing), `taskById` maps an id to a task, `scheduleText` a task to its
 * trigger text.
 */
export function canvasModel({ task, lastRun, running, taskById, scheduleText }) {
  const steps = task.steps ?? [];
  const ctx = { lastRun, running, taskById };
  const layers = [[node("trigger", "trigger", null, "Trigger",
    task.schedule ? `${scheduleText(task)}${task.paused ? " · paused" : ""}` : "Run by hand", "trigger", running ? "running" : null)]];
  const rows = [{ end: 0, side: false, branch: false }];
  const levels = levelsOf(steps);
  for (let L = 0; L < levels.length; L++) {
    const layer = levels[L];
    const head = steps[layer[0]];
    if (layer.length === 1 && head?.kind === "condition") {
      const ci = layer[0];
      const end = branchEnd(steps, ci);
      layers.push([stepNode(head, ctx, { branchEnd: end })]);
      rows.push({ end: end === ci + 1 ? ci + 1 : null, side: false, branch: false });
      const region = steps.slice(ci + 1, end);
      // A step whose `on` is not "no" goes in the Yes lane, so every branch step stays on the canvas (validation names the problem).
      const no = region.filter((s) => s.branch.on === "no"), yes = region.filter((s) => s.branch.on !== "no");
      const n = Math.max(yes.length, no.length);
      for (let k = 0; k < n; k++) {
        const slot = (list, on) => {
          const label = k === 0 ? (on === "yes" ? "Yes" : "No") : null;
          return list[k] ? stepNode(list[k], ctx, { lane: on, label }) : node(`pass-${head.id}-${on}-${k}`, "pass", null, "", "", null, null, { lane: on, label });
        };
        layers.push([slot(yes, "yes"), slot(no, "no")]);
        rows.push({ end: k === n - 1 ? end : null, side: false, branch: true });
      }
      L += end - ci - 1; // each branch step is a layer of its own (runsAlone)
      continue;
    }
    layers.push(layer.map((i) => stepNode(steps[i], ctx)));
    rows.push({ end: layer[layer.length - 1] + 1, side: !layer.some((i) => runsAlone(steps[i])), branch: false });
  }
  const edges = layers.slice(1).map((b, k) => {
    const a = layers[k];
    if (rows[k].branch && rows[k + 1].branch) return edgesBetween(2, 2);
    if (rows[k].branch || rows[k + 1].branch) return a.flatMap((_x, i) => b.map((_y, j) => [i, j]));
    return edgesBetween(a.length, b.length);
  });
  return { layers, edges, rows };
}

// ---- editing (the editor tab works on step objects that carry `id`, `kind` and `parallel`, like stored steps) ----

const KIND_WORDS = { blocked: "blocked", done: "done", error: "error" };

/** A hook's trigger (`schedule.on`) in words, e.g. "On an event: Herdr agents, blocked". No source means any script. */
export function hookText(on) {
  const from = on?.source === "herdr" ? "Herdr agents" : on?.source || "any script";
  const kinds = (on?.kinds ?? []).map((k) => KIND_WORDS[k] ?? k);
  return `On an event: ${[from, ...kinds].join(", ")}${on?.contains ? `, with "${on.contains}"` : ""}`;
}

/**
 * The steps of a hook preset: "triage" says what the event is, "plan" writes a plan and waits for Approve before acting,
 * "act" plans and acts (its task also needs `actOnEvents`). Ordinary steps the person can change.
 */
export function hookSteps(mode) {
  const lookup = { id: "lookup", kind: "command", command: 'brain memory search "$HERDR_EVENT_TITLE" --limit 5 || true' };
  const memory = "Related memory: {{steps.lookup.stdout}}"; // a command step's output is `stdout`
  const ask = (id, text) => ({ id, kind: "prompt", agent: "claude", permission: "read-only", prompt: `${text} ${memory}` });
  if (mode === "triage") return [lookup, ask("triage", "Say what this event is, whether it needs action and what you would do, in under 15 lines. Do not act.")];
  const plan = ask("plan", "Write a short plan: goal, steps, files, risks. Do not act.");
  const act = { id: "act", kind: "prompt", agent: "claude", permission: "edit", prompt: "Carry out this plan and nothing else:\n{{steps.plan.response}}" };
  if (mode === "act") return [lookup, plan, act];
  return [lookup, plan, { id: "ask", kind: "approval", message: "Approve this plan?\n{{steps.plan.response}}", expiresHours: 48 }, act];
}

/** What New starts from: a trigger (run by hand) and one empty command step, selected. */
export const newDraft = () => ({ name: "", schedule: null, steps: [{ id: "s1", kind: "command", command: "" }], selected: "s1" });

/**
 * Clears `parallel` where a step cannot run alongside the one above it: the first step, an approval, a condition or a branch
 * step (`runsAlone`), and the step right after one of those. Changes the steps in place and returns them.
 */
export function normalizeParallel(steps) {
  steps.forEach((s, i) => {
    if (s.parallel && (i === 0 || runsAlone(s) || runsAlone(steps[i - 1]))) s.parallel = false;
  });
  return steps;
}

/** Call before removing step `i`: when it heads a layer, the step alongside it becomes the head, so the layer stays. */
export function keepLayer(steps, i) {
  if (!steps[i]?.parallel && steps[i + 1]?.parallel) steps[i + 1].parallel = false;
  return steps;
}

/** New steps with `step` at `index`; with `parallel` it runs alongside the step above it. The given steps are not changed. */
export function insertAt(steps, index, step, parallel = false) {
  const out = [...steps];
  out.splice(index, 0, { ...step, parallel: Boolean(parallel) });
  return normalizeParallel(out);
}

/** The index right after layer `k` of `levelsOf(steps)` (0 for k < 0, the end for a layer past the last). */
export function layerEnd(steps, k) {
  if (k < 0) return 0;
  const layer = levelsOf(steps)[k];
  return layer ? layer[layer.length - 1] + 1 : steps.length;
}

/**
 * Problems by the node they belong to: one that starts `Step N:` goes to the id of step N (1-based), any other to
 * `"workflow"`. Returns `{ [key]: string[] }`.
 */
export function problemsByNode(problems, steps) {
  const out = {};
  for (const p of problems) {
    const m = /^Step (\d+):/.exec(p);
    const key = (m && steps[Number(m[1]) - 1]?.id) || "workflow";
    (out[key] ??= []).push(p);
  }
  return out;
}

/** The index right after the branch steps of the condition at index `ci` (where "+ Yes" and "+ No" add a step). */
export function branchEnd(steps, ci) {
  let j = ci + 1;
  while (j < steps.length && steps[j]?.branch?.of === steps[ci]?.id) j++;
  return j;
}

/** Call when condition `id` goes away: its branch steps become plain steps. Changes the steps in place and returns them. */
export function dropBranch(steps, id) {
  for (const s of steps) if (s.branch?.of === id) s.branch = null;
  return steps;
}

/**
 * What a condition checks once step `id` is picked: `{step, field}` with the first field of that step, from `vars` (as
 * `availableVars` gives them). A step with no known fields (a saved task) offers every field; no step keeps `field`.
 */
export function pickCheckStep(vars, id, field) {
  if (!id) return { step: null, field };
  return { step: id, field: checkFields(vars, id)[0] };
}

/** The fields a condition can check on step `id` of `vars`: its own, or every field when they are not known. */
export function checkFields(vars, id) {
  const own = vars.find((v) => v.id === id)?.fields;
  return own?.length ? own : Object.keys(FIELD_WORDS);
}
