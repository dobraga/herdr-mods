// The workflow canvas as data: the layers of cards (trigger first, then one row per layer of steps) and the lines between
// them, plus the pure helpers of the editor tab (new draft, insert, remove, problems by node). Pure: no UI toolkit import,
// so it is tested with `bun test`. main.js draws it (renderCanvas, renderEditor).

import { levelsOf, soleStep, textOf } from "./workflows.js";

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

function stepNode(step, { lastRun, running, taskById }) {
  const rec = running ? null : lastRun?.steps?.find((x) => x.id === step.id) ?? null;
  const status = rec?.status ?? null;
  const reason = status === "skipped" || status === "failed" ? rec?.reason ?? null : null;
  const base = (type, title, text, icon, extra) => ({ ...node(step.id, type, step.id, title, text, icon, status, extra), reason });
  if (step.kind === "approval") return base("approval", "Approval", step.message || "Continue?", "approval");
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
 * What the canvas draws: `{ layers }`, each layer an array of nodes. `lastRun` is the last finished history run of the task
 * (or null), `running` whether one is running now (then the trigger shows running and the steps show nothing),
 * `taskById` maps an id to a task, `scheduleText` a task to its trigger text.
 */
export function canvasModel({ task, lastRun, running, taskById, scheduleText }) {
  const steps = task.steps ?? [];
  const trigger = node("trigger", "trigger", null, "Trigger",
    task.schedule ? `${scheduleText(task)}${task.paused ? " · paused" : ""}` : "Run by hand", "trigger", running ? "running" : null);
  return { layers: [[trigger], ...levelsOf(steps).map((layer) => layer.map((i) => stepNode(steps[i], { lastRun, running, taskById })))] };
}

// ---- editing (the editor tab works on step objects that carry `id`, `kind` and `parallel`, like stored steps) ----

/** What New starts from: a trigger (run by hand) and one empty command step, selected. */
export const newDraft = () => ({ name: "", schedule: null, steps: [{ id: "s1", kind: "command", command: "" }], selected: "s1" });

/**
 * Clears `parallel` where a step cannot run alongside the one above it: the first step, an approval step and the step right
 * after an approval step. Changes the steps in place and returns them.
 */
export function normalizeParallel(steps) {
  steps.forEach((s, i) => {
    if (s.parallel && (i === 0 || s.kind === "approval" || steps[i - 1].kind === "approval")) s.parallel = false;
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
