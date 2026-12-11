// Rail: the 44 px icon column at the window's left edge. Its side icons pick the panel of the side
// bar (Spaces, Files, Changes, PRs, Tasks, Inbox); its page icons cover the main area with a page
// (Dashboard, Usage, Skills); Settings and Add machine sit at the bottom. It is the only mod that
// knows these layout ids: others run("dg-nav.view:<id>") or "dg-nav.toggle-side" and read
// shared("nav.view") = {id, side, collapsed, at}.
//
// Layout it drives: the stack `sidebar-body` (layout.select), the column `sidebar` (layout.hide /
// layout.show) and the stack `views` (layout.select). The state is read from layout() before every
// change, so a key, a CLI command or Herdr's restore never leaves the rail on a stale pick. The
// model logic lives in nav.js (tested in Node).

import { View, div, image, svg } from "gpui-kit";
import { v_flex } from "gpui-base";
import { theme, run, layout, shared, setShared, nextCommand, checking, focused, updates, appHome, readTextFile } from "herdr";
import { style } from "./look.js";
import { ITEMS, CAPS, initialState, parseCommand, reduce, layoutOps, focusChanged, findNode, stateFromLayout, navView, sameView, tooltipOf, inboxBadge, usageCritical } from "./nav.js";

const WC = "mods/workspace-chrome/";
const stop = (_e, cx) => cx.stop_propagation();
const focusNow = () => {
  const f = focused();
  return f ? { space: f.space, tab: f.tab } : null;
};

export default class Rail extends View {
  init(_props, cx) {
    this.state = initialState();
    if (checking()) return;
    // A page is never restored: after a start or a layout switch the main area is Terminals.
    const pick = findNode(layout(), "views")?.active;
    if (pick && pick !== "terminals") run("layout.select", { stack: "views", child: "terminals" });
    this.state = { ...stateFromLayout(layout()), page: null, focus: null };
    this.publish(this.state);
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
        if (action) this.apply(action);
        cx.notify();
      }
    });
    // Picks made outside the rail (ctrl-shift-b, the CLI) reach nav.view; while a page is shown,
    // a change of space or tab returns to Terminals.
    cx.timer.every(500, (cx) => {
      const cur = this.current();
      if (cur.page !== null) {
        const now = focusNow();
        if (!cur.focus) {
          this.state = { ...cur, focus: now }; // a page picked outside the rail: watch from here
        } else if (focusChanged(cur.focus, now)) {
          this.apply({ type: "focus-change" });
          cx.notify();
          return;
        }
      }
      if (this.publish(cur)) cx.notify();
    });
  }

  // What the window shows now; this.state only breaks the Files/Changes tie and keeps the focus.
  current() {
    return stateFromLayout(layout(), this.state);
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
    const next = reduce(prev, { ...action, focus: focusNow() });
    for (const [command, args] of layoutOps(prev, next, CAPS)) run(command, args);
    this.state = next;
    this.publish(next);
  }

  icon(t, item, cur, badge) {
    const on = item.kind === "side" ? cur.side === item.id : cur.page === item.id;
    const bar = on && (item.kind === "page" || (cur.page === null && !cur.collapsed));
    return div().id(`rail-${item.id}`).relative().w(44).h(40).flex_none().flex().items_center().justify_center()
      .cursor_pointer().text_color(on ? t.foreground : t.muted).hover((s) => s.text_color(t.foreground))
      .tooltip(tooltipOf(item))
      .on_mouse_down("left", stop)
      .on_click(() => this.apply({ type: "click", id: item.id }))
      .child(svg(item.icon).size(18))
      .when(bar, (el) => el.child(div().absolute().left(0).top(10).w(2).h(20).rounded(1).bg(t.accent)))
      .when(Boolean(badge), (el) => el.child(badge));
  }

  button(t, id, icon, tip, action, extra) {
    return div().id(`rail-${id}`).relative().w(44).h(40).flex_none().flex().items_center().justify_center()
      .cursor_pointer().text_color(t.muted).hover((s) => s.text_color(t.foreground))
      .tooltip(tip)
      .on_mouse_down("left", stop)
      .on_click(action)
      .child(svg(icon).size(18))
      .when(Boolean(extra), (el) => el.child(extra));
  }

  render() {
    const t = theme();
    const cur = checking() ? this.state : this.current();
    const inbox = inboxBadge(shared("inbox.count"));
    const usageHot = usageCritical(shared("status.signals"));
    const dot = (color) => div().absolute().top(9).right(10).size(7).rounded(4).bg(color);
    const badgeOf = (id) => id === "inbox" && inbox > 0
      ? div().absolute().top(4).right(5).min_w(14).h(14).px(3).rounded(7).bg(t.ansi1)
        .flex().items_center().justify_center().text_size(9.5).font_semibold().text_color(t.background).child(String(inbox))
      : id === "usage" && usageHot ? dot(t.ansi1) : null;
    const items = (kind) => ITEMS.filter((i) => i.kind === kind).map((i) => this.icon(t, i, cur, badgeOf(i.id)));

    return v_flex().id("rail").size_full().pb(8).items_center().bg(t.chrome).text_size(13)
      .child(div().h(style().headerH).flex_none().flex().items_center().justify_center()
        .child(image("frame/welcome/herdr.png").size(22).rounded(5)))
      .children(items("side"))
      .child(div().w(20).h(1).my(6).flex_none().bg(t.border))
      .children(items("page"))
      .child(div().flex_1())
      .child(this.button(t, "settings", WC + "settings.svg", "Settings (Ctrl+,)", () => run("mod.open", { name: "dg-settings" }),
        updates().app.ready ? dot(t.accent) : null))
      .child(this.button(t, "machine", WC + "plus.svg", "Add machine", () => run("mod.open", { name: "machine-add" })));
  }
}
