// Rail: the 44 px icon column at the window's left edge. Its side icons pick the panel of the side
// bar (Spaces, Files, Git, Tasks, Inbox; Git shows Changes or PRs); its page icons open a page in
// the main area under the tab bar (Dashboard, Usage, Skills), each with a page tab drawn by
// dg-tabs; Settings and Add machine sit at the bottom. It is the only mod that knows these layout
// ids: others run("dg-nav.view:<id>"), "dg-nav.close-page:<page>", "dg-nav.close" or
// "dg-nav.toggle-side" and read shared("nav.view") = {id, side, collapsed, pages, at}.
//
// Layout it drives: the stack `sidebar-body` (layout.select), the column `sidebar` (layout.hide /
// layout.show) and the stack `views` (layout.select). The state is read from layout() before every
// change, so a key, a CLI command or Herdr's restore never leaves the rail on a stale pick. The
// model logic lives in nav.js (tested in Node). `side` and `git` survive a restart in
// localStorage "rail.state"; open pages do not.
//
// Right-panel layout (shapeOf = "panel", nodes `nav` and `panel-body`): the same model drives the
// stack `panel-body` and folds the column `panel`; dg-nav draws a 36 px icon strip in the tab bar
// instead of the rail (no Spaces item: Spaces stays in the left column; Skills is a side there,
// shown in the panel). The shape is re-read from
// layout() every 500 ms, so a layout switch that keeps this instance redraws the right one.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, run, window, props as blockProps, layout, shared, setShared, nextCommand, checking, focused, updates, appHome, readTextFile, spaces } from "herdr";
import { style, panel } from "./look.js";
import { CAPS, shapeOf, hiddenOf, visibleItems, initialState, parseCommand, reduce, layoutOps, focusChanged, findNode, stateFromLayout, navView, sameView, tooltipOf, groupOf, inboxBadge, prsBadge, spacesBadge, usageCritical } from "./nav.js";

const WC = "mods/workspace-chrome/";
const stop = (_e, cx) => cx.stop_propagation();
const focusNow = () => {
  const f = focused();
  return f ? { space: f.space, tab: f.tab } : null;
};
// The side bar pick kept across restarts: {side, git}. Pages are never kept.
const RAIL_KEY = "rail.state";
const readRail = () => {
  try { return JSON.parse(localStorage.getItem(RAIL_KEY) ?? "null"); } catch { return null; }
};
// The active tab of the shown space, the one ctrl-w closes when no page is shown.
const activeTab = () => spaces().find((sp) => sp.active)?.tabs?.find((tb) => tb.active)?.id ?? null;

export default class Rail extends View {
  init(_props, cx) {
    const props = blockProps() ?? _props ?? {};
    this.shape = "rail";
    this.state = initialState();
    // The right-panel layout's left-column footer (content.props.part "foot"): only the config buttons, no state or timers.
    this.foot = props.part === "foot";
    this.winPart = props.part === "window"; // the right-panel layout's window buttons, at the far right of the tab bar
    if (this.foot || this.winPart || checking()) return;
    // rail.state breaks the Files/Changes tie after a restart and brings back the last Git side.
    const saved = readRail();
    this.railJson = saved ? JSON.stringify({ side: saved.side, git: saved.git }) : null;
    this.reset(saved);
    // The Style page (dg-settings) is not running at start: seed style.settings from its file (the dg-changes pattern).
    if (shared("style.settings") === undefined) {
      cx.spawn(async () => {
        try {
          const parsed = JSON.parse((await readTextFile(`${appHome()}/data/style/settings.json`)) || "{}");
          if (shared("style.settings") === undefined) setShared("style.settings", parsed);
        } catch {}
      });
    }
    cx.spawn(async (cx) => {
      for (;;) {
        const action = parseCommand(String(await nextCommand()));
        if (action?.type === "close") this.close();
        else if (action) this.apply(action);
        cx.notify();
      }
    });
    // Picks made outside the rail (ctrl-shift-b, the CLI) reach nav.view; while a page is shown,
    // a change of space or tab returns to Terminals.
    cx.timer.every(500, (cx) => {
      // Icons hidden or shown in Settings > Style > Rail and strip: redraw within 0.5 s.
      const hk = JSON.stringify(hiddenOf(shared("style.settings")));
      if (hk !== this.hiddenKey) {
        this.hiddenKey = hk;
        cx.notify();
      }
      // A layout switch to the other shape that keeps this instance: start over, as init does.
      if (shapeOf(layout()) !== this.shape) {
        this.reset(this.state);
        cx.notify();
        return;
      }
      let cur = this.current();
      if (cur.page !== null) {
        const now = focusNow();
        if (!cur.focus) {
          cur = { ...cur, focus: now }; // a page picked outside the rail: watch from here
        } else if (focusChanged(cur.focus, now)) {
          this.apply({ type: "focus-change" });
          cx.notify();
          return;
        }
      }
      this.setState(cur);
      if (this.publish(cur)) cx.notify();
    });
  }

  // The shape of layout(), the state read from it with no page open, published. A page is never
  // restored: after a start or a layout switch the main area is Terminals.
  reset(prev) {
    this.shape = shapeOf(layout());
    const pick = findNode(layout(), "views")?.active;
    const moved = Boolean(pick && pick !== "terminals");
    if (moved) run("layout.select", { stack: "views", child: "terminals" });
    const { preview: _p, ...base } = stateFromLayout(layout(), prev, this.shape);
    this.settleUntil = moved ? Date.now() + 1000 : 0;
    this.setState({ ...base, page: null, pages: [], focus: null });
    this.publish(this.state);
  }

  // What the window shows now; this.state breaks the Files/Changes tie and keeps git, pages and focus.
  current() {
    // Right after our own layout ops, layout() may still show the old pick; trust the state we just set,
    // or a closed page tab would be added back by the next tick.
    if (Date.now() < (this.settleUntil ?? 0)) return this.state;
    return stateFromLayout(layout(), this.state, this.shape);
  }

  // Keeps the state; writes rail.state when side or git changed.
  setState(next) {
    this.state = next;
    const json = JSON.stringify({ side: next.side, git: next.git });
    if (json === this.railJson) return;
    this.railJson = json;
    try { localStorage.setItem(RAIL_KEY, json); } catch {}
  }

  // True when nav.view changed (the time alone is no change).
  publish(state) {
    const view = navView(state, Date.now());
    if (sameView(shared("nav.view"), view)) return false;
    setShared("nav.view", view);
    return true;
  }

  apply(action) {
    const prev = this.current();
    const next = reduce(prev, { ...action, focus: focusNow() }, this.shape);
    const ops = layoutOps(prev, next, CAPS, this.shape);
    for (const [command, args] of ops) run(command, args);
    if (ops.length) this.settleUntil = Date.now() + 1000;
    this.setState(next);
    this.publish(next);
  }

  // dg-nav.close (ctrl-w): the shown page's tab, else the active terminal tab; nothing without one.
  close() {
    const cur = this.current();
    if (cur.page !== null) return this.apply({ type: "close-page", id: cur.page });
    const id = activeTab();
    if (id) run("tab.close", { id, confirmed: true });
  }

  icon(t, item, cur, badge) {
    const on = item.kind === "side" ? groupOf(cur.side) === item.id : cur.page === item.id;
    const bar = on && (item.kind === "page" || (cur.page === null && !cur.collapsed));
    return div().id(`rail-${item.id}`).relative().w_full().h(40).flex_none().flex().items_center().justify_center()
      .cursor_pointer().text_color(on ? t.foreground : t.muted).hover((s) => s.text_color(t.foreground))
      .tooltip(tooltipOf(item))
      .on_mouse_down("left", stop)
      .on_click(() => this.apply({ type: "click", id: item.id }))
      .child(svg(item.icon).size(18))
      .when(bar, (el) => el.child(div().absolute().left(0).top(10).w(2).h(20).rounded(1).bg(t.accent)))
      .when(Boolean(badge), (el) => el.child(badge));
  }

  // A strip item: the rail icon turned sideways (36 px wide, accent bar at the bottom).
  stripIcon(t, item, cur, badge) {
    const on = item.kind === "side" ? groupOf(cur.side) === item.id : cur.page === item.id;
    const bar = on && (item.kind === "page" || (cur.page === null && !cur.collapsed));
    return div().id(`strip-${item.id}`).relative().w(36).h_full().flex_none().flex().items_center().justify_center()
      .cursor_pointer().text_color(on ? t.foreground : t.muted).hover((s) => s.text_color(t.foreground))
      .tooltip(tooltipOf(item))
      .on_mouse_down("left", stop)
      .on_click(() => this.apply({ type: "click", id: item.id }))
      .child(svg(item.icon).size(18))
      .when(bar, (el) => el.child(div().absolute().bottom(0).left(8).w(20).h(2).rounded(1).bg(t.accent)))
      .when(Boolean(badge), (el) => el.child(badge));
  }

  button(t, id, icon, tip, action, extra) {
    return div().id(`rail-${id}`).relative().w_full().h(40).flex_none().flex().items_center().justify_center()
      .cursor_pointer().text_color(t.muted).hover((s) => s.text_color(t.foreground))
      .tooltip(tip)
      .on_mouse_down("left", stop)
      .on_click(action)
      .child(svg(icon).size(18))
      .when(Boolean(extra), (el) => el.child(extra));
  }

  footButton(t, id, icon, tip, action, extra) {
    return div().id(`foot-${id}`).relative().w(36).h(32).flex_none().flex().items_center().justify_center().rounded(5)
      .cursor_pointer().text_color(t.muted).hover((s) => s.text_color(t.foreground).bg(t.hover))
      .tooltip(tip)
      .on_mouse_down("left", stop)
      .on_click(action)
      .child(svg(icon).size(18))
      .when(Boolean(extra), (el) => el.child(extra));
  }

  render() {
    const t = theme();
    if (this.winPart) {
      const w = window();
      const wb = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim)
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).cursor_pointer().on_mouse_down("left", stop).on_click(action).child(label);
      const win = w?.platform === "windows";
      return h_flex().id("win-controls").size_full().px(4).items_center().justify_end().gap(2).bg(t.chrome).border_b(1).border_color(t.border)
        .when(Boolean(w?.buttons), (el) => el
          .child(wb("minimize", win ? svg("mods/dg-tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
          .child(wb("maximize", win ? svg(`mods/dg-tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
          .child(wb("close-window", win ? svg("mods/dg-tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
    }
    if (this.foot) {
      return h_flex().id("rail-foot").size_full().px(6).items_center().gap(2).bg(t.chrome).border_t(1).border_color(t.border)
        .child(this.footButton(t, "settings", WC + "settings.svg", "Settings (Ctrl+,)", () => run("mod.open", { name: "dg-settings" }),
          updates().app.ready ? div().absolute().top(7).right(7).size(7).rounded(4).bg(t.accent) : null))
        .child(this.footButton(t, "machine", WC + "plus.svg", "Add machine", () => run("mod.open", { name: "machine-add" })));
    }
    const cur = checking() ? this.state : this.current();
    const counts = {
      spaces: spacesBadge(shared("agents.attention"), cur),
      git: prsBadge(shared("prs.count")),
      inbox: inboxBadge(shared("inbox.count")),
    };
    const usageHot = usageCritical(shared("status.signals"));
    const dot = (color) => div().absolute().top(9).right(10).size(7).rounded(4).bg(color);
    const pill = (count) => div().absolute().top(4).right(5).min_w(14).h(14).px(3).rounded(style().r(7)).bg(t.ansi1)
      .flex().items_center().justify_center().text_size(9.5).font_semibold().text_color(t.background).child(String(count));
    const badgeOf = (id) => counts[id] > 0 ? pill(counts[id]) : id === "usage" && usageHot ? dot(t.ansi1) : null;
    // Items hidden in Settings > Style > Rail and strip are not drawn; their keys still work.
    const hidden = hiddenOf(shared("style.settings"));

    if (this.shape === "panel") {
      return h_flex().id("strip").size_full().px(6).items_center().justify_end().text_size(13).bg(t.chrome).border_b(1).border_color(t.border)
        .children(visibleItems("panel", hidden).map((i) => this.stripIcon(t, i, cur, badgeOf(i.id))));
    }

    const shown = visibleItems("rail", hidden);
    const items = (kind) => shown.filter((i) => i.kind === kind).map((i) => this.icon(t, i, cur, badgeOf(i.id)));
    const sides = items("side");
    const pages = items("page");
    return panel(t, { id: "rail" }).pb(8).items_center().text_size(13)
      .child(div().h(style().headerH).flex_none().flex().items_center().justify_center()
        .child(image("frame/welcome/herdr.png").size(22).rounded(5)))
      .children(sides)
      .when(sides.length > 0 && pages.length > 0, (el) => el.child(div().w(20).h(1).my(6).flex_none().bg(t.border)))
      .children(pages)
      .child(div().flex_1())
      .child(this.button(t, "settings", WC + "settings.svg", "Settings (Ctrl+,)", () => run("mod.open", { name: "dg-settings" }),
        updates().app.ready ? dot(t.accent) : null))
      .child(this.button(t, "machine", WC + "plus.svg", "Add machine", () => run("mod.open", { name: "machine-add" })));
  }
}
