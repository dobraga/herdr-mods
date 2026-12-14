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
//
// Any placement (compose.js; Settings > Style > Layout writes dg-workbench-layout.json): dg-nav
// reads the layout's features (featuresOf: where the icons sit, the home list, where the pickers
// and the buttons sit, the stack and fold of each panel) every 500 ms and starts over when they
// change. The rail sits at the left (`rail`) or right edge (`railR`), the strip in the tab bar
// (`top`), or there are no icons (`off`). The rail's bottom and the 36 px rows at the head
// (`props.part` "head") or foot ("foot") of the home side bar each draw what hostParts says:
// Settings, the profile and server pickers (each drawn by the host that holds it; the server
// picker in a Chat home, or a Spaces home with a machine besides this computer) and Add machine. One row acts as the main instance (keys, layout commands, the
// chat tick), the one holding the buttons, and only while there are no icons (rowActs). At start the main instance moves a window still on an old layout
// name (LEGACY) to dg-workbench-layout, written from that layout's placements.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex, Popup } from "gpui-base";
import { theme, run, window, props as blockProps, layout, shared, setShared, nextCommand, checking, focused, updates, appHome, readTextFile, writeTextFile, spaces, machines } from "herdr";
import { style, panel } from "./look.js";
import { CAPS, hostParts, rowActs, featuresOf, featuresKey, hiddenOf, visibleItems, initialState, parseCommand, reduce, layoutOps, focusChanged, findNode, stateFromLayout, navView, sameView, tooltipOf, groupOf, inboxBadge, spacesBadge, usageCritical, chatBadge } from "./nav.js";
import { compose, optionsOf, layoutText, PRESETS, LEGACY, LAYOUT_NAME } from "./compose.js";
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
    // content.props.part: "window" the window buttons at the far right of the tab bar; "head" and
    // "foot" a row at the top or the foot of the home side bar (it draws what hostParts says);
    // none the rail or strip.
    this.part = props.part ?? null;
    this.winPart = this.part === "window";
    this.head = this.part === "head";
    this.switchRow = this.head || this.part === "foot";
    this.at = this.head ? "head" : "foot";
    this.features = featuresOf(compose(PRESETS.rail));
    this.featuresKey = featuresKey(this.features);
    this.state = initialState(this.features);
    if (this.winPart || checking()) return;
    // A row is the main instance only while the layout has no icons, and then only the one holding the buttons.
    if (this.switchRow) {
      this.features = featuresOf(layout());
      this.featuresKey = featuresKey(this.features);
    }
    this.acting = !this.switchRow || rowActs(this.features, this.at);
    // rail.state breaks the Files/Changes tie after a restart and brings back the last Git side.
    const saved = readRail();
    this.railJson = saved ? JSON.stringify({ side: saved.side, git: saved.git }) : null;
    if (this.acting) this.reset(saved);
    // The Style page (dg-settings) is not running at start: seed style.settings from its file (the dg-changes pattern).
    if (shared("style.settings") === undefined) {
      cx.spawn(async () => {
        try {
          const parsed = JSON.parse((await readTextFile(`${appHome()}/data/style/settings.json`)) || "{}");
          if (shared("style.settings") === undefined) setShared("style.settings", parsed);
        } catch {}
      });
    }
    // A window still on an old layout name moves to dg-workbench-layout (the rail or strip only;
    // init runs once per copy, and after the switch the name is no longer an old one).
    if (!this.part) cx.spawn(async () => { await this.migrate(); });
    cx.spawn(async (cx) => {
      for (;;) {
        const action = parseCommand(String(await nextCommand()));
        if (!this.acting) continue;
        if (action?.type === "close") this.close();
        else if (action) this.apply(action);
        cx.notify();
      }
    });
    // Picks made outside the rail (ctrl-shift-b, the CLI) reach nav.view; while a page is shown,
    // a change of space or tab returns to Terminals.
    cx.timer.every(500, (cx) => {
      const f = featuresOf(layout());
      if (this.switchRow && !rowActs(f, this.at)) {
        // Icons exist (the rail or the strip is the main instance) or another row is the main one; this row only draws.
        this.acting = false;
        if (featuresKey(f) !== this.featuresKey) {
          this.features = f;
          this.featuresKey = featuresKey(f);
          cx.notify();
        }
        return;
      }
      // A layout switch or rebuild that keeps this instance (or this row taking over): start over, as init does.
      if (!this.acting || featuresKey(f) !== this.featuresKey) {
        this.acting = true;
        this.reset(this.state);
        cx.notify();
        return;
      }
      // Icons hidden or shown in Settings > Style > Rail and strip: redraw within 0.5 s.
      const hk = JSON.stringify(hiddenOf(shared("style.settings")));
      if (hk !== this.hiddenKey) {
        this.hiddenKey = hk;
        cx.notify();
      }
      if (this.features.home === "chat" && this.chatTick()) cx.notify();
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

  // The features of layout(), the state read from it with no page open, published. A page is never
  // restored: after a start or a layout switch the main area is Terminals.
  reset(prev) {
    const tree = layout();
    this.features = featuresOf(tree);
    this.featuresKey = featuresKey(this.features);
    const pick = findNode(tree, "views")?.active;
    const moved = Boolean(pick && pick !== "terminals");
    if (moved) run("layout.select", { stack: "views", child: "terminals" });
    const { preview: _p, ...base } = stateFromLayout(tree, prev, this.features);
    this.settleUntil = moved ? Date.now() + 1000 : 0;
    this.setState({ ...base, page: null, pages: [], focus: null });
    this.publish(this.state);
    this.prevMachine = undefined;
    this.serverOpen = false;
  }

  // Start-up migration: on an old layout name (LEGACY), write its placements (read from its file,
  // else the preset it became) to dg-workbench-layout.json, then switch to it. A failed write
  // leaves the window as it is.
  async migrate() {
    const name = shared("layout");
    const preset = LEGACY[name];
    if (!preset) return;
    const dir = `${appHome()}/layouts`;
    let o = null;
    try {
      o = optionsOf(JSON.parse((await readTextFile(`${dir}/${name}.json`)) || "null"));
    } catch {}
    const file = `${dir}/${LAYOUT_NAME}.json`;
    const text = layoutText(o ?? PRESETS[preset]);
    try {
      let existing = null;
      try { existing = await readTextFile(file); } catch {}
      if (existing !== text) await writeTextFile(file, text, existing);
    } catch (e) {
      console.log(`dg-nav: could not write ${file}, staying on ${name}: ${e?.message ?? e}`);
      return;
    }
    run("layout.switch", { name: LAYOUT_NAME });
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
    if (this.features.home !== "chat") {
      // A Spaces home: dg-spaces owns the machine key and takes the pick (any choice, online or not).
      setShared("space-folders.machinePick", name);
      this.serverOpen = false;
      return;
    }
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
    return stateFromLayout(layout(), this.state, this.features);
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
    const next = reduce(prev, { ...action, focus: focusNow() }, this.features);
    const ops = layoutOps(prev, next, CAPS, this.features);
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
      // The accent bar sits on the window-edge side: left for the left rail, right for `railR`.
      .when(bar, (el) => el.child((this.features.nav === "railR" ? div().absolute().right(0) : div().absolute().left(0))
        .top(10).w(2).h(20).rounded(1).bg(t.accent)))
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

  // Chat home: the server button (two letters, a green dot when online, an accent pill with the
  // blocked agents of every other machine; 40x40 on the rail, smaller in the 36 px switcher row) and,
  // while open, its popup: one row per machine, then Add machine. `anchor` "bottom_left" opens it
  // above the button (the rail, the foot row), "top_left" below it (the head row). In a Spaces home
  // the button has no pending pill and no waiting counts (herd.blocked belongs to the Chat home).
  serverButton(t, size = 40, anchor = "bottom_left") {
    const sel = shared(MACHINE_KEY) ?? null;
    const blocked = shared("herd.blocked");
    const choices = serverChoices(machines(), spaces());
    const curName = sel ?? "";
    const cur = choices.find((c) => c.name === curName) ?? choices[0];
    const inChat = this.features.home === "chat";
    const others = inChat ? othersPending(blocked, sel) : 0;
    const open = Boolean(this.serverOpen);
    const trigger = div().id("rail-server").relative().size(size).flex_none().flex().items_center().justify_center()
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
      c.online ? (inChat ? `${pendingOf(blocked, c.name)} waiting · ${c.projects} projects` : `${c.projects} projects`) : "offline",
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
    return Popup.new("server-anchor", trigger).anchor(anchor)
      .when(open, (el) => el.content(card));
  }

  // Chat shape: the profile switcher above the server button. A click cycles through the profiles
  // (shared "space-folders.profile", the key dg-spaces writes; dg-herd filters its list by it). There is no "all": none picked means the first.
  profileButton(t, size = 40) {
    const profiles = profileList(shared("space-folders"), shared(MACHINE_KEY) || null);
    // Chat home: dg-nav owns the profile key. Spaces home: dg-spaces does; dg-nav only shows it and
    // asks for a pick through space-folders.profilePick.
    const inChat = this.features.home === "chat";
    const saved = shared("space-folders.profile") ?? (localStorage.getItem("space-folders.profile") || null);
    const cur = inChat ? currentProfile(profiles, saved) : (shared("space-folders.profile") ?? null);
    if (inChat && cur !== shared("space-folders.profile")) setShared("space-folders.profile", cur);
    const tip = `Profile: ${profiles.find((p) => p.id === cur)?.name ?? cur}`;
    return div().id("rail-profile").size(size).flex_none().flex().items_center().justify_center()
      .rounded(style().r(12)).border(1).border_color(t.border).bg(t.background)
      .cursor_pointer().hover((s) => s.border_color(t.accent))
      .text_size(11).font_bold().text_color(t.accent)
      .tooltip(tip)
      .on_mouse_down("left", stop)
      .on_click((_e, cx) => {
        if (inChat) {
          const next = nextProfile(profiles, cur);
          localStorage.setItem("space-folders.profile", next ?? "");
          setShared("space-folders.profile", next);
        } else {
          setShared("space-folders.profilePick", cur == null ? (profiles[0]?.id ?? null) : nextProfile(profiles, cur));
        }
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
    const f = this.features;
    const chat = f.home === "chat";
    if (this.switchRow) {
      // A head or foot row: what hostParts says (Settings, profile, server, Add machine); one 36 px
      // row, its border towards the list (below the head, above the foot).
      const parts = hostParts(f, this.at, serverChoices(machines(), spaces()).length > 1);
      return h_flex().id(this.head ? "rail-head" : "rail-foot").size_full().px(6).items_center().gap(2).bg(t.chrome)
        .when(this.head, (el) => el.border_b(1)).when(!this.head, (el) => el.border_t(1)).border_color(t.border)
        .when(parts.settings, (el) => el.child(this.footButton(t, "settings", WC + "settings.svg", "Settings (Ctrl+,)", () => run("mod.open", { name: "dg-settings" }),
          updates().app.ready ? div().absolute().top(7).right(7).size(7).rounded(4).bg(t.accent) : null)))
        .when(parts.profile, (el) => el.child(this.profileButton(t, 28)))
        .when(parts.server, (el) => el.child(this.serverButton(t, 28, this.head ? "top_left" : "bottom_left")))
        .when(parts.plus, (el) => el.child(this.footButton(t, "machine", WC + "plus.svg", "Add machine", () => run("mod.open", { name: "machine-add" }))));
    }
    const cur = checking() || !this.acting ? this.state : this.current();
    const counts = {
      spaces: spacesBadge(shared("agents.attention"), cur),
      inbox: inboxBadge(shared("inbox.count")),
      chat: chat ? chatBadge(shared("herd.blocked"), shared(MACHINE_KEY) ?? null) : 0,
    };
    const usageHot = usageCritical(shared("status.signals"));
    const dot = (color) => div().absolute().top(9).right(10).size(7).rounded(4).bg(color);
    const pill = (count) => div().absolute().top(4).right(5).min_w(14).h(14).px(3).rounded(style().r(7)).bg(t.ansi1)
      .flex().items_center().justify_center().text_size(9.5).font_semibold().text_color(t.background).child(String(count));
    const badgeOf = (id) => counts[id] > 0 ? pill(counts[id]) : id === "usage" && usageHot ? dot(t.ansi1) : null;
    // Items hidden in Settings > Style > Rail and strip are not drawn; their keys still work.
    const hidden = hiddenOf(shared("style.settings"));

    if (f.nav === "top") {
      return h_flex().id("strip").size_full().px(6).items_center().justify_end().text_size(13).bg(t.chrome).border_b(1).border_color(t.border)
        .children(visibleItems(f, hidden).map((i) => this.stripIcon(t, i, cur, badgeOf(i.id))));
    }

    // The rail (either edge; the layout's divider draws its border towards `work`). Its bottom
    // draws what hostParts says for "rail".
    const shown = visibleItems(f, hidden);
    const items = (kind) => shown.filter((i) => i.kind === kind).map((i) => this.icon(t, i, cur, badgeOf(i.id)));
    const sides = items("side");
    const pages = items("page");
    const parts = hostParts(f, "rail", serverChoices(machines(), spaces()).length > 1);
    return panel(t, { id: "rail" }).pb(8).items_center().text_size(13)
      .child(div().h(style().headerH).flex_none().flex().items_center().justify_center()
        .child(image("frame/welcome/herdr.png").size(22).rounded(5)))
      .children(sides)
      .when(sides.length > 0 && pages.length > 0, (el) => el.child(div().w(20).h(1).my(6).flex_none().bg(t.border)))
      .children(pages)
      .child(div().flex_1())
      .when(parts.settings, (el) => el
        .child(this.button(t, "settings", WC + "settings.svg", "Settings (Ctrl+,)", () => run("mod.open", { name: "dg-settings" }),
          updates().app.ready ? dot(t.accent) : null)))
      .when(parts.profile, (el) => el.child(div().flex_none().flex().justify_center().pb(6).child(this.profileButton(t))))
      .when(parts.server, (el) => el.child(this.serverButton(t)))
      .when(parts.plus, (el) => el.child(this.button(t, "machine", WC + "plus.svg", "Add machine", () => run("mod.open", { name: "machine-add" }))));
  }
}
