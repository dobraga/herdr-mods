// Tasks: every task is a workflow (a trigger and steps: shell commands, agent prompts, saved tasks, approvals), drawn as a
// canvas; run it now or schedule it, per folder.
//
// - Scripts are detected in the folder (package.json, Makefile, justfile, pyproject.toml); read-only.
// - Workflows are scheduled and run by one daemon, tools/tasks (CLI `herdr-tasks`): catch-up after sleep, overlap guard,
//   history, pause. Prompt steps run headless (claude, agy) with a permission level, optionally in a new git worktree.
// Definitions are kept in ~/.config/herdr-app/data/tasks/tasks.json (store.js); the legacy kinds are converted on read.
// The panel runs only what you click or schedule; it runs nothing on open.

import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { home, theme, spaces, panes, run, notify, shared, setShared, appHome, props } from "herdr";
import { panel } from "./look.js";
import { header as panelHeader } from "./look.js";
import { soleStep } from "./workflows.js";
import { parseStore, tasksFor } from "./store.js";
import { FINISHED, tint, WC, scheduleText, until, activeProfile } from "./common.js";
import { pollingMethods } from "./polling.js";
import { listMethods } from "./list.js";
import { detailMethods } from "./detail.js";
import { editorMethods } from "./editor.js";

const KIND_ICON = { script: WC + "file-text.svg", command: WC + "terminal.svg", workflow: "mods/dg-tasks/workflow.svg" };

// Same behaviour as the Files tab: reuse a tab already showing the file, else the preview slot, else a new tab.
function openFileTab({ spaceId, path, root, name, on = null }) {
  if (!spaceId || !root || !path) return;
  const slots = { ...(shared("file-view.slots") ?? {}) };
  const spaceTabIds = new Set((spaces().find((s) => s.id === spaceId)?.tabs ?? []).map((t) => t.id));
  const liveFileTabs = new Set(panes().filter((p) => p.mod === "dg-file-view").map((p) => p.tab));
  const now = Date.now();
  const live = (s) => s.spaceId === spaceId && s.tabId && spaceTabIds.has(s.tabId) && liveFileTabs.has(s.tabId);
  const existing = Object.values(slots).find((s) => live(s) && s.root === root && s.path === path && s.kind === "file" && (s.on ?? null) === on);
  if (existing) return void run("tab.select", { id: existing.tabId });
  const previewSlot = Object.values(slots).find((s) => live(s) && s.preview);
  if (previewSlot) {
    Object.assign(previewSlot, { kind: "file", path, root, on, name, preview: true, updatedAt: now });
    setShared("file-view.slots", slots);
    run("tab.rename", { id: previewSlot.tabId, name });
    return void run("tab.select", { id: previewSlot.tabId });
  }
  const slotId = `fv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = { spaceId, tabId: null, kind: "file", path, root, on, name, preview: true, updatedAt: now };
  slots[slotId] = entry;
  setShared("file-view.slots", slots);
  run("tab.new", { name, space: spaceId, mod: "dg-file-view", props: { slotId, ...entry, beforeTabs: [...spaceTabIds] } });
}

export default class Tasks extends View {
  init(_props, cx) {
    // The editor is this same mod opened as the only pane of its own tab (`edit` passes {editor: {id, folder, on, preset}}).
    // It keeps the folder and machine it was opened for, instead of following the active space.
    const ed = props() ? props().editor : null;
    this.editor = ed && typeof ed === "object" ? ed : null;
    this.list = null; // `herdr-tasks ls`: { scheduler, paused_all, tasks: [{id, next, last, ...}] }
    this.runs = []; // `herdr-tasks history`: newest first
    this.store = parseStore("");
    this.scripts = [];
    this.view = { kind: "list" }; // list | detail {ref:{id}}; the editor is its own tab (renderEditor)
    this.chip = "all";
    this.showRead = false;
    this.feed = "inbox";
    this.page = 0;
    this.error = null;
    this.note = null;
    this.known = null;
    this.knownCmd = null;
    this.deleting = null;
    this.runMenu = null;
    this.folder = null;
    this.spaceId = undefined;
    this.gitRoot = null;
    this.busy = false;
    this.again = false;
    this.cache = new Map(); // folder -> { gitRoot, scripts }
    this.handle = cx.focus_handle();
    this.stateDir = `${home()}/.local/state/herdr/tasks`;
    this.poke = shared("tasks.poke") ?? null; // last poke from the Inbox seen (see startPolling)
    this.cmdFile = `${appHome()}/data/tasks/tasks.json`;
    if (this.editor) { this.folder = this.editor.folder ?? null; this.on = this.editor.on ?? null; }
    this.startPolling(cx);
  }

  isRunning(id) { return this.runs.some((r) => r.task === id && r.status === "running"); }
  info(id) { return this.list?.tasks?.find((x) => x.id === id) ?? null; }

  findCommand(id) {
    for (const list of Object.values(this.store.folders)) { const t = list.find((x) => x.id === id); if (t) return t; }
    return null;
  }

  // ---- model ----

  // Everything shown for the active folder: saved tasks (with the daemon's next/last run) + detected scripts.
  model() {
    const own = tasksFor(this.store, this.folder).map((t) => ({ ...t, folder: this.folder }));
    // Tasks saved for a space profile (key "@work") show in every folder of that profile.
    const prof = activeProfile();
    if (prof) for (const t of tasksFor(this.store, `@${prof}`)) own.push({ ...t, folder: `@${prof}` });
    for (const t of tasksFor(this.store, "@*")) own.push({ ...t, folder: "@*" }); // global: every folder, every space
    const rows = own.map((t) => ({ ...t, source: "task", info: this.info(t.id) }));
    const scripts = this.scripts.map((s) => ({ ...s, id: `script:${s.source}:${s.name}`, kind: "script" }));
    return { rows, scripts, names: new Set(rows.map((r) => r.name)) };
  }

  isScheduled(r) { return Boolean(r.schedule?.cron || r.schedule?.at || r.schedule?.on) && !r.paused; }

  // The run of a task that stopped at an approval step (its newest run, and none running), else null.
  waitingRun(id) {
    const last = this.runs.find((x) => x.task === id);
    return last?.status === "waiting" ? last : null;
  }

  // ---- actions ----

  // Run a command/script in a new tab named after it, opened in its folder and placed after the current tab.
  runInTab(name, command, folder, cx) {
    const argv = ["sh", "-c", command];
    const space = spaces().find((s) => s.active);
    if (!space) return;
    const before = space.tabs.findIndex((t) => t.active);
    run("tab.new", { name: name.slice(0, 32), folder, argv, space: space.id });
    cx.timer.after(250, (cx) => {
      const sp = spaces().find((s) => s.id === space.id);
      const fresh = sp?.tabs?.[sp.tabs.length - 1];
      if (fresh && before >= 0 && fresh.index !== before + 1) run("tab.move", { id: fresh.id, index: before + 1 });
    });
  }

  // The project a run belongs to: the git root of the folder, else the folder.
  project() { return this.gitRoot || this.folder; }

  // Prompt runs go to the daemon (`herdr-tasks run`): headless, with the task's permission level and workspace.
  // The answer is saved as a Markdown file per run, which History and the Inbox open in the file viewer.
  runNow(task, cx) {
    if (this.isRunning(task.id)) return;
    this.note = null;
    this.act(cx, ["run", task.id], () => notify({ title: "Started", body: task.name, level: "info" }));
  }

  // Resume a failed workflow at the step that failed, keeping the earlier steps' results (and the same worktree).
  retryFrom(r, run, stepId, cx) {
    if (this.isRunning(r.id)) return;
    this.note = null;
    this.act(cx, ["run", r.id, "--from", stepId, "--retry-of", run.run_id], () => notify({ title: "Retrying", body: `${r.name} from ${stepId}`, level: "info" }));
  }

  // Let a run that waits at an approval step go on: the same run continues (`--approve` is `--from` for an approval step).
  approve(r, run, stepId, cx) {
    if (this.isRunning(r.id)) return;
    this.note = null;
    this.act(cx, ["run", r.id, "--from", stepId, "--retry-of", run.run_id, "--approve"], () => notify({ title: "Approved", body: r.name, level: "info" }));
  }

  // End a run that waits at an approval step (`herdr-tasks reject`): it becomes "cancelled" and the steps after it do not run.
  reject(r, run, stepId, cx) {
    if (this.isRunning(r.id)) return;
    this.note = null;
    this.act(cx, ["reject", run.run_id, "--step", stepId], () => notify({ title: "Rejected", body: r.name, level: "info" }));
  }

  // Ask a running run to stop (`herdr-tasks stop`): its processes are killed and it ends as "cancelled".
  stop(run, cx) {
    this.note = null;
    this.act(cx, ["stop", run.run_id], () => notify({ title: "Stopping", body: run.name ?? run.task, level: "info" }));
  }

  openRunFile(run, cx) {
    if (!run?.output_file) { this.note = "This run saved no output."; return void cx.notify(); }
    const i = run.output_file.lastIndexOf("/");
    openFileTab({ on: this.on, spaceId: spaces().find((s) => s.active)?.id, root: run.output_file.slice(0, i), path: run.output_file.slice(i + 1), name: run.output_file.slice(i + 1) });
  }

  // The default run goes through the scheduler (Running… and History), like a scheduled occurrence. `inTab` runs a
  // single-command workflow in a terminal tab instead, outside the history.
  runRow(r, cx, inTab = false) {
    const step = soleStep(r);
    if (!inTab || step?.kind !== "command") return this.runNow(r, cx);
    const base = r.folder.startsWith("@") ? (this.folder || home()) : r.folder;
    this.runInTab(r.name, step.command, step.cwd ? `${base}/${step.cwd}` : base, cx);
  }

  open(r, cx) {
    if (!r.seen && FINISHED.has(r.status)) this.act(cx, ["seen", r.run_id]);
    if (r.output_file) this.openRunFile(r, cx);
    else { this.view = { kind: "detail", ref: { id: r.task } }; cx.notify(); }
  }

  // ---- editor (its own tab) ----

  // ---- render ----

  render(cx) {
    const t = theme();
    if (this.editor) return this.renderEditor(t, cx);
    if (this.syncContext()) this.refresh(cx);
    const body = this.view.kind === "detail" ? this.renderDetail(t, cx) : this.renderList(t, cx);
    return panel(t, { id: "tasks" }).text_color(t.foreground).text_size(13).track_focus(this.handle)
      .child(this.header(t, cx))
      .when(Boolean(this.list && !this.list.scheduler), (el) => el.child(this.banner(t, cx)))
      .when(Boolean(this.error || this.note || this.storeProblem), (el) => el.child(div().px(14).py(6).text_size(12).text_color(t.ansi1).child(this.error || this.note || this.storeProblem)))
      .child(div().id("tasks-body").flex_1().min_h(0).overflow_y_scrollbar().child(body));
  }

  button(id, label, t, onClick, opts = {}) {
    return h_flex().id(id).h(opts.h ?? 26).px(opts.px ?? 9).flex_none().items_center().justify_center().rounded(7).text_size(12)
      .bg(opts.solid ? t.solid : t.raised).text_color(opts.solid ? t.solid_foreground : opts.danger ? t.ansi1 : t.foreground)
      .border_1().border_color(opts.solid ? t.solid : t.border).cursor_pointer().hover((s) => s.opacity(0.85))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => onClick(cx)).child(label);
  }

  pills(id, options, value, t, pick) {
    return h_flex().flex_wrap().gap(5).children(options.map(([v, label]) =>
      h_flex().id(`${id}-${v}`).h(24).px(8).items_center().rounded(6).text_size(12).cursor_pointer()
        .bg(v === value ? t.selected : t.raised).text_color(v === value ? t.foreground : t.muted)
        .border_1().border_color(v === value ? t.accent : t.border).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => pick(v, cx)).child(label)));
  }

  // Quiet 24 px icon button: no border, hover background. `tip` is the hover label.
  iconButton(id, iconPath, tip, onClick, color) {
    const t = theme();
    return div().id(id).tooltip(tip).size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => onClick(cx))
      .child(iconPath.endsWith(".svg") ? svg(iconPath).size(13).flex_none().text_color(color ?? t.muted) : div().flex_none().text_size(14).text_color(color ?? t.muted).child(iconPath));
  }

  // Tinted accent "Run" pill with a play icon (a spinner glyph while the task runs).
  runPill(id, running, onClick, label = "Run") {
    const t = theme();
    return h_flex().id(id).h(24).px(8).gap(5).flex_none().items_center().justify_center().rounded(7).text_size(12).font_medium()
      .bg(tint(t.accent, "1a")).text_color(t.accent).cursor_pointer().hover((s) => s.bg(tint(t.accent, "33")))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => onClick(cx))
      .child(running ? div().child("◌") : svg("mods/dg-tasks/play.svg").size(11).flex_none().text_color(t.accent))
      .child(label);
  }

  // Segmented control: one framed row, the selected option raised.
  segmented(id, options, value, pick) {
    const t = theme();
    return h_flex().min_w(0).flex_wrap().p(3).gap(2).rounded(8).bg(t.background).border_1().border_color(t.border)
      .children(options.map(([v, label]) => h_flex().id(`${id}-${v}`).h(24).px(9).items_center().rounded(6).text_size(11.5).font_medium().cursor_pointer()
        .border_1().border_color(v === value ? t.input : t.background)
        .text_color(v === value ? t.foreground : t.muted).when(v === value, (el) => el.bg(t.raised))
        .hover((s) => s.bg(v === value ? t.raised : t.hover)).on_click((_e, cx) => pick(v, cx)).child(label)));
  }

  // Small meta chip: optional 10 px icon and a short text.
  meta(iconPath, text) {
    const t = theme();
    return h_flex().h(18).px(6).gap(4).flex_none().max_w(200).items_center().rounded(5).bg(t.background).border_1().border_color(t.border).text_size(10.5).text_color(t.muted)
      .when(Boolean(iconPath), (el) => el.child(svg(iconPath).size(10).flex_none().text_color(t.dim)))
      .child(div().truncate().child(text));
  }

  header(t, cx) {
    const back = this.view.kind !== "list";
    const where = `${this.on ?? "This computer"}${this.folder ? ` · ${this.folder.split("/").filter(Boolean).pop() ?? this.folder}` : ""}`;
    return panelHeader(t, { icon: "mods/dg-tasks/tasks.svg", title: "Tasks", subtitle: where,
      right: [back ? this.iconButton("back", WC + "chevron-left.svg", "Back", (cx) => { this.view = { kind: "list" }; cx.notify(); }, t.muted) : this.button("new", "+", t, (cx) => this.edit(null, cx), { px: 8 })],
    });
  }

  banner(t, cx) {
    return h_flex().px(14).py(8).gap(8).items_center().bg(t.blocked + "22").border_b(1).border_color(t.border)
      .child(div().flex_1().text_size(12).child("Scheduler stopped: scheduled tasks will not run on time."))
      .child(this.button("start", "Start", t, (cx) => this.act(cx, ["service", "install"]), { solid: true }));
  }

  // Status is the colour of the row's icon: yellow while running, accent while it waits for approval, red after a failure,
  // green when scheduled.
  statusColor(r, t) {
    const last = r.info?.last;
    const failed = last?.status === "failed" || last?.status === "missed";
    return this.isRunning(r.id) ? t.working : this.waitingRun(r.id) ? t.accent : r.paused ? t.dim : failed ? t.ansi1 : this.isScheduled(r) ? t.ansi2 : t.muted;
  }

  // Schedule button icon: a thin clock, green when the task is scheduled.
  clock(t, on) {
    return svg("mods/dg-tasks/clock.svg").size(13).flex_none().text_color(on ? t.ansi2 : t.foreground);
  }

  // The icon in front of a task: the agent's logo for a workflow of one prompt step, a terminal for one command step,
  // the workflow icon for the rest.
  kindIcon(r, t, colorOverride, size = 14, small = false) {
    const color = colorOverride ?? this.statusColor(r, t);
    const sole = soleStep(r) ?? r;
    if (sole.kind === "prompt") {
      const logo = image(`icons/${sole.agent === "agy" ? "antigravity" : "claude"}.svg`).size(small ? size : 16).flex_none();
      return small ? logo : div().size(28).flex_none().flex().items_center().justify_center().rounded(8).bg(tint(color, "1f")).child(logo);
    }
    const icon = KIND_ICON[soleStep(r)?.kind === "command" ? "command" : r.kind] ?? KIND_ICON.workflow;
    if (small) return svg(icon).size(size).flex_none().text_color(color);
    return div().size(28).flex_none().flex().items_center().justify_center().rounded(8).bg(tint(color, "1f"))
      .child(svg(icon).size(14).flex_none().text_color(color));
  }

  section(label, n, t) {
    return h_flex().px(14).pt(12).pb(4).gap(6).items_center().text_size(11).font_semibold().text_color(t.dim)
      .child(label).when(n > 0, (el) => el.child(div().px(5).rounded(4).bg(t.raised).child(String(n))));
  }

  // The "running / waiting / paused / schedule · next / manual" text of a task row and of the detail title.
  statusText(r) {
    const nextIso = r.info?.next;
    return this.isRunning(r.id) ? "running" : this.waitingRun(r.id) ? "waiting for approval" : r.paused ? "paused"
      : this.isScheduled(r) ? `${scheduleText(r)}${nextIso ? ` · ${until(nextIso)}` : ""}` : "manual";
  }

  // ---- canvas ----

}

Object.assign(Tasks.prototype, pollingMethods, listMethods, detailMethods, editorMethods);

