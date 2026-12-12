// Tasks: the list view: script, task, Inbox and Next rows.

import { div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { soleStep } from "./workflows.js";
import { scheduled, isPinnedScript, togglePinScript } from "./store.js";
import { FINISHED, tint, WC, scheduleText, ago, until, duration } from "./common.js";

const PAGE = 6; // rows per page in the Inbox / Next feed

const CHIPS = [["all", "All"], ["script", "Scripts"], ["workflow", "Workflows"], ["scheduled", "Scheduled"]];

export const listMethods = {
  renderList(t, cx) {
    const { rows, scripts } = this.model();
    const showRow = (r) => this.chip === "all" || (this.chip === "scheduled" ? this.isScheduled(r) : r.kind === this.chip);
    const shown = rows.filter(showRow);
    const shownScripts = this.chip === "all" || this.chip === "script" ? scripts : [];
    const finished = this.runs.filter((r) => rows.some((x) => x.id === r.task)).filter((r) => FINISHED.has(r.status));
    const unread = finished.filter((r) => !r.seen);
    const upcoming = rows.filter((r) => this.isScheduled(r) && r.info?.next).sort((a, b) => Date.parse(a.info.next) - Date.parse(b.info.next));
    const feed = this.feed === "next" ? "next" : "inbox";
    const items = feed === "next" ? upcoming : this.showRead ? finished : unread;
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    this.page = Math.min(this.page ?? 0, pages - 1);
    const pageItems = items.slice(this.page * PAGE, this.page * PAGE + PAGE);
    const col = v_flex().pb(10);
    col.child(h_flex().px(14).pt(10).child(this.segmented("chip", CHIPS, this.chip, (id, cx) => { this.chip = id; cx.notify(); })));
    if (finished.length || upcoming.length) {
      const link = (id, label, fn) => div().id(id).text_size(11).font_normal().cursor_pointer().text_color(t.dim).hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => fn(cx)).child(label);
      const tab = (id, label, n) => h_flex().id(`feed-${id}`).h(22).px(8).gap(5).items_center().rounded(5).text_size(11.5).cursor_pointer()
        .bg(feed === id ? t.selected : t.chrome).text_color(feed === id ? t.foreground : t.muted).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.feed = id; this.page = 0; cx.notify(); })
        .child(label).when(n > 0, (el) => el.child(div().px(4).rounded(3).bg(t.raised).text_size(10.5).child(String(n))));
      col.child(h_flex().px(14).pt(12).pb(4).gap(6).items_center()
        .child(tab("inbox", "Inbox", unread.length)).child(tab("next", "Next", upcoming.length))
        .child(div().flex_1())
        .when(feed === "inbox", (el) => el.child(link("show-read", this.showRead ? "Hide read" : "Show read", (cx) => { this.showRead = !this.showRead; this.page = 0; cx.notify(); })))
        .when(feed === "inbox" && unread.length > 0, (el) => el.child(link("seen-all", "Mark all read", (cx) => this.act(cx, ["seen", "--all"])))));
      if (!items.length) col.child(div().px(14).py(4).text_size(12).text_color(t.dim).child(feed === "next" ? "Nothing scheduled." : "Nothing new. Show read lists earlier runs."));
      for (const r of pageItems) col.child(feed === "next" ? this.nextRow(r, t) : this.inboxRow(r, t));
      if (pages > 1) col.child(h_flex().px(14).py(2).gap(10).items_center().justify_end().text_size(11).text_color(t.dim)
        .child(link("pg-prev", "‹", (cx) => { this.page = Math.max(0, this.page - 1); cx.notify(); }))
        .child(div().child(`${this.page + 1} / ${pages}`))
        .child(link("pg-next", "›", (cx) => { this.page = Math.min(pages - 1, this.page + 1); cx.notify(); })));
    }
    const pinned = shown.filter((r) => r.pinned);
    const pinnedScripts = this.folder ? shownScripts.filter((s) => isPinnedScript(this.store, this.folder, s)) : [];
    if (pinned.length || pinnedScripts.length) {
      col.child(this.section("PINNED", pinned.length + pinnedScripts.length, t));
      for (const r of pinned) col.child(this.taskRow(r, t));
      for (const s of pinnedScripts) col.child(this.scriptRow(s, t));
    }
    const others = shown.filter((r) => !r.pinned);
    col.child(this.section("TASKS", others.length, t));
    if (!others.length && !pinned.length) col.child(v_flex().mx(8).my(6).py(14).gap(8).items_center()
      .child(div().size(36).flex().items_center().justify_center().rounded(10).bg(tint(t.accent, "1f")).child(svg("mods/dg-tasks/tasks.svg").size(18).flex_none().text_color(t.accent)))
      .child(div().text_size(12).text_color(t.dim).child("No tasks for this folder yet."))
      .child(this.button("empty-new", "New task", t, (cx) => this.edit(null, cx), { solid: true })));
    else if (!others.length) col.child(div().px(14).py(4).text_size(12).text_color(t.dim).child("No tasks for this folder yet."));
    for (const r of others) col.child(this.taskRow(r, t));
    if (this.chip !== "workflow" && this.chip !== "scheduled") {
      const restScripts = shownScripts.filter((s) => !pinnedScripts.includes(s));
      col.child(this.section("SCRIPTS", restScripts.length, t));
      if (!restScripts.length) col.child(div().px(14).py(4).text_size(12).text_color(t.dim).child("No package.json, Makefile, justfile or pyproject scripts found here."));
      for (const s of restScripts) col.child(this.scriptRow(s, t));
    }
    for (const d of this.list?.invalid ?? []) col.child(v_flex().mx(8).my(2).px(8).py(6).rounded(7).bg(t.ansi1 + "18")
      .child(div().text_size(12).font_semibold().child(d.name || `line ${d.line}`))
      .child(div().text_size(11).text_color(t.muted).child(d.message)));
    return col;
  },

  scriptRow(s, t) {
    const key = `${s.source}-${s.name}`;
    const pinned = isPinnedScript(this.store, this.folder, s);
    return h_flex().id(`script-${key}`).mx(8).my(3).px(10).py(8).gap(10).items_center().rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised)
      .cursor_pointer().hover((s2) => s2.border_color(t.input))
      .on_click((_e, cx) => { this.edit(null, cx, { name: s.name, steps: [this.scriptStep(s)] }); })
      .child(this.kindIcon({ kind: "script" }, t, t.muted))
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(div().truncate().font_semibold().child(s.name))
        .child(h_flex().gap(5).items_center().min_w(0).overflow_hidden()
          .child(this.meta(null, s.source))
          .child(div().flex_1().min_w(0).text_size(10.5).text_color(t.dim).truncate().child(s.preview || s.command))))
      .child(this.runPill(`srun-${key}`, false, (cx) => this.runInTab(s.name, s.command, s.dir, cx)))
      .child(v_flex().gap(2).flex_none()
        .child(this.iconButton(`spin-${key}`, WC + "pin.svg", "Pin", (cx) => this.persist(cx, (st) => togglePinScript(st, this.folder, s)), pinned ? t.accent : t.muted))
        .child(this.iconButton(`ssched-${key}`, "mods/dg-tasks/clock.svg", "Schedule", (cx) => this.edit(null, cx, { name: s.name, steps: [this.scriptStep(s)], select: "trigger" }), t.muted)));
  },

  taskRow(r, t) {
    const running = this.isRunning(r.id);
    const sub = this.statusText(r);
    const sole = soleStep(r);
    const detail = sole?.kind === "prompt" ? `${sole.agent ?? "claude"}${sole.model ? " · " + sole.model : ""} · ${(sole.prompt ?? "").replace(/\s+/g, " ")}` : sole ? (sole.command ?? "").replace(/\s+/g, " ")
      : (r.steps ?? []).map((x) => { const t0 = x.kind === "task" ? this.taskById(x.ref) : null; return x.kind === "task" ? (t0 ? t0.name : "⚠ deleted") : x.kind === "approval" ? "Approval" : x.kind === "alert" ? (x.level === "warn" ? "Warning" : "Info") : x.kind === "condition" ? "If" : x.kind === "prompt" ? "✦" : "$"; }).join(" → ") + ` · ${(r.steps ?? []).length} steps`;
    const scheduled = this.isScheduled(r) && !r.paused;
    return h_flex().id(`task-${r.id}`).mx(8).my(3).px(10).py(8).gap(10).items_center().rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised)
      .cursor_pointer().hover((s) => s.border_color(t.input))
      .on_click((_e, cx) => { this.view = { kind: "detail", ref: { id: r.id } }; cx.notify(); })
      .child(this.kindIcon(r, t))
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(div().truncate().font_semibold().text_color(running ? t.working : t.foreground).child(r.name))
        .child(h_flex().gap(5).items_center().min_w(0).overflow_hidden()
          .child(this.meta("mods/dg-tasks/clock.svg", sub))
          .child(div().flex_1().min_w(0).text_size(10.5).text_color(t.dim).truncate().child(detail.length > 40 ? detail.slice(0, 40) + "…" : detail))))
      .child(this.runPill(`run-${r.id}`, running, (cx) => this.runRow(r, cx)))
      .when(r.source === "task", (el) => el.child(v_flex().gap(2).flex_none()
        .child(this.iconButton(`pin-${r.id}`, WC + "pin.svg", "Pin", (cx) => this.togglePin(r, cx), r.pinned ? t.accent : t.muted))
        .child(this.iconButton(`sched-${r.id}`, "mods/dg-tasks/clock.svg", "Schedule", (cx) => this.edit(r, cx, { select: "trigger" }), scheduled ? t.ansi2 : t.muted))));
  },

  // One compact line per run: dot, name, what happened (error or duration), status, age.
  inboxRow(r, t) {
    const color = r.status === "done" ? t.ansi2 : r.status === "failed" ? t.ansi1 : r.status === "waiting" ? t.accent : t.dim;
    const info = r.error || r.reason || (Number.isFinite(r.seconds) ? duration(r.seconds) : "");
    const task = this.taskById(r.task);
    return h_flex().id(`inbox-${r.run_id}`).mx(8).px(8).h(24).gap(6).items_center().rounded(6).text_size(12).cursor_pointer().hover((s) => s.bg(t.hover)).when(Boolean(r.seen), (el) => el.opacity(0.6))
      .on_click((_e, cx) => this.open(r, cx))
      .child(div().w(14).flex_none().flex().items_center().justify_center()
        .child(task && soleStep(task)?.kind !== "command" ? this.kindIcon(task, t, color, 13, true) : div().size(6).rounded(3).flex_none().bg(color)))
      .child(div().w(96).flex_none().truncate().child(r.name ?? r.task))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.muted).child(info))
      .child(div().flex_none().text_size(11).text_color(color).child(r.status))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(r.at)));
  },

  nextRow(r, t) {
    return h_flex().id(`next-${r.id}`).mx(8).px(8).h(24).gap(6).items_center().rounded(6).text_size(12).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.view = { kind: "detail", ref: { id: r.id } }; cx.notify(); })
      .child(div().w(14).flex_none().flex().items_center().justify_center().child(this.kindIcon(r, t, t.muted, 13, true)))
      .child(div().flex_1().min_w(0).truncate().child(r.name))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(scheduleText(r)))
      .child(div().flex_none().text_size(11).text_color(t.foreground).child(until(r.info.next)));
  },
};
