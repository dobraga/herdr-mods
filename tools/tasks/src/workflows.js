// Workflows: an ordered list of steps (shell commands and agent prompts) where a step may use the results of earlier
// ones through {{steps.<id>.<field>}} templates. Pure: no I/O. The daemon plugs in how a step really runs (`execStep`);
// the Tasks panel uses the same module, kept byte-identical by hand with the copy in dg-tasks (cmp in the plan), to validate and to offer variables.
//
// How a result reaches the next step depends on what the next step is:
//   - prompt: {{steps.<id>.<field>}} in the prompt text is replaced by the value (no shell is involved).
//   - command: NEVER by text substitution (a previous answer could carry shell syntax and would run). The results are
//     exported as environment variables instead, $HERDR_<ID>_<FIELD> (HERDR_S1_STDOUT, HERDR_S2_RESPONSE, ...), so the
//     shell treats them as data: `echo "$HERDR_S1_STDOUT"`.
//
// Step:   { id, kind: "command" | "prompt" | "task" | "workflow" | "approval" | "alert" | "condition", command?, prompt?, message?, agent?, model?, effort?, cwd?,
//           when: "always" | "prev_ok" | "prev_output", onFailure: "stop" | "continue", parallel?: boolean,
//           level?: "info" | "warn", check?: { step, field, op, value? }, branch?: { of, on: "yes" | "no" } }
//         `parallel: true` runs the step alongside the step above it (a layer of up to 3); see `levelsOf`.
//         An alert's `message` (with results filled in) is what it says, at `level`; a condition's `check` is answered yes or no;
//         a step with `branch` runs only when its condition (a step above) answered `on`.
// Result: command -> { stdout, stderr, exit_code, failed }   prompt -> { response, exit_code, failed }
//         approval -> { response: "approved", exit_code, failed }  (its `message` may use earlier results; `expiresHours` closes it unanswered)
//         alert -> { response (the message, results filled in), exit_code, failed }   condition -> { response: "yes" | "no", exit_code, failed }

export const ID_RE = /^[a-z][a-z0-9_]{0,31}$/;
export const FIELDS = {
  command: ["stdout", "stderr", "exit_code", "failed"],
  prompt: ["response", "exit_code", "failed"],
  // A nested workflow answers with its last step's output.
  workflow: ["response", "stdout", "exit_code", "failed"],
  // An approval step only records that a person let the run go on.
  approval: ["response", "exit_code", "failed"],
  // An alert answers with its message.
  alert: ["response"],
  // A condition answers "yes" or "no".
  condition: ["response"],
};
export const MAX_LAYER = 3;
const APPROVAL_MAX = 1000; // characters of an approval message, with results filled in
const REF_RE = /\{\{\s*steps\.([a-z][a-z0-9_]{0,31})\.([a-z_]+)\s*\}\}/g;

// A task step has no text of its own; its optional `input` (extra context for a referenced prompt) is what can use results.
export const textOf = (s) => (s.kind === "prompt" ? s.prompt : s.kind === "task" ? s.input : s.kind === "alert" || s.kind === "approval" ? s.message : s.kind === "condition" ? "" : s.command) ?? "";

/** The step of a workflow whose only step is a command or prompt step (a one-step workflow), else null. */
export const soleStep = (task) => (task?.steps?.length === 1 && (task.steps[0].kind === "command" || task.steps[0].kind === "prompt") ? task.steps[0] : null);

/** A step that never runs side by side: an approval, a condition, or a step of a condition's branch. */
export const runsAlone = (s) => s?.kind === "approval" || s?.kind === "condition" || Boolean(s?.branch);

/**
 * The layers a workflow runs in, as arrays of step indices. A step with `parallel: true` joins the layer of the step above it;
 * every other step starts a new layer. An approval step, a condition and a step of a condition's branch are always alone in
 * their layer, so they can never run side by side.
 */
export function levelsOf(steps) {
  const layers = [];
  steps.forEach((s, i) => {
    const joins = i > 0 && s?.parallel === true && !runsAlone(s) && !runsAlone(steps[i - 1]);
    if (joins) layers[layers.length - 1].push(i);
    else layers.push([i]);
  });
  return layers;
}

export const LEVELS = ["info", "warn"];
// What a condition can test, with the words the canvas and the editor show.
export const OPS = [["equals", "is"], ["not_equals", "is not"], ["contains", "contains"], ["not_contains", "does not contain"], ["empty", "is empty"], ["not_empty", "is not empty"]];
export const FIELD_WORDS = { exit_code: "exit code", stdout: "output", stderr: "errors", response: "answer", failed: "failed" };
/** Whether a test compares with a value (is empty / is not empty do not). */
export const needsValue = (op) => op !== "empty" && op !== "not_empty";

/** Whether a condition's check holds for the recorded results; values are compared as trimmed text, a step that did not run reads as "". */
export function checkHolds(check, results) {
  const v = results[check?.step]?.[check?.field];
  const have = v === undefined || v === null ? "" : String(v).trim();
  const want = String(check?.value ?? "").trim();
  switch (check?.op) {
    case "equals": return have === want;
    case "not_equals": return have !== want;
    case "contains": return have.includes(want);
    case "not_contains": return !have.includes(want);
    case "empty": return have === "";
    case "not_empty": return have !== "";
    default: return false;
  }
}

/** A check in words for the condition card, e.g. `s1 exit code is "0"`. */
export function describeCheck(check) {
  if (!check?.step) return "Pick a step to check";
  const op = OPS.find(([k]) => k === check.op)?.[1] ?? String(check.op ?? "?");
  return `${check.step} ${FIELD_WORDS[check.field] ?? check.field} ${op}${needsValue(check.op) ? ` ${JSON.stringify(String(check.value ?? ""))}` : ""}`;
}

// legacy kind: tasks saved before workflows
/**
 * A stored task as a workflow. Legacy kinds (`command`, `script`, `prompt`, `set`) become `kind: "workflow"` with `steps`;
 * a legacy kind wins over stale `steps`. Nested `set` steps become `workflow` steps. Unknown kinds come back unchanged.
 */
export function migrateTask(task) {
  if (!task || typeof task !== "object") return task;
  const { command, cwd, prompt, agent, model, effort, permission, ...rest } = task;
  if (task.kind === "command" || task.kind === "script") {
    return { ...rest, kind: "workflow", steps: [{ id: "s1", kind: "command", command, ...(cwd ? { cwd } : {}) }] };
  }
  if (task.kind === "prompt") {
    return { ...rest, kind: "workflow", steps: [{ id: "s1", kind: "prompt", prompt, agent, ...(model ? { model } : {}), ...(effort ? { effort } : {}), permission: permission ?? "read-only" }] };
  }
  if (task.kind === "set" || task.kind === "workflow") {
    return { ...task, kind: "workflow", steps: (Array.isArray(task.steps) ? task.steps : []).map((s) => (s?.kind === "set" ? { ...s, kind: "workflow" } : s)) };
  }
  return task;
}

/** Give every step without a valid, unique id the next free `sN`. Returns new step objects. */
export function assignIds(steps) {
  const used = new Set();
  const out = steps.map((s) => ({ ...s }));
  for (const s of out) {
    if (s.id && ID_RE.test(s.id) && !used.has(s.id)) used.add(s.id);
    else s.id = null;
  }
  let n = 1;
  for (const s of out) {
    if (s.id) continue;
    while (used.has(`s${n}`)) n++;
    s.id = `s${n}`;
    used.add(s.id);
  }
  return out;
}

const ENV_MAX = 32 * 1024; // each variable; the whole environment must stay under the OS limit (about 2 MB)

/** The environment variable a command step reads a result from. */
export const envName = (id, field) => `HERDR_${String(id).toUpperCase()}_${String(field).toUpperCase()}`;

/** Every recorded result as environment variables (values trimmed of trailing whitespace and capped). */
export function envFor(results) {
  const env = {};
  for (const [id, r] of Object.entries(results)) {
    for (const [field, v] of Object.entries(r ?? {})) {
      if (v === undefined || v === null || typeof v === "object") continue;
      const text = String(v).replace(/\0/g, "").replace(/\s+$/, ""); // a NUL byte makes the whole env invalid and every later command fail to start
      env[envName(id, field)] = text.length > ENV_MAX ? text.slice(-ENV_MAX) : text;
    }
  }
  return env;
}

/** Every {{steps.id.field}} in a text, in order. */
export function referencesIn(text) {
  const out = [];
  for (const m of String(text ?? "").matchAll(REF_RE)) out.push({ id: m[1], field: m[2], raw: m[0] });
  return out;
}

/** What step `index` may reference: the steps of earlier layers and the fields each one produces (for the editor's variable chips). */
export function availableVars(steps, index) {
  const layer = levelsOf(steps).find((l) => l.includes(index));
  const limit = layer ? layer[0] : index;
  return steps.slice(0, limit).map((s) => ({ id: s.id, kind: s.kind, fields: FIELDS[s.kind] ?? [] }));
}

/** What to insert for a chip: the template for a prompt or alert step, the environment variable for a command step. */
export function insertionFor(targetKind, id, field) {
  return targetKind === "prompt" || targetKind === "alert" ? `{{steps.${id}.${field}}}` : `"$${envName(id, field)}"`;
}

/** Problems that would make the workflow fail at run time, found before saving. [] means fine. */
export function validateWorkflow(steps) {
  const problems = [];
  if (!steps.length) return ["The workflow has no steps."];
  const seen = new Map();
  const layers = levelsOf(steps);
  const layerOf = (i) => layers.findIndex((l) => l.includes(i));
  steps.forEach((s, i) => {
    const at = `Step ${i + 1}`;
    if (!ID_RE.test(String(s.id ?? ""))) problems.push(`${at}: id "${s.id}" must match [a-z][a-z0-9_]{0,31}.`);
    else if (seen.has(s.id)) problems.push(`${at}: id "${s.id}" is already used by step ${seen.get(s.id) + 1}.`);
    else seen.set(s.id, i);
    if (!["command", "prompt", "workflow", "task", "approval", "alert", "condition"].includes(s.kind)) problems.push(`${at}: unknown kind "${s.kind}".`);
    if (s.kind === "task" && !s.ref) problems.push(`${at}: no task chosen.`);
    if (s.kind !== "task" && s.kind !== "workflow" && s.kind !== "approval" && s.kind !== "condition" && !String(textOf(s)).trim()) problems.push(`${at}: ${s.kind === "prompt" ? "the prompt" : s.kind === "alert" ? "the message" : "the command"} is empty.`);
    if (s.kind === "approval" && s.expiresHours != null && !(Number.isFinite(s.expiresHours) && s.expiresHours > 0)) problems.push(`${at}: "expires after" must be a number of hours above 0.`);
    if (s.kind === "alert" && !LEVELS.includes(s.level ?? "info")) problems.push(`${at}: unknown alert level "${s.level}".`);
    if (s.kind === "condition") {
      const c = s.check ?? {};
      const j = c.step ? steps.findIndex((x) => x.id === c.step) : -1;
      if (!c.step) problems.push(`${at}: the condition has no step to check.`);
      else if (j === -1) problems.push(`${at}: the condition checks "${c.step}", a step that does not exist.`);
      else if (layerOf(j) >= layerOf(i)) problems.push(`${at}: the condition can only check a step of an earlier layer.`);
      else if (FIELDS[steps[j].kind] && !FIELDS[steps[j].kind].includes(c.field)) problems.push(`${at}: a ${steps[j].kind} step has no "${c.field}" (it has ${FIELDS[steps[j].kind].join(", ")}).`);
      if (!OPS.some(([k]) => k === c.op)) problems.push(`${at}: unknown test "${c.op}".`);
      if (s.branch) problems.push(`${at}: a condition cannot sit inside a branch.`);
    }
    if (s.branch) {
      const c = steps.findIndex((x) => x.id === s.branch.of);
      if (c === -1 || c >= i || steps[c].kind !== "condition") problems.push(`${at}: its branch belongs to "${s.branch.of}", which is not a condition step above it.`);
      else if (steps.slice(c + 1, i).some((x) => x.branch?.of !== s.branch.of)) problems.push(`${at}: a branch step must come right after its condition or another step of the same condition.`);
      if (s.branch.on !== "yes" && s.branch.on !== "no") problems.push(`${at}: a branch is "yes" or "no", not "${s.branch.on}".`);
    }
    if (!["always", "prev_ok", "prev_output"].includes(s.when ?? "always")) problems.push(`${at}: unknown "run when" value "${s.when}".`);
    if (!["stop", "continue"].includes(s.onFailure ?? "stop")) problems.push(`${at}: unknown "on failure" value "${s.onFailure}".`);
    if ((s.when === "prev_ok" || s.when === "prev_output") && layerOf(i) === 0) problems.push(`${at}: the first step has no previous step to depend on.`);
    if (s.parallel) {
      if (i === 0) problems.push(`${at}: the first step has nothing to run alongside.`);
      else if (s.kind === "approval" || steps[i - 1].kind === "approval") problems.push(`${at}: an approval step runs on its own.`);
      else if (s.kind === "condition" || steps[i - 1].kind === "condition") problems.push(`${at}: a condition step runs on its own.`);
      else if (s.branch || steps[i - 1].branch) problems.push(`${at}: a step in a branch runs on its own.`);
    }
    if (layers[layerOf(i)]?.[MAX_LAYER] === i) problems.push(`${at}: at most ${MAX_LAYER} steps can run side by side.`);
    if (s.kind === "command" && referencesIn(textOf(s)).length) {
      const r = referencesIn(textOf(s))[0];
      problems.push(`${at}: a command cannot use ${r.raw} (a previous answer could run as shell code). Read it from the environment instead: "$${envName(r.id, r.field)}".`);
      return;
    }
    for (const r of referencesIn(textOf(s))) {
      const j = seen.get(r.id) ?? steps.findIndex((x) => x.id === r.id);
      if (j === -1) problems.push(`${at}: ${r.raw} refers to a step that does not exist.`);
      else if (j >= i) problems.push(`${at}: ${r.raw} refers to ${j === i ? "the step itself" : "a later step"}; only earlier steps can be used.`);
      else if (layerOf(j) === layerOf(i)) problems.push(`${at}: ${r.raw} refers to a step in its own layer; steps side by side cannot use each other's results.`);
      else if (FIELDS[steps[j].kind] && !FIELDS[steps[j].kind].includes(r.field)) problems.push(`${at}: ${r.raw}: a ${steps[j].kind} step has no "${r.field}" (it has ${FIELDS[steps[j].kind].join(", ")}).`);
    }
  });
  return problems;
}

/**
 * What would make a hook (`schedule.on`) fail at run time because it could act before a person approved it: [] unless the
 * task is a hook without `actOnEvents`. Branches are ignored (the run checks them). `tasks` are the saved ones, to see
 * what a reference step runs; a reference that cannot be found is left to the run.
 */
export function eventProblems(task, tasks = []) {
  if (!task?.schedule?.on || task.actOnEvents === true) return [];
  const problems = [];
  const acts = (s, owner) => s.kind === "prompt" && ((s.agent ?? "claude") !== "claude" || (s.permission ?? owner.permission ?? "read-only") !== "read-only");
  const steps = migrateTask(task).steps ?? [];
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    if (s.kind === "approval") break;
    let acting = acts(s, task) || s.kind === "workflow";
    if (s.kind === "task") {
      const found = tasks.find((t) => t.id === s.ref);
      if (found) {
        const t = migrateTask(found);
        const one = soleStep(t);
        acting = one ? acts(one, t) : true;
      }
    }
    if (acting) problems.push(`Step ${i + 1}: needs an approval before it, or "act without asking"`);
  }
  return problems;
}

/** Substitute {{steps.id.field}} with recorded results. A reference to a step that did not run becomes an empty string. */
export function render(text, results) {
  return String(text ?? "").replace(REF_RE, (_m, id, field) => {
    const v = results[id]?.[field];
    return v === undefined || v === null ? "" : String(v).replace(/\s+$/, "");
  });
}

/**
 * Run a workflow. `execStep(step, text, env)` really runs one step and resolves to a result object, or rejects. For a prompt,
 * `text` is the prompt with {{steps...}} substituted and `env` is {}; for a command, `text` is the command exactly as
 * written and `env` holds the previous results as HERDR_<ID>_<FIELD> variables. Returns { status, steps: [{ id, status, result?, reason? }] }.
 * Steps run in layers (`levelsOf`): the steps of a layer run at the same time and see only the results of earlier layers.
 * Retry: `hooks.from` (index) and `hooks.seed` (results by step id) resume a workflow at a step; a step inside a layer resumes at
 * the start of its layer. `hooks.approve` (a step id) lets the run pass that approval step. Once `hooks.stopped()` answers
 * true, no further step starts (recorded "skipped: stopped") and the workflow is not "done".
 * Step status: "done" | "failed" | "skipped" | "waiting". Workflow status: "done" | "failed" | "waiting".
 *   - `when` decides whether a step runs, looking at the previous layer: "prev_ok" needs all of it to have succeeded;
 *     "prev_output" additionally needs its joined stdout/response to be non-empty.
 *   - `onFailure: "stop"` ends the workflow after a layer with a failed step (later steps are recorded "skipped: workflow stopped");
 *     "continue" goes on. A workflow with any failed step is failed, even when it continued.
 *   - An approval step never calls `execStep`: it is done when `hooks.approve` names it, else it is "waiting" and every later
 *     step is skipped ("waiting for approval"). The workflow is then "waiting" unless a step failed. `hooks.onEnd` is called
 *     for a passed approval.
 *   - A condition and an alert step never call `execStep` either and never fail. A condition answers "yes" or "no" (`checkHolds`);
 *     an alert is done with its message, results filled in, and its record carries `level` and `message`. `hooks.onEnd` is called for both.
 *   - A step with `branch` runs only when its condition answered `branch.on`; otherwise it is skipped ("branch not taken", or
 *     "condition did not run" when the condition has no answer). On a retry a kept branch step whose kept condition answered
 *     the other way is recorded "branch not taken" again.
 *   - For `when`, the previous layer is the nearest earlier one that is not only steps of a branch that was not taken.
 */
export async function runWorkflow(steps, execStep, hooks = {}) {
  const results = {};
  const records = new Array(steps.length);
  const layers = levelsOf(steps);
  let stopped = false;
  let waiting = false;
  let anyFailed = false;
  let halted = false;
  // Retry: layers before `hooks.from` keep the results of the earlier run (`hooks.seed`) and are not run again.
  const from = Math.max(0, hooks.from ?? 0);
  let first = layers.findIndex((l) => l[l.length - 1] >= from);
  if (first === -1) first = layers.length;
  for (let li = 0; li < layers.length; li++) {
    const layer = layers[li];
    if (li < first) {
      for (const i of layer) {
        const step = steps[i];
        const kept = hooks.seed?.[step.id];
        if (kept) results[step.id] = kept;
        const notTaken = !kept && step.branch && results[step.branch.of] && results[step.branch.of].response !== step.branch.on;
        records[i] = notTaken
          ? { id: step.id, status: "skipped", reason: "branch not taken", kept: true }
          : { id: step.id, status: kept && !kept.failed ? "done" : "skipped", reason: "kept from the previous run", result: kept, kept: true };
        if (kept?.failed) anyFailed = true;
      }
      continue;
    }
    // For `when`, the previous layer is the nearest earlier one that is not only steps of a branch that was not taken.
    let back = li - 1;
    while (back >= 0 && layers[back].every((i) => records[i]?.reason === "branch not taken")) back--;
    const before = back >= 0 ? layers[back].map((i) => records[i]) : [];
    const snapshot = { ...results };
    const runnable = [];
    for (const i of layer) {
      const step = steps[i];
      if (stopped) { records[i] = { id: step.id, status: "skipped", reason: "workflow stopped" }; continue; }
      if (waiting) { records[i] = { id: step.id, status: "skipped", reason: "waiting for approval" }; continue; }
      if (hooks.stopped?.()) { halted = true; records[i] = { id: step.id, status: "skipped", reason: "stopped" }; continue; }
      if (step.branch) {
        const c = results[step.branch.of];
        if (!c) { records[i] = { id: step.id, status: "skipped", reason: "condition did not run" }; continue; }
        if (c.response !== step.branch.on) { records[i] = { id: step.id, status: "skipped", reason: "branch not taken" }; continue; }
      }
      const when = step.when ?? "always";
      if (when !== "always") {
        if (!before.length || before.some((r) => r?.status !== "done")) { records[i] = { id: step.id, status: "skipped", reason: "previous step did not succeed" }; continue; }
        const out = before.map((r) => (r.result?.response || r.result?.stdout) ?? "").join("\n"); // a prompt step's stdout is raw JSON, always non-empty: its answer decides
        if (when === "prev_output" && !String(out).trim()) { records[i] = { id: step.id, status: "skipped", reason: "previous step produced no output" }; continue; }
      }
      if (step.kind === "condition") {
        const result = { response: checkHolds(step.check, snapshot) ? "yes" : "no", exit_code: 0, failed: false };
        results[step.id] = result;
        records[i] = { id: step.id, status: "done", result };
        hooks.onEnd?.(step, i, records[i]);
        continue;
      }
      if (step.kind === "alert") {
        const message = render(step.message, snapshot).trim();
        const result = { response: message, exit_code: 0, failed: false };
        results[step.id] = result;
        records[i] = { id: step.id, status: "done", result, level: step.level === "warn" ? "warn" : "info", message };
        hooks.onEnd?.(step, i, records[i]);
        continue;
      }
      if (step.kind === "approval") {
        if (hooks.approve === step.id) {
          const result = { response: "approved", exit_code: 0, failed: false };
          results[step.id] = result;
          records[i] = { id: step.id, status: "done", result };
          hooks.onEnd?.(step, i, records[i]);
        } else {
          waiting = true;
          const message = render(step.message, snapshot).trim().slice(0, APPROVAL_MAX);
          records[i] = { id: step.id, status: "waiting", reason: "waiting for approval", ...(message ? { message } : {}), ...(step.expiresHours > 0 ? { expiresHours: step.expiresHours } : {}) };
        }
        continue;
      }
      runnable.push(i);
    }
    await Promise.all(runnable.map(async (i) => {
      const step = steps[i];
      hooks.onStart?.(step, i);
      let result;
      try {
        result = step.kind === "prompt" ? await execStep(step, render(textOf(step), snapshot), {}) : await execStep(step, textOf(step), envFor(snapshot));
      } catch (e) {
        result = { exit_code: -1, failed: true, error: e instanceof Error ? e.message : String(e), stdout: "", stderr: "", response: "" };
      }
      result = { exit_code: 0, failed: false, ...result };
      result.failed = Boolean(result.failed) || result.exit_code !== 0;
      results[step.id] = result;
      const rec = { id: step.id, status: result.failed ? "failed" : "done", result };
      records[i] = rec;
      hooks.onEnd?.(step, i, rec);
    }));
    for (const i of runnable) {
      if (records[i].status === "failed") {
        anyFailed = true;
        if ((steps[i].onFailure ?? "stop") === "stop") stopped = true;
      }
    }
  }
  return { status: anyFailed || halted ? "failed" : waiting ? "waiting" : "done", steps: records };
}
