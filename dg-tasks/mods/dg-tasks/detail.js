// Tasks: the detail view and its workflow canvas.

import { div, svg, image, PathBuilder } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { home, run, settings } from "herdr";
import { soleStep } from "./workflows.js";
import { canvasModel, centerPct } from "./graph.js";
import { upsert, remove } from "./store.js";
import { style } from "./look.js";
import { FINISHED, tint, WC, scheduleText, ago, until, duration, profileName, colored } from "./common.js";

// Dashed lines between canvas layers are drawn with window.paint_path (the global `window`) when it is there; else, or if
// building or painting a path throws, each line is a dashed 1px border on an absolutely positioned div (the same guard as
// dg-changes history-view.js). Set FORCE_FALLBACK to true to always use the fallback.
const FORCE_FALLBACK = false;
const edgePaths = new Map();
let paintBroken = false;
const painter = () => (!FORCE_FALLBACK && !paintBroken && typeof window !== "undefined" && typeof window?.paint_path === "function" ? window : null);
// One dashed line from the centre of card i of a (top) to the centre of card j of b (bottom), made once and kept.
function edgePath(i, a, j, b) {
  const key = `${i}/${a}/${j}/${b}`;
  let p = edgePaths.get(key);
  if (!p) {
    p = PathBuilder.stroke(1.2).move_to(`${centerPct(i, a)}%`, 0).line_to(`${centerPct(j, b)}%`, "100%").dash_array([4, 4]).build();
    if (edgePaths.size > 500) edgePaths.clear();
    edgePaths.set(key, p);
  }
  return p;
}

const tilde = (p) => (p && p.startsWith(home()) ? "~" + p.slice(home().length) : p ?? "");

// The row the panel builds adds display fields; the store keeps only the task.
function stripRow(r) {
  const { source, info, folder, ...task } = r;
  return task;
}

export const detailMethods = {
  renderDetail(t, cx) {
    const s = style();
    const ref = this.view.ref;
    const { rows } = this.model();
    const r = rows.find((x) => x.id === ref.id) ?? (() => { const f = Object.entries(this.store.folders).flatMap(([fo, l]) => l.map((x) => ({ ...x, folder: fo, source: "task" }))).find((x) => x.id === ref.id); return f ?? null; })();
    if (!r) return div().p(14).text_color(t.dim).child("This task is gone.");
    const history = this.runs.filter((x) => x.task === r.id && x.status !== "running").slice(0, 30).map((x) => ({
      key: x.run_id, status: x.status, run: x, at: x.at,
      info: [x.event?.title, x.error || x.reason || [x.late_seconds ? "late" : "", x.branch ?? ""].filter(Boolean).join(" · ")].filter(Boolean).join(" · "),
    }));
    const running = this.isRunning(r.id);
    const live = this.runs.find((x) => x.task === r.id && x.status === "running");
    const deleting = this.deleting === r.id;
    const scheduledNow = this.isScheduled(r);
    const manage = r.source === "task";
    const scheduleOn = scheduledNow && !r.paused;
    const cardBg = t.surface ?? t.raised;
    const moreOpen = this.runMenu === r.id;
    const sole = soleStep(r);
    const hasPrompt = (r.steps ?? []).some((x) => x.kind === "prompt");
    const fields = [
      ["Trigger", r.schedule ? `${scheduleText(r)}${r.paused ? " (paused)" : ""}` : "manual only", scheduleOn ? t.ansi2 : r.paused ? t.dim : null],
      ...(r.info?.next && scheduledNow ? [["Next", until(r.info.next)]] : []),
      ["Folder", r.folder === "@*" ? "Global (all projects)" : r.folder.startsWith("@") ? `All ${profileName(r.folder.slice(1))} projects` : tilde(r.folder)],
      ...(hasPrompt ? [["Runs in", r.workspace === "worktree" ? "new worktree" : "folder root"]] : []),
      ["Steps", String((r.steps ?? []).length)],
    ];
    const caption = this.section("STEPS", (r.steps ?? []).length, t);
    const codeBox = () => div().mx(8).my(3).p(10).rounded(s.r(7)).bg(t.background).border_1().border_color(t.border).text_size(12);
    // The canvas shows each step in a few lines; the one command or the one prompt of a single-step workflow is shown whole below it.
    const code = sole?.kind === "command" ? codeBox().font_family(settings().font_family ?? "JetBrains Mono").child(colored(sole.command, t))
      : sole?.kind === "prompt" ? codeBox().text_color(t.muted).child(sole.prompt || "(no prompt)") : null;
    return v_flex().pb(10)
      .child(h_flex().px(14).pt(12).gap(10).items_center().child(this.kindIcon(r, t))
        .child(v_flex().flex_1().min_w(0).gap(4)
          .child(div().truncate().text_size(15).font_semibold().text_color(running ? t.working : t.foreground).child(r.name))
          .child(h_flex().child(this.meta("mods/dg-tasks/clock.svg", this.statusText(r))))))
      .child(h_flex().px(14).pt(10).pb(4).gap(2).items_center()
        .child(h_flex().gap(1)
          .child(this.runPill("d-run", running, (cx) => { this.runMenu = null; this.runRow(r, cx); }, running ? "Running…" : "Run").when(sole?.kind === "command", (el) => el.rounded_l(7).rounded_r(0)))
          .when(sole?.kind === "command", (el) => el.child(h_flex().id("d-run-more").w(24).h(s.control).flex_none().items_center().justify_center().rounded_r(7)
            .bg(tint(t.accent, moreOpen ? "33" : "1a")).cursor_pointer().hover((s) => s.bg(tint(t.accent, "33")))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => { this.runMenu = this.runMenu === r.id ? null : r.id; cx.notify(); })
            .child(svg(WC + "chevron-down.svg").size(12).flex_none().text_color(t.accent)))))
        .child(div().flex_1())
        .when(manage, (el) => el.child(this.iconButton("d-sched", "mods/dg-tasks/clock.svg", r.schedule ? "Reschedule" : "Schedule", (cx) => this.edit(r, cx, { select: "trigger" }), scheduleOn ? t.ansi2 : t.muted)))
        .when(Boolean(r.schedule), (el) => el.child(this.iconButton("d-pause", "mods/dg-tasks/pause.svg", r.paused ? "Resume" : "Pause", (cx) => this.togglePause(r, cx), r.paused ? t.accent : t.muted)))
        .when(manage, (el) => el.child(this.iconButton("d-pin", WC + "pin.svg", r.pinned ? "Unpin" : "Pin", (cx) => this.togglePin(r, cx), r.pinned ? t.accent : t.muted)))
        .when(manage, (el) => el.child(this.iconButton("d-edit", WC + "square-pen.svg", "Edit", (cx) => this.edit(r, cx), t.muted)))
        .child(div().w(1).h(16).mx(4).flex_none().bg(t.border))
        .child(deleting
          ? h_flex().id("d-del").h(s.control).px(8).gap(5).flex_none().items_center().rounded(s.r(7)).text_size(11.5).font_medium()
            .bg(tint(t.ansi1, "1a")).text_color(t.ansi1).cursor_pointer().hover((s) => s.bg(tint(t.ansi1, "33")))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.remove(r, deleting, cx))
            .child(svg("mods/dg-tasks/trash.svg").size(11).flex_none().text_color(t.ansi1)).child("Confirm delete")
          : this.iconButton("d-del", "mods/dg-tasks/trash.svg", "Delete", (cx) => this.remove(r, deleting, cx), t.ansi1)))
      .when(sole?.kind === "command" && moreOpen, (el) => el.child(
        v_flex().mx(14).my(2).p(4).rounded(s.r(8)).bg(t.popover).border_1().border_color(t.border).child(
          h_flex().id("d-run-tab").h(28).px(8).gap(8).items_center().rounded(s.r(5)).text_size(12).cursor_pointer()
            .hover((x) => x.bg(t.hover)).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => { this.runMenu = null; this.runRow(r, cx, true); })
            .child(svg(WC + "terminal.svg").size(13).flex_none().text_color(t.muted))
            .child(div().flex_1().min_w(0).truncate().child("Run in new tab"))
            .child(div().flex_none().text_size(10).text_color(t.dim).child("terminal, not in History")))))
      .child(v_flex().mx(8).my(3).px(10).py(4).rounded(s.r(9)).border_1().border_color(t.border).bg(cardBg)
        .children(fields.map(([k, v, color], i) => h_flex().py(5).gap(8).text_size(12)
          .when(i > 0, (el) => el.border_t(1).border_color(t.border))
          .child(div().w(78).flex_none().text_color(t.dim).child(k))
          .child(div().flex_1().min_w(0).truncate().text_color(color ?? t.foreground).child(v || "—")))))
      .child(caption)
      .child(this.renderCanvas(r, t, cx))
      .when(Boolean(code), (el) => el.child(code))
      .child(this.section("HISTORY", history.length, t))
      .child(v_flex().mx(8).my(3).p(4).gap(1).rounded(s.r(9)).border_1().border_color(t.border).bg(cardBg)
        .when(!history.length && !running, (el) => el.child(div().px(6).py(4).text_size(12).text_color(t.dim).child("No runs yet.")))
        .when(running, (el) => el.child(h_flex().id("d-running").h(26).px(6).gap(8).items_center().rounded(s.r(6)).text_size(11.5)
          .child(div().size(6).flex_none().rounded(s.r(3)).bg(t.working))
          .child(div().text_color(t.working).child("Running…"))
          .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(live?.event?.title ?? ""))
          .child(h_flex().id("d-stop").h(20).px(7).flex_none().items_center().rounded(s.r(6)).bg(tint(t.ansi1, "1a")).text_color(t.ansi1)
            .cursor_pointer().hover((x) => x.bg(tint(t.ansi1, "33"))).tooltip("Stop this run")
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.stop(live, cx)).child("Stop"))))
        .children(history.map((h) => {
          const c = h.status === "done" ? t.ansi2 : h.status === "failed" ? t.ansi1 : h.status === "waiting" ? t.accent : t.dim;
          const failedStep = (r.steps ?? []).length > 1 && h.status === "failed" ? (h.run.steps ?? []).find((x) => x.status === "failed")?.id : null;
          return h_flex().id(`h-${h.key}`).h(26).px(6).gap(8).items_center().rounded(s.r(6)).text_size(11.5).cursor_pointer()
            .when(h.status === "failed", (el) => el.bg(tint(t.ansi1, "14"))).hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => this.open(h.run, cx))
            .child(div().size(6).flex_none().rounded(s.r(3)).bg(c))
            .child(div().w(52).flex_none().text_color(c).child(h.status))
            .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(h.info))
            .child(div().w(40).flex_none().flex().justify_end().text_color(t.dim).child(h.run.seconds != null ? duration(h.run.seconds) : ""))
            .child(div().w(52).flex_none().flex().justify_end().text_color(t.dim).child(ago(h.at)))
            .when(Boolean(failedStep), (el) => el.child(this.runPill(`retry-${h.key}`, false, (cx) => this.retryFrom(r, h.run, failedStep, cx), `Retry from ${failedStep}`)));
        })));
  },

  // The icon tile of a node: a lucide icon by kind, or the agent's logo.
  nodeIcon(n, t) {
    const s = style();
    const tile = (child) => div().size(20).flex_none().flex().items_center().justify_center().rounded(s.r(6)).bg(t.raised).child(child);
    if (n.icon.startsWith("agent:")) return tile(image(`icons/${n.icon.slice(6) === "agy" ? "antigravity" : "claude"}.svg`).size(13).flex_none());
    const [path, color] = n.icon === "trigger" ? ["mods/dg-tasks/zap.svg", t.muted] : n.icon === "approval" ? ["mods/dg-tasks/user-check.svg", t.muted]
      : n.icon === "workflow" ? ["mods/dg-tasks/workflow.svg", t.muted] : n.icon === "missing" ? [WC + "file-text.svg", t.ansi1]
      : n.icon === "alert-info" ? ["mods/dg-tasks/info.svg", t.accent] : n.icon === "alert-warn" ? ["mods/dg-tasks/triangle-alert.svg", t.ansi3]
      : n.icon === "condition" ? ["mods/dg-tasks/split.svg", t.muted] : [WC + "terminal.svg", t.muted];
    return tile(svg(path).size(13).flex_none().text_color(color));
  },

  // The dashed lines from one row of `a` cards to the next row of `b` cards (`pairs` of card indices, from canvasModel's
  // edges): a band between the two rows.
  canvasBand(pairs, a, b, t) {
    const band = div().relative().w_full().h(26);
    const w = painter();
    if (w) {
      try {
        for (const [i, j] of pairs) band.child(w.paint_path(edgePath(i, a, j, b), t.dim).absolute().top(0).left(0).size_full());
        return band;
      } catch { paintBroken = true; }
    }
    const fallback = div().relative().w_full().h(26);
    for (let j = 0; j < b; j++) fallback.child(div().absolute().top(0).h_full().left(`${centerPct(j, b)}%`).w(0).border_l(1).border_dashed().border_color(t.dim));
    return fallback;
  },

  // A workflow drawn as cards: the trigger, then one row per layer of steps; a condition's branch steps run in two lanes under
  // its If card (Yes left, No right; a shorter lane is a dashed pass-through). Each card shows its last status and, for a
  // skipped or failed step, why. The approval card holds the Approve pill. In Detail the cards do not react to clicks. In the
  // editor (`opts.editor` = {f, problems}) a click selects a card, a card with problems is red, and "+" buttons add steps: one
  // on each band between rows and after the last row (a new layer; none inside the lanes), one at the end of a row (a step
  // alongside), and + Yes / + No on an If card (a step at the end of that lane). canvasModel gives the lines and the places.
  renderCanvas(r, t, cx, opts = {}) {
    const s = style();
    const ed = opts.editor ?? null;
    const lastRun = this.runs.find((x) => x.task === r.id && FINISHED.has(x.status)) ?? null;
    const model = canvasModel({ task: r, lastRun, running: this.isRunning(r.id), taskById: (id) => this.taskById(id), scheduleText: opts.scheduleText ?? scheduleText });
    const dot = (status) => {
      const filled = { done: t.ansi2, failed: t.ansi1, waiting: t.accent, running: t.working, skipped: t.dim }[status];
      return filled ? div().size(10).flex_none().rounded(s.r(5)).bg(filled) : div().size(10).flex_none().rounded(s.r(5)).border_1().border_color(t.dim);
    };
    const laneLabel = (n) => div().text_size(10).font_semibold().text_color(n.lane === "no" ? t.ansi1 : t.ansi2).child(n.label);
    const card = (n) => {
      // An empty slot of the shorter lane: the lane's line goes on through it.
      if (n.type === "pass") {
        return div().flex_1().min_w(0).self_stretch().relative()
          .child(div().absolute().top(0).h_full().left("50%").w(0).border_l(1).border_dashed().border_color(t.dim))
          .when(Boolean(n.label), (el) => el.child(div().text_size(11).text_color(t.dim).child(n.label)));
      }
      const bad = n.missing || Boolean(ed?.problems[n.key]?.length);
      const el = v_flex().id(`node-${n.key}`).p(10).gap(6).rounded(s.r(12)).border_1().border_color(bad ? t.ansi1 : ed?.f.selected === n.key ? t.accent : t.border).bg(t.surface ?? t.raised)
        .when(Boolean(n.label), (x) => x.child(laneLabel(n)))
        .child(h_flex().gap(6).items_center().child(this.nodeIcon(n, t))
          .child(div().flex_1().min_w(0).truncate().text_size(12.5).font_semibold().child(n.title))
          .when(Boolean(ed && n.stepId), (row) => row.child(this.meta(null, n.stepId)))
          .child(dot(n.status)))
        .child(div().text_size(12).text_color(n.text ? t.muted : t.dim).max_h(34).overflow_hidden().child(n.text || (ed ? "Empty: fill it in on the right" : "")));
      if (n.reason) el.child(div().truncate().text_size(11).text_color(t.dim).child(n.reason));
      if (n.type === "approval") {
        const waiting = n.status === "waiting" && lastRun;
        const pill = (id) => h_flex().id(id).h(s.control).px(8).items_center().justify_center().rounded(s.r(7)).text_size(12).font_medium();
        el.child(h_flex().gap(6).child(waiting
          ? pill(`approve-${n.stepId}`).bg(t.foreground).text_color(t.background).cursor_pointer().hover((s) => s.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.approve(r, lastRun, n.stepId, cx)).child("Approve")
          : pill(`approve-${n.stepId}`).bg(t.raised).text_color(t.dim).tooltip("Waits here when the workflow reaches this step").child("Approve"))
          .when(Boolean(waiting), (row) => row.child(pill(`reject-${n.stepId}`).bg(t.raised).text_color(t.foreground).cursor_pointer().hover((s) => s.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.reject(r, lastRun, n.stepId, cx)).child("Reject"))));
      }
      // In the editor an If card holds + Yes and + No: each opens the add menu for the end of its lane.
      if (n.type === "condition" && ed) {
        const lane = (on, text) => {
          const key = `add-branch-${n.stepId}-${on}`;
          const open = ed.f.menu?.key === key;
          return h_flex().id(key).h(22).px(8).items_center().justify_center().rounded(s.r(7)).text_size(11).font_medium().cursor_pointer()
            .bg(open ? t.accent : t.raised).text_color(open ? t.background : t.foreground).hover((x) => x.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => { ed.f.menu = open ? null : { key, index: n.branchEnd, parallel: false, branch: { of: n.stepId, on } }; cx.notify(); })
            .child(text);
        };
        el.child(h_flex().gap(6).child(lane("yes", "+ Yes")).child(lane("no", "+ No")));
      }
      if (ed) el.cursor_pointer().hover((s) => s.border_color(bad ? t.ansi1 : t.accent)).on_click((_e, cx) => { ed.f.selected = n.key; ed.f.openId = null; cx.notify(); });
      return el;
    };
    // A 20 px "+" circle; it opens the add menu for its place (`index` in the steps, alongside the layer above or not).
    const plus = (id, index, parallel) => div().id(id).size(20).flex_none().flex().items_center().justify_center().rounded(s.r(10))
      .bg(ed.f.menu?.key === id ? t.accent : t.raised).text_color(ed.f.menu?.key === id ? t.background : t.muted).border_1().border_color(t.border)
      .text_size(13).cursor_pointer().hover((s) => s.border_color(t.accent)).tooltip(parallel ? "Add a step alongside" : "Add a step here")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { ed.f.menu = ed.f.menu?.key === id ? null : { key: id, index, parallel }; cx.notify(); })
      .child("+");
    const steps = r.steps ?? [];
    const frame = v_flex().mx(8).my(3).px(10).py(14).rounded(s.r(12)).border_1().border_color(t.border).bg(t.canvas ?? t.background).when(Boolean(opts.width), (el) => el.w(opts.width));
    model.layers.forEach((layer, k) => {
      if (k > 0) {
        const band = this.canvasBand(model.edges[k - 1], model.layers[k - 1].length, layer.length, t);
        // The "+" on the band adds a layer where row k - 1 ends (row 0 is the trigger); there is none inside a condition's lanes.
        const at = model.rows[k - 1].end;
        if (ed && at !== null) band.child(div().absolute().top(3).left("50%").ml(-10).child(plus(`add-${k - 1}`, at, false)));
        frame.child(band);
        if (ed?.f.menu?.key === `add-${k - 1}`) frame.child(this.addMenu(ed.f, t));
      }
      const row = h_flex().w_full().gap(8).justify_center()
        .children(layer.map((n) => (layer.length === 1 ? card(n).w("72%") : card(n).flex_1().min_w(0))));
      const side = `add-side-${k}`;
      if (ed && model.rows[k].side && layer.length < 3) row.child(div().flex_none().self_center().child(plus(side, model.rows[k].end, true)));
      frame.child(row);
      if (ed?.f.menu?.key === side) frame.child(this.addMenu(ed.f, t));
      if (ed && layer.some((n) => n.type === "condition" && ed.f.menu?.key?.startsWith(`add-branch-${n.stepId}-`))) frame.child(this.addMenu(ed.f, t));
    });
    if (ed) {
      const k = model.layers.length;
      frame.child(h_flex().w_full().h(30).items_end().justify_center().child(plus(`add-${k - 1}`, steps.length, false)));
      if (ed.f.menu?.key === `add-${k - 1}`) frame.child(this.addMenu(ed.f, t));
    }
    return frame;
  },

  togglePin(r, cx) {
    this.persist(cx, (s) => upsert(s, r.folder, { ...stripRow(r), pinned: !r.pinned }));
  },

  togglePause(r, cx) {
    this.persist(cx, (st) => upsert(st, r.folder, { ...stripRow(r), paused: !r.paused }));
  },

  remove(r, confirmed, cx) {
    if (!confirmed) { this.deleting = r.id; cx.notify(); return; }
    this.deleting = null;
    this.view = { kind: "list" };
    this.persist(cx, (st) => remove(st, r.folder, r.id));
  },
};
