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
//
// Chat layout (shapeOf = "chat", `sidebar-body` has a child `chat`): the rail's nodes and drawing
// with CHAT_ITEMS (Chat, Files, Git, Tasks; Chat carries the blocked-agent pill of shared
// "herd.blocked"), and the server button in place of Add machine: its popup picks the machine
// (shared "space-folders.machine", servers.js), and the 500 ms timer follows the active space's
// machine. In the other shapes dg-nav never writes that key (dg-spaces does).

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { theme, run, window, props as blockProps, layout, shared, setShared, nextCommand, checking, focused, updates, appHome, readTextFile, spaces, machines } from "herdr";
import { style, panel } from "./look.js";
import { CAPS, shapeOf, hiddenOf, visibleItems, initialState, parseCommand, reduce, layoutOps, focusChanged, findNode, stateFromLayout, navView, sameView, tooltipOf, groupOf, inboxBadge, spacesBadge, usageCritical, chatBadge } from "./nav.js";
import { serverChoices, pendingOf, othersPending, pickValue, followFocus, profileList, currentProfile, nextProfile, profileLetters } from "./servers.js";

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
// The selected machine ("" this computer, null no filter); dg-nav writes it in the chat shape only.
const MACHINE_KEY = "space-folders.machine";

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
      if (this.shape === "chat" && this.chatTick()) cx.notify();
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
    this.prevMachine = undefined;
    this.serverOpen = false;
  }

  // Chat shape, every 500 ms: follow focus (the active space's machine, when it changed since the
  // previous tick, becomes the selected one; the first tick seeds it), and back to no filter when this
  // computer is the only choice. True when the key or what the bar draws from changed.
  chatTick() {
    const sp = spaces();
    const choices = serverChoices(machines(), sp);
    if (choices.length < 2) {
      this.prevMachine = undefined;
      if (shared(MACHINE_KEY) != null) setShared(MACHINE_KEY, null);
    } else {
      const active = sp.find((x) => x.active);
      if (active) {
        const now = active.machine ?? "";
        const next = followFocus(choices, this.prevMachine, now);
        this.prevMachine = now;
        if (next !== undefined && shared(MACHINE_KEY) !== next) setShared(MACHINE_KEY, next);
      }
    }
    const key = JSON.stringify([shared(MACHINE_KEY) ?? null, shared("herd.blocked") ?? null, choices]);
    if (key === this.chatKey) return false;
    this.chatKey = key;
    return true;
  }

  // A pick in the server popup: an offline (or unknown) machine does nothing; an online one becomes
  // the selected machine (null with one choice) and its first space in spaces() order is selected.
  pickServer(name) {
    const sp = spaces();
    const choices = serverChoices(machines(), sp);
    const c = choices.find((x) => x.name === name);
    if (!c?.online) return;
    setShared(MACHINE_KEY, pickValue(choices, c.name));
    const first = sp.find((x) => (x.machine ?? "") === c.name);
    if (first) run("space.select", { id: first.id });
    this.serverOpen = false;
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

  // Chat shape: the 40x40 server button (two letters, a green dot when online, an accent pill with the
  // blocked agents of every other machine) and, while open, its popup above it: one row per machine,
  // then Add machine.
  serverButton(t) {
    const sel = shared(MACHINE_KEY) ?? null;
    const blocked = shared("herd.blocked");
    const choices = serverChoices(machines(), spaces());
    const curName = sel ?? "";
    const cur = choices.find((c) => c.name === curName) ?? choices[0];
    const others = othersPending(blocked, sel);
    const open = Boolean(this.serverOpen);
    const trigger = div().id("rail-server").relative().size(40).flex_none().flex().items_center().justify_center()
      .rounded(style().r(12)).border(1).border_color(open ? t.accent : t.border).bg(open ? t.hover : t.background)
      .cursor_pointer().hover((s) => s.border_color(t.accent))
      .text_size(13).font_bold().text_color(t.foreground)
      .tooltip(`Server: ${cur.label}`)
      .on_mouse_move((e) => { this.serverRect = e.bounds; })
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => {
        // Before its bounds are known, a press on the button while open was already a close.
        if (Date.now() - (this.serverClosedAt ?? 0) < 400) return;
        this.serverOpen = !open;
        cx.notify();
      })
      .child(cur.letters)
      .when(cur.online, (el) => el.child(div().absolute().right(-3).bottom(-3).size(9).rounded(5).bg(t.ansi2)))
      .when(others > 0, (el) => el.child(div().absolute().top(-5).right(-5).min_w(14).h(14).px(3).rounded(style().r(7)).bg(t.accent)
        .flex().items_center().justify_center().text_size(9.5).font_semibold().text_color(t.background).child(String(others))));
    const row = (id, tileText, title, sub, dot, on, action) => h_flex().id(id).h(44).px(10).gap(10).items_center().rounded(style().r(8))
      .cursor_pointer().when(on, (el) => el.bg(t.selected ?? t.hover)).hover((s) => s.bg(t.hover))
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => { action(); cx.notify(); })
      .child(div().size(28).flex_none().flex().items_center().justify_center().rounded(style().r(8)).border(1).border_color(t.border)
        .text_size(11).font_bold().text_color(t.foreground).child(tileText))
      .child(v_flex().flex_1().min_w(0)
        .child(div().truncate().text_size(13).font_semibold().text_color(t.foreground).child(title))
        .when(Boolean(sub), (el) => el.child(div().truncate().text_size(11).text_color(t.muted).child(sub))))
      .when(Boolean(dot), (el) => el.child(div().size(8).flex_none().rounded(4).bg(dot)));
    const rows = choices.map((c) => row(`server-${c.name || "local"}`, c.letters, c.label,
      c.online ? `${pendingOf(blocked, c.name)} waiting · ${c.projects} projects` : "offline",
      c.online ? t.ansi2 : t.dim, c.name === curName,
      () => this.pickServer(c.name)));
    const card = v_flex().id("server-popup").w(240).p(6).gap(2).bg(t.background).border(1).border_color(t.border).rounded(style().r(10))
      .text_color(t.foreground)
      .on_mouse_down_out((e, cx) => {
        // A press on the button itself is the button's click (it toggles).
        const r = this.serverRect, p = e?.position;
        if (r && p && p.x >= r.x && p.x <= r.x + r.width && p.y >= r.y && p.y <= r.y + r.height) return;
        this.serverOpen = false;
        this.serverClosedAt = Date.now();
        cx.notify();
      })
      .children(rows)
      .child(div().h(1).my(4).bg(t.border))
      .child(row("server-add", "+", "Add machine", "", null, false, () => { this.serverOpen = false; run("mod.open", { name: "machine-add" }); }));
    return Popup.new("server-anchor", trigger).anchor("bottom_left")
      .when(open, (el) => el.content(card));
  }

  // Chat shape: the profile switcher above the server button. A click cycles through the profiles
  // (shared "space-folders.profile", the key dg-spaces writes; dg-herd filters its list by it). There is no "all": none picked means the first.
  profileButton(t) {
    const profiles = profileList(shared("space-folders"), shared(MACHINE_KEY) || null);
    const saved = shared("space-folders.profile") ?? (localStorage.getItem("space-folders.profile") || null);
    const cur = currentProfile(profiles, saved);
    if (cur !== shared("space-folders.profile")) setShared("space-folders.profile", cur);
    const tip = `Profile: ${profiles.find((p) => p.id === cur)?.name ?? cur}`;
    return div().id("rail-profile").size(40).flex_none().flex().items_center().justify_center()
      .rounded(style().r(12)).border(1).border_color(t.border).bg(t.background)
      .cursor_pointer().hover((s) => s.border_color(t.accent))
      .text_size(11).font_bold().text_color(t.accent)
      .tooltip(tip)
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => {
        const next = nextProfile(profiles, cur);
        localStorage.setItem("space-folders.profile", next ?? "");
        setShared("space-folders.profile", next);
        cx.notify();
      })
      .child(profileLetters(profiles, cur));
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
      inbox: inboxBadge(shared("inbox.count")),
      chat: this.shape === "chat" ? chatBadge(shared("herd.blocked"), shared(MACHINE_KEY) ?? null) : 0,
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

    const chat = this.shape === "chat";
    const shown = visibleItems(chat ? "chat" : "rail", hidden);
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
      .when(chat, (el) => el.child(div().flex_none().flex().justify_center().pb(6).child(this.profileButton(t))))
      .child(chat ? this.serverButton(t)
        : this.button(t, "machine", WC + "plus.svg", "Add machine", () => run("mod.open", { name: "machine-add" })));
  }
}
