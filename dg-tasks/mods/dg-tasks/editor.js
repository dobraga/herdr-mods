// Tasks: the editor tab: the form, its steps, validation and save.

import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from "gpui-base";
import { exec as hostExec, theme, spaces, panes, run, notify, readTextFile, props, focused } from "herdr";
import { TASKS_REL } from "./scope.js";
import { tasksOn, readOn, sh } from "./machine-io.js";
import { availableVars, insertionFor, validateWorkflow, eventProblems, soleStep, runsAlone, OPS, FIELD_WORDS, needsValue } from "./workflows.js";
import { newDraft, normalizeParallel, keepLayer, insertAt, layerEnd, problemsByNode, dropBranch, pickCheckStep, checkFields, hookText, hookSteps } from "./graph.js";
import { parseStore, newId, tasksFor, upsert, remove } from "./store.js";
import { limited } from "./exec-limit.js";
import { PRESETS, tint, WC, human, atText, scheduleText, until, activeProfile, profileName, colored } from "./common.js";

const exec = limited(hostExec, { max: 3 });

const PERMISSIONS = [["read-only", "Read-only"], ["edit", "Can edit files"], ["full", "Full access"]];
const PERMISSION_NOTE = {
  "read-only": "May read and search, not change anything. Agy cannot guarantee this, so it only runs in a new worktree.",
  edit: "May edit files in the worktree or folder; commands that change things are still refused.",
  full: "No safety prompts at all. Unattended runs can change or delete anything the agent can reach.",
};

const EFFORT_ORDER = ["low", "medium", "high", "xhigh", "max"];

// With no level chosen, the model's own default: a middle level if it has one.
const defaultVariant = (v) => v.medium ?? v.high ?? v.low ?? Object.values(v)[0];

const WORKSPACES = [["worktree", "New worktree"], ["root", "Folder root"]];
const CATCHUP = [["", "Use the default from Settings"], ["-1", "Only on time: skip it if missed"], ["30", "Run it if back within 30 min"], ["120", "Run it if back within 2 hours"], ["360", "Run it if back within 6 hours"], ["720", "Run it if back within 12 hours"], ["1440", "Run it if back within 24 hours"]];

const WHEN = [["always", "Always run this step"], ["prev_ok", "Only if the previous step succeeded"], ["prev_output", "Only if the previous step succeeded and printed something"]];
const ON_FAIL = [["stop", "Stop the workflow (the remaining steps are skipped)"], ["continue", "Keep going (the workflow still ends as failed)"]];

const HOOK_KINDS = [["blocked", "Blocked"], ["done", "Done"], ["error", "Error"]];
const HOOK_PRESETS = [["triage", "Triage only"], ["plan", "Plan, then ask me"], ["act", "Plan and act"]];
const EXPIRES = [["", "Never"], ["24", "24 hours"], ["48", "48 hours"], ["168", "7 days"]];

// The brain briefing of a folder on the task's machine; $1 empty = the home folder.
const BRAIN = 'b=$(command -v brain 2>/dev/null) || b="$HOME/.local/bin/brain"; [ -x "$b" ] || exit 127; exec "$b" context --cwd "${1:-$HOME}"';

// "YYYY-MM-DD HH:MM" in local time as an ISO string, or null when it is not a real time in that form.
function parseAt(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(String(text ?? "").trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return Number.isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1 || d.getHours() !== +m[4] ? null : d.toISOString();
}

export const editorMethods = {
  // New and Edit open the editor as a tab of the active space: this same mod, as the only pane of that tab, with the task id,
  // the folder and the machine in its props. `preset` fills a new workflow ({name, steps}) or picks the node to show first
  // ({select: "trigger"}).
  edit(task, cx, preset = null) {
    const space = spaces().find((s) => s.active);
    if (!space) { notify({ title: "No active space", body: "", level: "warning" }); return; }
    run("tab.new", { name: task ? `Edit ${task.name}` : "New workflow", space: space.id, mod: "dg-tasks", props: { editor: { id: task?.id ?? null, folder: this.folder, on: this.on, preset } } });
  },

  // Builds the editor state once the store has loaded: from the saved task, else from a new draft plus the preset.
  openEditor(cx) {
    const ed = this.editor;
    const task = ed.id ? this.taskById(ed.id) : null;
    if (ed.id && !task) { this.editorGone = true; return; }
    const preset = ed.preset ?? {};
    const src = task ?? { ...newDraft(), ...(preset.name ? { name: preset.name } : {}), ...(preset.steps?.length ? { steps: preset.steps } : {}) };
    const field = (value, placeholder, onChange) => {
      const s = InputState.new({ placeholder, value: value ?? "" });
      s.on("change", (_e, cx) => { onChange?.(cx); cx.notify(); });
      return s;
    };
    const steps = (src.steps ?? []).reduce((acc, st) => (acc.push(this.stepEditor(st, acc.map((x) => x.id))), acc), []);
    const on = src.schedule?.on;
    const trigger = on ? "on" : src.schedule?.at ? "at" : src.schedule?.cron ? "cron" : "manual";
    const sourceKind = !on || on.source === "herdr" ? "herdr" : "script";
    this.form = {
      id: task?.id ?? null, original: task, steps, trigger,
      selected: preset.select === "trigger" ? "trigger" : steps[0]?.id ?? "trigger",
      name: field(src.name, "backup, nightly-tests, issue-triage"),
      cron: field(src.schedule?.cron ?? "0 9 * * 1-5", "0 9 * * 1-5", (cx) => this.preview(cx)),
      at: field(src.schedule?.at ? atText(src.schedule.at) : "", "YYYY-MM-DD HH:MM"),
      sourceKind, sourceName: field(sourceKind === "script" ? on.source : "", "name given to emit, empty = any script"),
      kinds: on ? [...(on.kinds ?? [])] : ["blocked"], contains: field(on?.contains, "optional text in the title, message or folder"),
      actOnEvents: src.actOnEvents === true, preset: null, brain: {},
      catchUp: src.catchUpMinutes ? String(src.catchUpMinutes) : "",
      workspace: src.workspace === "root" ? "root" : "worktree",
      global: task?.folder === "@*", profile: task?.folder?.startsWith("@") && task.folder !== "@*" ? task.folder.slice(1) : null,
      result: null, seq: 0, error: null, openId: null, menu: null, checked: false, saving: false,
    };
    this.preview(cx);
    this.brainLookup(cx);
    this.claimTab();
    this.baseline = this.snapshot();
    cx.spawn(async (cx) => { await this.loadAgents(); cx.notify(); });
  },

  // The editor's own tab: the pane's tab when props carry the pane, else the tab that was focused when the editor opened
  // (tab.new focuses the new tab), kept only while it holds a dg-tasks pane.
  claimTab() {
    const pane = props()?.pane;
    const mine = pane ? panes().find((p) => p.pane === pane)?.tab : null;
    if (mine) { this.tabId = mine; return; }
    const tab = focused()?.tab;
    if (tab && panes().filter((p) => p.tab === tab).length === 1) this.tabId = tab;
  },

  // Everything the person can change, as one string: compared with the baseline to know about unsaved changes.
  snapshot() {
    const f = this.form;
    return JSON.stringify([f.name.value(), this.stepsOut(f), f.trigger, f.cron.value(), f.at.value(), f.catchUp, f.workspace, f.sourceKind, f.sourceName.value(), f.kinds, f.contains.value(), f.actOnEvents]);
  },

  isDirty() {
    return Boolean(this.form && this.baseline !== undefined && this.snapshot() !== this.baseline);
  },

  // Closes the editor's own tab. Without a tab id for this pane it says so and leaves the tab open.
  closeEditor() {
    if (!this.tabId) this.claimTab();
    // The person just clicked in this tab, so it is the focused one; the editor is the only pane of its tab.
    if (!this.tabId) { const tab = focused()?.tab; if (tab && panes().filter((p) => p.tab === tab).length === 1) this.tabId = tab; }
    if (!this.tabId) { notify({ title: "Could not close this tab", body: "Close it by hand.", level: "warning" }); return; }
    run("tab.close", { id: this.tabId, confirmed: true });
  },

  // One step of the editor. Every text state is made here, once, so switching the kind never makes state while rendering.
  // Ids are fixed once given (`s1`, `s2`, ...) so references stay valid when steps move. A stored `workflow` step (a nested
  // reference) is edited as a saved-task step.
  stepEditor(st, used = []) {
    let n = 1;
    while (used.includes(`s${n}`)) n++;
    const notify_ = (s) => (s.on("change", (_e, cx) => cx.notify()), s);
    const kind = st.kind === "workflow" ? "task" : ["command", "prompt", "task", "approval", "alert", "condition"].includes(st.kind) ? st.kind : "command";
    const e = {
      id: st.id ?? `s${n}`, kind, ref: st.ref ?? null, parallel: st.parallel === true,
      when: st.when ?? "always", onFailure: st.onFailure ?? "stop",
      agent: st.agent || this.agentList?.[0]?.id || "claude", effort: st.effort ?? "", permission: st.permission ?? "read-only",
      command: notify_(TextareaState.new({ placeholder: "A shell command, e.g. ./scripts/backup.sh --full", value: st.command ?? "" })),
      cwd: notify_(InputState.new({ placeholder: "optional subfolder", value: st.cwd ?? "" })),
      prompt: notify_(TextareaState.new({ placeholder: "What should the agent do each time?", value: st.prompt ?? "" })),
      model: notify_(InputState.new({ placeholder: "agent default", value: st.model ?? "" })),
      input: notify_(TextareaState.new({ placeholder: "Optional extra context for this prompt. Use the chips to pass an earlier result.", value: st.input ?? "" })),
      // How long an approval waits (hours); the stored value stays on offer among the pills.
      expiresHours: st.expiresHours ?? null, storedExpires: st.expiresHours ?? null,
      message: notify_(TextareaState.new({ placeholder: kind === "alert" ? "What to say, e.g. Backup failed: {{steps.s1.stderr}}" : "Continue?", value: st.message ?? "" })),
      level: st.level === "warn" ? "warn" : "info",
      check: { step: st.check?.step ?? null, field: st.check?.field ?? "exit_code", op: st.check?.op ?? "equals", value: notify_(InputState.new({ placeholder: "a value, e.g. 0", value: st.check?.value ?? "0" })) },
      branch: st.branch ? { of: st.branch.of, on: st.branch.on } : null,
    };
    e.command.set_auto_grow(3, 8);
    e.prompt.set_auto_grow(4, 12);
    e.input.set_auto_grow(2, 8);
    e.message.set_auto_grow(2, 8);
    return e;
  },

  // The steps as stored: only the fields of each step's kind.
  stepsOut(f) {
    return f.steps.map((e) => {
      const common = { id: e.id, ...(e.when !== "always" ? { when: e.when } : {}), ...(!["approval", "alert", "condition"].includes(e.kind) ? { onFailure: e.onFailure } : {}), ...(e.parallel ? { parallel: true } : {}),
        ...(e.branch ? { branch: { of: e.branch.of, on: e.branch.on } } : {}) };
      if (e.kind === "alert") return { ...common, kind: "alert", level: e.level, message: e.message.value().trim() };
      if (e.kind === "condition") return { ...common, kind: "condition", check: { step: e.check.step, field: e.check.field, op: e.check.op, ...(needsValue(e.check.op) ? { value: e.check.value.value().trim() } : {}) } };
      if (e.kind === "approval") return { ...common, kind: "approval", ...(e.message.value().trim() ? { message: e.message.value().trim() } : {}), ...(e.expiresHours !== null ? { expiresHours: e.expiresHours } : {}) };
      if (e.kind === "task") return { ...common, kind: "task", ref: e.ref, ...(e.input.value().trim() ? { input: e.input.value() } : {}) };
      if (e.kind === "prompt") {
        const model = e.model.value().trim();
        return { ...common, kind: "prompt", prompt: e.prompt.value(), agent: e.agent, ...(model ? { model } : {}), ...(e.effort ? { effort: e.effort } : {}), permission: e.permission };
      }
      const cwd = e.cwd.value().trim().replace(/^\/+|\/+$/g, "");
      return { ...common, kind: "command", command: e.command.value(), ...(cwd ? { cwd } : {}) };
    });
  },

  taskById(id) {
    for (const [folder, list] of Object.entries(this.store.folders)) { const t = list.find((x) => x.id === id); if (t) return { ...t, folder }; }
    return null;
  },

  // What a step produces, for the variable chips: a saved task is what its one step is (command or prompt), else a workflow.
  stepKind(e) {
    if (e.kind !== "task") return e.kind;
    const t = e.ref ? this.taskById(e.ref) : null;
    return !t ? null : soleStep(t)?.kind ?? "workflow";
  },

  // True when `workflowId` is reachable from task `id` through workflow references (adding it would loop).
  reaches(id, workflowId, seen = new Set()) {
    if (id === workflowId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    const t = this.taskById(id);
    return t?.kind === "workflow" && (t.steps ?? []).some((st) => st.ref && this.reaches(st.ref, workflowId, seen));
  },

  // A detected script as a command step: its command, run in its subfolder of the active folder.
  scriptStep(sc) {
    const dir = sc.dir && this.folder && sc.dir.startsWith(this.folder + "/") ? sc.dir.slice(this.folder.length + 1) : "";
    return { id: "s1", kind: "command", command: sc.command, ...(dir ? { cwd: dir } : {}) };
  },

  // A detected script is not a saved task and is not saved as one: the new step carries a copy of its command.
  pickScript(f, sc, cx) {
    const { id: _id, ...step } = this.scriptStep(sc);
    this.addStep(f, step, cx);
  },

  // Adds a step where the open "+" menu points (a new layer, alongside a layer, or at the end of a condition's Yes or No
  // lane), else at the end, and selects it. A new condition checks the step above it (exit code is 0 when it has one).
  addStep(f, step, cx) {
    const at = f.menu ?? { index: f.steps.length, parallel: false };
    const e = this.stepEditor(step, f.steps.map((x) => x.id));
    if (at.branch) e.branch = { ...at.branch };
    if (e.kind === "condition" && !e.check.step) {
      e.check.step = f.steps[at.index - 1]?.id ?? null;
      const fields = e.check.step ? checkFields(this.earlierVars(f, at.index), e.check.step) : [];
      if (fields.length && !fields.includes(e.check.field)) e.check.field = fields[0];
    }
    f.steps = insertAt(f.steps, at.index, e, at.parallel && !runsAlone(e));
    f.selected = e.id;
    f.menu = null;
    cx.notify();
  },

  // The steps before step index `i` that a later step can use, with their fields (a saved task as the kind it runs as).
  // A short name for a step, to tell the ids apart in the Pass chips.
  stepName(e) {
    if (!e) return "";
    if (e.kind === "prompt") return e.agent || "claude";
    if (e.kind === "task") return this.taskById(e.ref)?.name ?? "task";
    return e.kind === "command" || !e.kind ? "command" : e.kind;
  },

  earlierVars(f, i) {
    return availableVars(this.stepsOut(f).map((x, j) => ({ ...x, kind: this.stepKind(f.steps[j]) ?? "command" })), i);
  },

  pickable(f) {
    return tasksFor(this.store, this.folder).filter((t) => t.id !== f.id && !(t.kind === "workflow" && f.id && this.reaches(t.id, f.id)));
  },

  // Cron validity and the next runs come from the scheduler's own parser.
  preview(cx) {
    const f = this.form;
    if (!f) return;
    const seq = ++f.seq;
    if (f.trigger !== "cron" || !(this.on || this.bin)) { f.result = null; return; }
    cx.spawn(async (cx) => {
      let result;
      try {
        const args = ["next", f.cron.value().trim(), "--count", "3"];
        const r = this.on ? await tasksOn(exec, this.on, args) : await exec(this.bin, args);
        result = JSON.parse(r.stdout || "{}");
        if (r.code !== 0 && !result.problem) throw new Error((r.stderr || r.stdout).trim());
      } catch (e) { result = { problem: String(e.message ?? e) }; }
      if (this.form === f && seq === f.seq) { f.result = result; cx.notify(); }
    });
  },

  // The `schedule.on` the form describes; kinds are kept for a script source too (they have no control there).
  hookOn(f) {
    const source = f.sourceKind === "herdr" ? "herdr" : f.sourceName.value().trim();
    const contains = f.contains.value().trim();
    return { ...(source ? { source } : {}), ...(f.kinds.length ? { kinds: [...f.kinds] } : {}), ...(contains ? { contains } : {}) };
  },

  // The folder a run of this task starts in, as brain sees it: "" (home) for a profile or global task.
  brainFolder(f) {
    return f.global || f.profile ? "" : this.folder ?? "";
  },

  // The brain project of that folder, asked once per folder: the name, or null (none, or no brain there).
  brainLookup(cx) {
    const f = this.form;
    const folder = this.brainFolder(f);
    if (folder in f.brain) return;
    f.brain[folder] = undefined;
    cx.spawn(async (cx) => {
      let project = null;
      try {
        const r = await sh(exec, this.on, BRAIN, [folder]);
        if (r.code === 0) project = /^# Brain context: (.+)$/m.exec(r.stdout)?.[1].trim() ?? null;
      } catch {}
      f.brain[folder] = project;
      cx.notify();
    });
  },

  // A preset replaces the steps of a new workflow; "Plan and act" also lets the hook act without asking.
  applyPreset(f, mode, cx) {
    f.preset = mode;
    f.steps = hookSteps(mode).reduce((acc, st) => (acc.push(this.stepEditor(st, acc.map((x) => x.id))), acc), []);
    f.actOnEvents = mode === "act";
    f.workspace = "worktree";
    f.menu = null;
    cx.notify();
  },

  // The trigger's problems: a bad cron (from the preview) or an `at` time that is not a time or not in the future.
  triggerProblems(f) {
    if (f.trigger === "cron") return f.result?.problem ? [f.result.problem] : [];
    if (f.trigger !== "at") return [];
    const iso = parseAt(f.at.value());
    if (!iso) return ["Write the time as YYYY-MM-DD HH:MM."];
    return Date.parse(iso) <= Date.now() ? ["Pick a time in the future."] : [];
  },

  // Everything Save checks, by node: `Step N:` problems go to step N, the trigger's to "trigger", the rest to "workflow".
  editorProblems(f) {
    const steps = this.stepsOut(f);
    const problems = validateWorkflow(steps);
    if (f.trigger === "on") {
      const hook = { steps, schedule: { on: this.hookOn(f) }, actOnEvents: f.actOnEvents };
      problems.push(...eventProblems(hook, Object.values(this.store.folders).flat()));
    }
    steps.forEach((s, i) => { if (s.kind === "task" && s.ref && !this.taskById(s.ref)) problems.push(`Step ${i + 1}: the chosen task no longer exists. Remove or replace it.`); });
    const out = problemsByNode(problems, steps);
    const trig = this.triggerProblems(f);
    if (trig.length) out.trigger = trig;
    const rest = [...(f.name.value().trim() ? [] : ["Give the workflow a name."]), ...(this.folder ? [] : ["No folder in the active space."])];
    if (rest.length) out.workflow = [...rest, ...(out.workflow ?? [])];
    return out;
  },

  // Save checks everything first; with any problem it saves nothing, marks the nodes and shows the first node with one.
  // Then it writes the store and closes the tab.
  save(cx) {
    const f = this.form;
    if (!f || f.saving) return;
    f.checked = true;
    f.confirm = false;
    f.error = null;
    const problems = this.editorProblems(f);
    if (Object.keys(problems).length) {
      const first = ["trigger", ...f.steps.map((e) => e.id)].find((k) => problems[k]);
      if (first) f.selected = first;
      cx.notify();
      return;
    }
    const steps = this.stepsOut(f);
    const target = f.global ? "@*" : f.profile ? `@${f.profile}` : this.folder;
    const old = f.original;
    const max = old?.schedule?.maxPerHour; // no control for it: the stored value is kept
    const schedule = f.trigger === "cron" ? { cron: f.cron.value().trim() } : f.trigger === "at" ? { at: parseAt(f.at.value()) }
      : f.trigger === "on" ? { on: this.hookOn(f), ...(max !== undefined ? { maxPerHour: max } : {}) } : null;
    const task = {
      id: f.id ?? newId(), name: f.name.value().trim(), kind: "workflow", steps, schedule,
      ...(steps.some((x) => x.kind === "prompt") ? { workspace: f.workspace } : {}),
      ...(schedule && !schedule.on && f.catchUp ? { catchUpMinutes: Number(f.catchUp) } : {}),
      ...(schedule?.on && f.actOnEvents ? { actOnEvents: true } : {}),
      ...(old?.timeoutMinutes ? { timeoutMinutes: old.timeoutMinutes } : {}),
      paused: false,
      ...(old?.pinned ? { pinned: true } : {}),
    };
    f.saving = true;
    cx.spawn(async (cx) => {
      try {
        // The editor's copy of the store can be up to 30 s old (another tab or the panel may have saved since): read it again
        // first, so this save does not undo theirs.
        const text = this.on ? await readOn(exec, this.on, `${TASKS_REL}/tasks.json`).catch(() => null) : await readTextFile(this.cmdFile).catch(() => null);
        if (text !== null) { this.store = parseStore(text); this.storeRaw = text; this.storeOn = this.on; }
        for (const k of Object.keys(this.store.folders)) if (k !== target && tasksFor(this.store, k).some((x) => x.id === task.id)) this.store = remove(this.store, k, task.id);
        this.store = upsert(this.store, target, task);
        if (!(await this.saveStore())) throw new Error("The task list of this machine has not loaded yet; try again.");
        // Saved: if the tab stays open (it could not close), a second Save updates this task instead of adding another.
        f.id = task.id;
        f.original = { ...task, folder: target };
        this.baseline = this.snapshot();
        f.saving = false;
        this.closeEditor();
      } catch (e) {
        f.saving = false;
        f.error = String(e?.message ?? e);
        await this.refresh(cx);
      }
      cx.notify();
    });
  },

  pickModel(f, base, cx) {
    const v = this.variants?.[f.agent];
    if (v && base) {
      const level = v[base]?.[f.effort] ? f.effort : "";
      if (!level) f.effort = "";
      f.model.set_value(level ? v[base][level] : Object.keys(v[base]).length ? defaultVariant(v[base]) : base);
    } else f.model.set_value(base);
    cx.notify();
  },

  pickEffort(f, level, cx) {
    f.effort = level;
    const v = this.variants?.[f.agent];
    if (v) {
      const base = Object.keys(v).find((b) => b === f.model.value().trim() || Object.values(v[b]).includes(f.model.value().trim()));
      if (base && Object.keys(v[base]).length) f.model.set_value(level && v[base][level] ? v[base][level] : defaultVariant(v[base]));
    }
    cx.notify();
  },

  // A stepped range: "Default" then each level as a segment; every segment up to the chosen one is filled, so it reads
  // as a slider from least to most. Clicking a segment picks it; clicking the chosen one again goes back to Default.
  range(id, levels, value, t, pick) {
    const at = levels.indexOf(value);
    return v_flex().gap(4)
      .child(h_flex().gap(3).children(levels.map((lv, i) =>
        div().id(`${id}-${lv}`).flex_1().h(8).rounded(4).cursor_pointer()
          .bg(i <= at ? t.accent : t.raised).hover((s) => s.opacity(0.8))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => pick(i === at ? "" : lv, cx)))))
      .child(h_flex().children([...levels.map((lv, i) =>
        div().flex_1().text_size(10.5).text_color(i === at ? t.foreground : t.dim).child(lv))]))
      .child(div().text_size(11).text_color(t.dim).child(at < 0 ? "Default: the agent decides" : `Effort: ${value}`));
  },

  // A dropdown we control ourselves: the trigger toggles `f.modelOpen`, the list opens right below it (in the form's
  // flow, so nothing can be clipped or lost behind a popup layer) and choosing an option closes it. The toolkit's
  // Select/Popup does not open from a plain click on a trigger we draw, so it is not used.
  dropdown(id, options, value, f, t, pick) {
    const current = options.find(([v]) => v === value);
    const trigger = h_flex().id(`${id}-trigger`).h(28).px(8).gap(6).items_center().rounded(6).bg(t.chrome).border(1)
      .border_color(f.openId === id ? t.accent : t.border).cursor_pointer().hover((s) => s.bg(t.hover)).w_full()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { f.openId = f.openId === id ? null : id; cx.notify(); })
      .child(div().flex_1().min_w(0).truncate().text_size(12).child(current ? current[1] : value || "Agent default"))
      .child(div().text_size(10).text_color(t.dim).child(f.openId === id ? "▴" : "▾"));
    const list = v_flex().id(`${id}-list`).w_full().max_h(240).overflow_y_scrollbar().p(4).gap(1).rounded(8).bg(t.popover).border(1).border_color(t.border)
      .children(options.map(([v, label]) =>
        h_flex().id(`${id}-opt-${v}`).h(26).px(8).items_center().rounded(5).text_size(12).cursor_pointer().gap(8)
          .bg(v === value ? t.selected : t.popover).text_color(v === value ? t.foreground : t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { f.openId = null; pick(v, cx); })
          .child(div().flex_1().min_w(0).truncate().child(label))
          .child(div().flex_none().text_size(10).text_color(t.dim).child(v))));
    return v_flex().gap(4).child(trigger).when(f.openId === id, (el) => el.child(list));
  },

  switch_(id, on, t, toggle) {
    return h_flex().id(id).w(30).h(17).flex_none().rounded(9).p(2).cursor_pointer().bg(on ? t.accent : t.input)
      .when(on, (el) => el.justify_end()).on_click((_e, cx) => toggle(cx))
      .child(div().size(13).rounded(7).bg(t.background));
  },

  // Form section card: a column with the look of a card row, no hover.
  formCard(id) {
    const t = theme();
    return v_flex().id(id).flex_none().p(10).gap(8).rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised);
  },

  // Framed 28 px field holder for an input.
  fieldFrame() {
    const t = theme();
    return h_flex().h(28).px(8).items_center().rounded(7).border_1().border_color(t.input).bg(t.background);
  },

  // The menu of a "+": what the new step is. A detected script adds a copy of its command; Approval is not offered alongside,
  // Condition neither alongside nor in a lane of another condition.
  addMenu(f, t) {
    const at = f.menu;
    const entry = (id, icon, label, note, pick) => h_flex().id(id).h(28).px(8).gap(8).items_center().rounded(5).text_size(12).cursor_pointer()
      .hover((x) => x.bg(t.hover)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => pick(cx))
      .child(icon).child(div().flex_1().min_w(0).truncate().child(label))
      .when(Boolean(note), (el) => el.child(div().flex_none().text_size(10).text_color(t.dim).child(note)));
    const ico = (path) => svg(path).size(13).flex_none().text_color(t.muted);
    const menu = v_flex().id("add-menu").mx(30).my(4).p(4).rounded(8).bg(t.popover).border_1().border_color(t.border)
      .child(entry("add-command", ico(WC + "terminal.svg"), "Command", null, (cx) => this.addStep(f, { kind: "command", command: "" }, cx)))
      .child(entry("add-prompt", image("icons/claude.svg").size(13).flex_none(), "Prompt", "an agent", (cx) => this.addStep(f, { kind: "prompt", prompt: "" }, cx)))
      .child(entry("add-task", ico("mods/dg-tasks/workflow.svg"), "Saved task", "pick it on the right", (cx) => this.addStep(f, { kind: "task" }, cx)));
    if (!at?.parallel) menu.child(entry("add-approval", ico("mods/dg-tasks/user-check.svg"), "Approval", "waits for Approve", (cx) => this.addStep(f, { kind: "approval" }, cx)));
    menu.child(entry("add-alert-info", ico("mods/dg-tasks/info.svg"), "Info alert", "shows a message", (cx) => this.addStep(f, { kind: "alert", level: "info", message: "" }, cx)))
      .child(entry("add-alert-warn", ico("mods/dg-tasks/triangle-alert.svg"), "Warning alert", "flags the run", (cx) => this.addStep(f, { kind: "alert", level: "warn", message: "" }, cx)));
    if (!at?.parallel && !at?.branch) menu.child(entry("add-condition", ico("mods/dg-tasks/split.svg"), "Condition", "yes or no branches", (cx) => this.addStep(f, { kind: "condition" }, cx)));
    for (const sc of this.scripts) menu.child(entry(`add-script-${sc.source}-${sc.name}`, ico(WC + "file-text.svg"), sc.name, `script · ${sc.source}`, (cx) => this.pickScript(f, sc, cx)));
    return menu;
  },

  // The small pieces of the side panel: a caption, a framed input, a framed textarea.
  editorBits(t) {
    const label = (s) => div().text_size(11).font_semibold().text_color(t.dim).child(s);
    const input = (state) => this.fieldFrame().child(Input.new(state).w_full().h_full().text_size(12).text_color(t.foreground));
    const area = (state) => div().p(8).rounded(7).border_1().border_color(t.input).bg(t.background).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Textarea.new(state).w_full().text_size(12));
    return { label, input, area };
  },

  // The editor tab: a toolbar (name, problem count, Cancel, Save), the canvas on the left (cards to select, "+" to add) and
  // the side panel of the selected card on the right. Problems are marked only after the first Save, so a new draft is not red.
  renderEditor(t, cx) {
    const root = v_flex().id("tasks-editor").size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13).track_focus(this.handle);
    const f = this.form;
    if (!f) return root.child(div().p(14).text_color(t.dim).child(this.editorGone ? "This task is gone: it was deleted, or it is saved on another machine." : "Loading…"));
    const problems = f.checked ? this.editorProblems(f) : {};
    const count = Object.values(problems).reduce((n, list) => n + list.length, 0);
    const where = `${this.on ?? "This computer"}${this.folder ? ` · ${this.folder.split("/").filter(Boolean).pop() ?? this.folder}` : ""}`;
    const toolbar = h_flex().h(46).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().size(26).flex_none().flex().items_center().justify_center().rounded(8).bg(tint(t.accent, "1f"))
        .child(svg("mods/dg-tasks/workflow.svg").size(14).flex_none().text_color(t.accent)))
      .child(div().w(260).flex_none().child(this.fieldFrame().border_color(problems.workflow ? t.ansi1 : t.input)
        .child(Input.new(f.name).w_full().h_full().text_size(12).text_color(t.foreground))))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(where))
      .when(count > 0, (el) => el.child(div().id("e-problems").flex_none().text_size(12).text_color(t.ansi1)
        .tooltip((problems.workflow ?? []).join("\n") || "Each problem is marked on its card")
        .child(count === 1 ? "1 problem" : `${count} problems`)))
      .when(f.confirm, (el) => el.child(div().flex_none().text_size(12).child("Save your changes?"))
        .child(this.button("e-keep", "Keep editing", t, (cx) => { f.confirm = false; cx.notify(); }))
        .child(this.button("e-discard", "Discard", t, () => this.closeEditor(), { danger: true }))
        .child(this.button("e-save-close", f.saving ? "Saving…" : "Save", t, (cx) => this.save(cx), { solid: true })))
      .when(!f.confirm, (el) => el.when(this.isDirty(), (e2) => e2.child(div().flex_none().text_size(11).text_color(t.dim).child("Unsaved changes")))
        .child(this.button("e-cancel", "Cancel", t, (cx) => { if (this.isDirty()) { f.confirm = true; cx.notify(); } else this.closeEditor(); }))
        .child(this.button("e-save", f.saving ? "Saving…" : "Save", t, (cx) => this.save(cx), { solid: true })));
    // The canvas draws the editor's state as a task; the trigger card shows the time as typed.
    const draft = {
      id: f.id ?? "", name: f.name.value(), paused: false, steps: this.stepsOut(f),
      schedule: f.trigger === "cron" ? { cron: f.cron.value().trim() } : f.trigger === "at" ? { at: f.at.value() } : f.trigger === "on" ? { on: this.hookOn(f) } : null,
    };
    const triggerText = () => (f.trigger === "on" ? hookText(this.hookOn(f)) : f.trigger === "at" ? `Once at ${f.at.value().trim() || "…"}` : human(f.cron.value().trim()));
    const canvas = div().id("e-canvas").flex_1().min_w(0).h_full().overflow_y_scrollbar()
      .child(h_flex().w_full().justify_center().py(10).child(this.renderCanvas(draft, t, cx, { width: 560, editor: { f, problems }, scheduleText: triggerText })));
    const side = div().id("e-side").w(340).flex_none().h_full().border_l(1).border_color(t.border).overflow_y_scrollbar().child(this.renderSide(t, cx, problems));
    return root.child(toolbar).child(h_flex().flex_1().min_h(0).w_full().child(canvas).child(side));
  },

  // The side panel: the selected card's problems at the top (after the first Save), then its fields.
  renderSide(t, cx, problems = {}) {
    const f = this.form;
    const bits = this.editorBits(t);
    const col = v_flex().p(12).gap(10);
    const errorBox = (lines) => v_flex().p(8).gap(4).rounded(7).bg(tint(t.ansi1, "1a")).text_size(12).text_color(t.ansi1).children(lines.map((x) => div().child(x)));
    if (f.error) col.child(errorBox([f.error]));
    if (problems[f.selected]?.length) col.child(errorBox(problems[f.selected]));
    if (f.selected === "trigger") return this.triggerSide(f, col, t, bits);
    const i = f.steps.findIndex((e) => e.id === f.selected);
    if (i < 0) return col.child(div().text_size(12).text_color(t.dim).child("Click a card to edit it, or + to add a step."));
    return this.stepSide(f, f.steps[i], i, col, t, bits);
  },

  // Trigger selected: when it runs (by hand, a cron schedule, or once at a time), catch-up, where it shows and where prompts run.
  triggerSide(f, col, t, { label, input }) {
    const when = this.formCard("e-when").child(label("TRIGGER"))
      .child(this.segmented("when", [["manual", "Run manually"], ["cron", "On a schedule"], ["at", "Once at a time"], ["on", "On an event"]], f.trigger, (v, cx) => { f.trigger = v; this.preview(cx); cx.notify(); }));
    if (f.trigger === "cron") {
      const res = f.result;
      when.child(this.pills("sched", PRESETS.map(([n, c]) => [c, n]), f.cron.value().trim(), t, (c, cx) => { f.cron.set_value(c); this.preview(cx); cx.notify(); }))
        .child(input(f.cron))
        .child(div().text_size(12).text_color(res?.problem ? t.ansi1 : t.muted).child(res?.problem ? res.problem : res?.next?.length ? `Next: ${res.next.slice(0, 3).map(until).join(", ")}` : "Checking…"));
    } else if (f.trigger === "at") {
      const iso = parseAt(f.at.value());
      const ahead = iso && Date.parse(iso) > Date.now();
      when.child(input(f.at))
        .child(div().text_size(12).text_color(ahead ? t.muted : t.dim).child(ahead ? `Runs once, ${until(iso)}` : "Local time, as YYYY-MM-DD HH:MM."));
    }
    if (f.trigger === "on") this.hookFields(f, when, t, { label, input });
    else if (f.trigger !== "manual") {
      when.child(label("IF THE COMPUTER WAS OFF OR ASLEEP"))
        .child(this.dropdown("catchup", CATCHUP, f.catchUp, f, t, (v, cx) => { f.catchUp = v; cx.notify(); }))
        .child(div().text_size(11).text_color(t.dim).child("Run by the herdr-tasks service, without a terminal: output and exit code show in the Tasks panel."));
    } else when.child(div().text_size(12).text_color(t.dim).child("Run it from the Tasks panel whenever you like."));
    const prof = f.profile ?? activeProfile();
    const opts = [["folder", "This project"], ...(prof ? [["profile", `All ${profileName(prof)} projects`]] : []), ["global", "Global"]];
    const where = this.formCard("e-where").child(label("SHOW IN"))
      .child(this.pills("show", opts, f.global ? "global" : f.profile ? "profile" : "folder", t, (v, cx) => { f.global = v === "global"; f.profile = v === "profile" ? prof : null; this.brainLookup(cx); cx.notify(); }));
    const project = f.brain[this.brainFolder(f)];
    where.child(div().text_size(11).text_color(t.dim).child(project === undefined ? "Brain: …" : project ? `Brain: ${project}` : "No brain project for this folder"));
    if (f.steps.some((e) => e.kind === "prompt")) {
      where.child(label("RUNS IN")).child(this.pills("ws", WORKSPACES, f.workspace, t, (v, cx) => { f.workspace = v; cx.notify(); }))
        .child(div().text_size(11).text_color(t.dim).child("Where the prompt steps run: a new git worktree, or the folder itself."));
    }
    return col.child(when).child(where);
  },

  // "On an event": where events come from, which ones, and whether the runs may act before anyone approves.
  hookFields(f, card, t, { label, input }) {
    card.child(label("SOURCE")).child(this.pills("source", [["herdr", "Herdr agents"], ["script", "A script"]], f.sourceKind, t, (v, cx) => {
      if (v === f.sourceKind) return;
      f.sourceKind = v;
      f.kinds = v === "herdr" ? ["blocked"] : [];
      cx.notify();
    }));
    if (f.sourceKind === "herdr") {
      card.child(label("WHEN AN AGENT IS"))
        .child(h_flex().flex_wrap().gap(5).children(HOOK_KINDS.map(([v, text]) => {
          const picked = f.kinds.includes(v);
          return h_flex().id(`kind-on-${v}`).h(24).px(8).items_center().rounded(6).text_size(12).cursor_pointer()
            .bg(picked ? t.selected : t.raised).text_color(picked ? t.foreground : t.muted).border_1().border_color(picked ? t.accent : t.border)
            .hover((s) => s.bg(t.hover)).on_click((_e, cx) => { f.kinds = HOOK_KINDS.map(([k]) => k).filter((k) => (k === v ? !picked : f.kinds.includes(k))); cx.notify(); })
            .child(text);
        })));
      if (!f.kinds.length) card.child(div().text_size(11).text_color(t.dim).child("None picked: blocked, done and error all start it."));
    } else {
      card.child(input(f.sourceName)).child(div().text_size(11).text_color(t.dim).child("The --source of `herdr-tasks emit`."));
    }
    card.child(label("ONLY IF IT CONTAINS")).child(input(f.contains));
    if (!f.id) {
      card.child(label("START FROM"))
        .child(this.pills("preset", HOOK_PRESETS, f.preset, t, (v, cx) => this.applyPreset(f, v, cx)))
        .child(div().text_size(11).text_color(t.dim).child("Picking one replaces the steps."));
    }
    card.child(h_flex().gap(8).items_center()
      .child(this.switch_("act-on-events", f.actOnEvents, t, (cx) => { f.actOnEvents = !f.actOnEvents; cx.notify(); }))
      .child(div().flex_1().min_w(0).text_size(12).child("Let it act without asking me")))
      .child(div().text_size(11).text_color(f.actOnEvents ? t.ansi1 : t.dim).child(f.actOnEvents
        ? "Text from an event can steer an agent that edits files and runs commands, with nobody checking first."
        : "Until you approve, an event run can only read files."));
  },

  // Step selected: its kind and fields, how it runs after the step above, and moving or removing it.
  stepSide(f, e, i, col, t, { label, input, area }) {
    const move = (d) => (cx) => {
      const j = i + d;
      if (j < 0 || j >= f.steps.length) return;
      // The two steps change places; each place keeps its "alongside" choice, so the layers keep their shape.
      const a = f.steps[i], b = f.steps[j];
      [a.parallel, b.parallel] = [b.parallel, a.parallel];
      f.steps[i] = b;
      f.steps[j] = a;
      normalizeParallel(f.steps);
      cx.notify();
    };
    const what = this.formCard(`e-step-${e.id}`)
      .child(h_flex().gap(6).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().child(`Step ${i + 1}`))
        .child(this.meta(null, e.id))
        .child(this.iconButton(`up-${e.id}`, "↑", "Move up", move(-1)))
        .child(this.iconButton(`down-${e.id}`, "↓", "Move down", move(1)))
        .child(this.iconButton(`rm-${e.id}`, "mods/dg-tasks/trash.svg", "Remove step", (cx) => {
          // A removed condition frees its branch steps: they become plain steps.
          if (e.kind === "condition") dropBranch(f.steps, e.id);
          keepLayer(f.steps, i);
          f.steps.splice(i, 1); normalizeParallel(f.steps);
          f.selected = f.steps[Math.min(i, f.steps.length - 1)]?.id ?? "trigger";
          cx.notify();
        }, t.ansi1)))
      .child(label("KIND"))
      .child(this.segmented("kind", [["command", "Command"], ["prompt", "Prompt"], ["task", "Saved task"], ["approval", "Approval"], ["alert", "Alert"], ["condition", "If"]], e.kind, (v, cx) => {
        // A condition that becomes another kind frees its branch steps; a condition never sits in a branch.
        const was = e.kind;
        e.kind = v;
        if (was === "condition" && v !== "condition") dropBranch(f.steps, e.id);
        if (v === "condition") e.branch = null;
        normalizeParallel(f.steps);
        cx.notify();
      }));
    if (e.branch) {
      what.child(label("BRANCH"))
        .child(this.pills(`br-${e.id}`, [["yes", "Yes"], ["no", "No"]], e.branch.on, t, (v, cx) => { e.branch.on = v; cx.notify(); }));
    }
    if (e.kind === "command") {
      what.child(label("COMMAND")).child(area(e.command)).child(label("SUBFOLDER")).child(input(e.cwd));
      if (e.command.value().trim()) what.child(label("PREVIEW")).child(div().p(8).rounded(7).bg(t.raised).text_size(12).child(colored(e.command.value(), t)));
    } else if (e.kind === "prompt") this.promptFields(e, what, t, label, input, area);
    else if (e.kind === "task") {
      const ref = e.ref ? this.taskById(e.ref) : null;
      what.child(label("SAVED TASK"))
        .child(this.dropdown(`ref-${e.id}`, [["", "Pick a saved task…"], ...this.pickable(f).map((o) => [o.id, o.name])], e.ref ?? "", f, t, (v, cx) => { e.ref = v || null; cx.notify(); }));
      if (ref) what.child(div().text_size(11).text_color(t.dim).truncate().child(soleStep(ref) ? (soleStep(ref).kind === "prompt" ? soleStep(ref).prompt : soleStep(ref).command) ?? "" : `${(ref.steps ?? []).length} steps`));
      else if (e.ref) what.child(div().text_size(11).text_color(t.ansi1).child("This task no longer exists: the workflow fails until you remove this step or pick another."));
      if (this.stepKind(e) === "prompt") what.child(label("INPUT")).child(area(e.input));
    } else if (e.kind === "alert") {
      what.child(label("LEVEL"))
        .child(this.pills(`lv-${e.id}`, [["info", "Info"], ["warn", "Warning"]], e.level, t, (v, cx) => { e.level = v; cx.notify(); }))
        .child(label("MESSAGE")).child(area(e.message))
        .child(div().text_size(11).text_color(t.dim).child("Shown when the run ends: a toast, the run's Inbox row and this card. It never stops the workflow."));
    } else if (e.kind === "condition") {
      const earlier = this.earlierVars(f, i);
      const fields = e.check.step ? checkFields(earlier, e.check.step) : Object.keys(FIELD_WORDS);
      what.child(label("CHECK STEP"))
        .child(this.dropdown(`ck-${e.id}`, [["", "Pick a step…"], ...earlier.map((v) => [v.id, `${v.id} · ${v.kind}`])], e.check.step ?? "", f, t,
          (v, cx) => { Object.assign(e.check, pickCheckStep(earlier, v, e.check.field)); cx.notify(); }))
        .child(label("FIELD"))
        .child(this.dropdown(`cf-${e.id}`, fields.map((k) => [k, FIELD_WORDS[k] ?? k]), e.check.field, f, t, (v, cx) => { e.check.field = v; cx.notify(); }))
        .child(label("TEST"))
        .child(this.dropdown(`co-${e.id}`, OPS, e.check.op, f, t, (v, cx) => { e.check.op = v; cx.notify(); }));
      if (needsValue(e.check.op)) what.child(label("VALUE")).child(input(e.check.value));
      what.child(div().text_size(11).text_color(t.dim).child("Yes when the test holds: the steps under Yes run and the steps under No are skipped. Add them with + Yes and + No on its card."));
    } else {
      const stored = e.storedExpires === null ? "" : String(e.storedExpires);
      const expires = EXPIRES.some(([v]) => v === stored) ? EXPIRES : [...EXPIRES, [stored, `${stored} hours`]];
      what.child(label("MESSAGE")).child(area(e.message))
        .child(label("EXPIRES AFTER"))
        .child(this.pills(`ex-${e.id}`, expires, e.expiresHours === null ? "" : String(e.expiresHours), t,
          (v, cx) => { e.expiresHours = v === "" ? null : v === stored ? e.storedExpires : Number(v); cx.notify(); }))
        .child(div().text_size(11).text_color(t.dim).child("The workflow stops here and waits until someone presses Approve (the same run goes on) or Reject (the run ends as cancelled). Left unanswered past the time above, the run ends as cancelled."));
    }
    // Earlier results: a template for a prompt, an environment variable for a command (never text in a shell command).
    const target = e.kind === "alert" || e.kind === "approval" ? ["alert", e.message] : e.kind === "prompt" ? ["prompt", e.prompt] : e.kind === "command" ? ["command", e.command] : e.kind === "task" && this.stepKind(e) === "prompt" ? ["prompt", e.input] : null;
    if (target) {
      const vars = this.earlierVars(f, i);
      const chips = vars.flatMap((v) => v.fields.filter((fl) => fl === "response" || (fl === "stdout" && v.kind === "command")).map((fl) => [v.id, fl]));
      if (chips.length) what.child(h_flex().flex_wrap().gap(4).items_center().child(div().text_size(11).text_color(t.dim).child("Pass:"))
        .children(chips.map(([vid, fl]) => h_flex().id(`chip-${e.id}-${vid}-${fl}`).h(22).px(7).items_center().rounded(5).text_size(11).cursor_pointer().bg(t.chrome).border_1().border_color(t.border)
          .hover((st) => st.bg(t.hover)).on_click((_e, cx) => { const cur = target[1].value(); target[1].set_value(cur + (cur && !/\s$/.test(cur) ? " " : "") + insertionFor(target[0], vid, fl)); cx.notify(); })
          .child(`${vid} · ${this.stepName(f.steps.find((x) => x.id === vid))}.${fl}`))));
    }
    if (e.parallel) what.child(div().text_size(11).text_color(t.dim).child("Shares the worktree with the other steps in its layer."));
    const flow = this.formCard(`e-flow-${e.id}`);
    if (i > 0 && !runsAlone(e) && !runsAlone(f.steps[i - 1])) {
      flow.child(label("RUN")).child(this.pills(`sp-${e.id}`, [["after", "After the step above"], ["alongside", "Alongside the step above"]], e.parallel ? "alongside" : "after", t,
        (v, cx) => { e.parallel = v === "alongside"; normalizeParallel(f.steps); cx.notify(); }));
    }
    if (i >= layerEnd(f.steps, 0)) flow.child(label("RUN THIS STEP")).child(this.dropdown(`sw-${e.id}`, WHEN, e.when, f, t, (v, cx) => { e.when = v; cx.notify(); }));
    if (!["approval", "alert", "condition"].includes(e.kind)) flow.child(label("IF THIS STEP FAILS")).child(this.dropdown(`sf-${e.id}`, ON_FAIL, e.onFailure, f, t, (v, cx) => { e.onFailure = v; cx.notify(); }));
    return col.child(what).child(flow);
  },

  // The prompt fields of a step. Here `f` is the step editor: it carries agent, model and effort as the old prompt form did,
  // so pickModel and pickEffort work on it unchanged. Which dropdown is open is kept on the editor (this.form).
  promptFields(f, el, t, label, input, area) {
    const agents = (this.agentList ?? []).map((x) => [x.id, x.name]);
    if (!agents.length) el.child(div().text_size(12).text_color(this.agentsLoading ? t.dim : t.ansi1).child(this.agentsLoading ? "Loading agents…" : "No agent executable found on the PATH."));
    if (f.agent && !agents.some(([k]) => k === f.agent) && agents.length) f.agent = agents[0][0];
    const models = this.models?.[f.agent] ?? [];
    const modelNow = f.model.value().trim();
    const variants = this.variants?.[f.agent];
    // With per-level variants the dropdown holds the base model; the id it maps to also carries the level.
    const baseNow = variants ? Object.keys(variants).find((b) => b === modelNow || Object.values(variants[b]).includes(modelNow)) ?? "" : modelNow;
    const effortNow = variants ? EFFORT_ORDER.find((l) => variants[baseNow]?.[l] === modelNow) ?? "" : f.effort;
    const levels = variants ? EFFORT_ORDER.filter((l) => baseNow && variants[baseNow]?.[l]) : this.efforts?.[f.agent] ?? [];
    el.child(label("AGENT")).child(this.pills("agent", agents, f.agent, t, (v, cx) => { f.agent = v; f.model.set_value(""); f.effort = ""; cx.notify(); }))
      .child(label("MODEL"))
      .child(models.length
        ? this.dropdown("model", [["", "Agent default"], ...models], baseNow, this.form, t, (v, cx) => this.pickModel(f, v, cx))
        : input(f.model))
      .when(levels.length > 1, (x) => x.child(label("THINKING (EFFORT)")).child(this.range("effort", levels, effortNow, t, (v, cx) => this.pickEffort(f, v, cx))))
      .child(label("PERMISSION")).child(this.pills("perm", PERMISSIONS, f.permission, t, (v, cx) => { f.permission = v; cx.notify(); }))
      .child(div().text_size(11).text_color(f.permission === "full" ? t.ansi1 : t.dim).child(PERMISSION_NOTE[f.permission]))
      .child(label("PROMPT")).child(area(f.prompt));
  },
};
