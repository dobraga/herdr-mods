// Agents grouped by space, most urgent space first; parents take their most urgent sub-agent's place.

import { View, div, image, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, terminals, panes, focused, spaces, run, theme, shared, setShared, setAgentOrder, readTextFile, home, hc, exec, openOverlay, closeOverlay, props, window, layout, nextCommand, checking } from "herdr";
import { panel, surface } from "./look.js";
import { onMachine, nativeOn } from "./machine.js";
import { readOn } from "./machine-io.js";
import { liveAlerts, attentionOf } from "./alerts.js";
import { withShells } from "./busy.js";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// The sidebar's rail goes by its width, not a flag: dragging its edge narrows it too.
const narrow = () => (find(layout(), "sidebar")?.size?.px ?? Infinity) < 160;

// To the rail (on macOS wide enough for the traffic lights), or back to the width it had.
function toggleSidebar() {
  if (find(layout(), "rail")) { run("dg-nav.toggle-side"); return; }
  const width = find(layout(), "sidebar")?.size?.px;
  if (!narrow()) setShared("sidebar.width", width);
  // Mods edited before the rail went by width still read the flag.
  setShared("sidebar.collapsed", !narrow());
  run("layout.resize", { id: "sidebar", px: narrow() ? (shared("sidebar.width") ?? 268) : window()?.platform === "macos" ? 76 : 44 });
}

// Drops what an agent puts before its title: a status glyph or spinner and the separator
// after it ("✦  Working", "⠋ - Thinking"), and Codex's blinking "[ ! ] " / "[ . ] " mark.
// Stops at an opening bracket or quote, so a title that starts with one ("[web] login") keeps it,
// and at an emoji ("🔴 login", "❤️ deploy"), except for known status marks.
const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]\uFE0F?(?=\s)|(?!(?:\p{Emoji}\uFE0F|[#*]\u20E3))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

function leadPanes(all) {
  const leads = new Map();
  for (const p of all) {
    if (!p.terminal) continue;
    const current = leads.get(p.tab);
    // First agent, else first focused terminal, else first terminal in the tab.
    if (!current || (!current.program?.agent && (p.program?.agent || (!current.focused && p.focused)))) leads.set(p.tab, p);
  }
  return leads;
}

function title(tab, l) {
  const prog = l?.program?.name;
  const live = clean(l?.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((l?.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== (l?.terminal ?? l?.address) && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== l?.program?.key;
  return (tab.name === prog || !tab.named) && telling ? live : tab.name;
}
// An agent's row label: its tab's name, or the lead terminal's title when the tab has none of its own.
function labelOf(a, tabs, leads, tabCounts) {
  const tab = tabs.get(a.tab);
  const many = tabCounts.get(a.tab) > 1;
  return tab ? title(many ? { ...tab, named: false } : tab, many ? a : leads.get(a.tab)) : (a.title || a.program?.name || "");
}
const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };
// A sub-agent without a pane isn't in agents(): its raw word, error counting as
// blocked. It's never done: it reports to its parent, and the parent's done is the news.
// A kept sub-agent (one with a pane) is in agents() too: it keeps its own status, done included.
const kidStatus = (k, listed) => {
  if (listed.has(k.address)) return listed.get(k.address);
  const s = k.status;
  return s === "error" ? "blocked" : s === "done" ? "idle" : s;
};

function duration(ms) {
  const m = Math.floor(ms / 60000);
  if (m < 1) return "<1m";
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h}h` : `${Math.floor(h / 24)}d`;
}

// The agent's icon from the app's program table: a one-color glyph or a picture.
function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

// One tree-connector cell in a sub-agent row (or a multi-row icon matrix when `stretch` is true).
// Leading columns ("│" / "") are 22px wide (= 15px branch + 7px half of the 14px sub-agent icon),
// so each nested level's vertical stem aligns directly under its parent's icon center.
function treeGuide(t, l, stretch = false) {
  const branch = l === "└" || l === "├";
  return div()
    .flex_none()
    .relative()
    .when(!stretch, (el) => el.h(26))
    .w(branch ? 15 : 22)
    .when(Boolean(l), (el) => el.child(
      div().absolute().left(0).top(0).w(1)
        .when(l === "└", (v) => v.h(14))
        .when(l !== "└", (v) => (stretch ? v.bottom(0) : v.h(26)))
        .bg(t.dim),
    ))
    .when(branch, (el) => el.child(div().absolute().left(1).top(13).w(9).h(1).bg(t.dim)));
}

export default class Agents extends View {
  init(_props, cx) {
    this.folded = new Set();
    // Each agent's last state and when it changed (ms), kept across restarts.
    try { this.changed = JSON.parse(localStorage.getItem("changed") ?? "{}"); } catch { this.changed = {}; }
    if (!this.changed || typeof this.changed !== "object" || Array.isArray(this.changed)) this.changed = {};
    try { this.dismissed = new Set(JSON.parse(localStorage.getItem("alerts.dismissed") ?? "[]")); } catch { this.dismissed = new Set(); }
    try { this.pendingPins = JSON.parse(localStorage.getItem("pins") ?? "[]"); } catch { this.pendingPins = []; }
    if (!Array.isArray(this.pendingPins)) this.pendingPins = [];
    if (!this.pendingPins.length) localStorage.removeItem("pins");
    this.migratingPins = new Set();
    cx.timer.every(30000, (cx) => cx.notify());
    // Native Claude Code sub-agents: written per terminal by hooks/subagent-state.js.
    this.native = {};
    this.nativeRaw = "";
    this.desc = {};
    this.readNative(cx);
    cx.timer.every(2000, (cx) => this.readNative(cx));
    // The alert cards are published for the Inbox, which draws them: this timer runs while another side panel hides this one.
    cx.timer.every(1000, () => this.publishAlerts(Date.now()));
    // The Inbox's x sends "dismiss-alert:<id>": this mod owns the dismissals.
    if (!checking()) {
      cx.spawn(async (cx) => {
        for (;;) {
          const cmd = String(await nextCommand());
          const at = cmd.indexOf("dismiss-alert:");
          if (at < 0) continue;
          this.dismissed.add(cmd.slice(at + "dismiss-alert:".length));
          localStorage.setItem("alerts.dismissed", JSON.stringify([...this.dismissed]));
          this.publishAlerts(Date.now());
          cx.notify();
        }
      });
    }
  }

  readNative(cx) {
    if (!this.script) readTextFile(`${home()}/.claude/herdr-subagents/script.path`).then((p) => { if (p) this.script = p.trim(); }).catch(() => {});
    const sel = shared("space-folders.machine");
    const on = typeof sel === "string" && sel ? sel : null;
    let read;
    if (on) {
      if (Date.now() - (this.nativeAt ?? 0) < 10000) return;
      this.nativeAt = Date.now();
      read = readOn(exec, on, ".claude/herdr-subagents/index.json");
    } else read = readTextFile(`${home()}/.claude/herdr-subagents/index.json`);
    read.then((raw) => {
      raw = raw ?? "";
      const key = `${on ?? ""}|${raw}`;
      if (key === this.nativeRaw) return;
      this.nativeRaw = key;
      let parsed;
      try { parsed = raw ? JSON.parse(raw) : {}; } catch { parsed = {}; }
      this.native = nativeOn(parsed, on);
      this.nativeOn = on;
      this.fetchDescriptions(cx);
      cx.notify();
    }).catch(() => {});
  }

  // The description lands in <agent>.meta.json after the hook's Start: fetch it once it exists.
  fetchDescriptions(cx) {
    for (const rs of Object.values(this.native ?? {})) for (const r of rs) {
      if (r.description || r.kind === "shell" || !r.file || this.desc[r.agentId] !== undefined) continue;
      this.desc[r.agentId] = "";
      readTextFile(r.file.replace(/\.jsonl$/, ".meta.json"), { on: this.nativeOn }).then((m) => {
        let d = "";
        try { d = JSON.parse(m ?? "{}").description || ""; } catch {}
        if (d) { this.desc[r.agentId] = d; cx.notify(); } else delete this.desc[r.agentId];
      }).catch(() => { delete this.desc[r.agentId]; });
    }
  }

  // Native sub-agents as synthetic terminals under their parent (no pane of their own).
  withNative(all) {
    const now = Date.now();
    const extra = all.flatMap((t) => t.state !== "live" ? [] : (this.native?.[t.address] ?? [])
      .filter((r) => r.status !== "done" || now - (r.endedAt ?? 0) < 60000)
      .map((r) => ({
        address: `native:${r.agentId}`, parent: t.address, state: "live", native: true, shell: r.kind === "shell",
        status: r.status, name: r.description || this.desc[r.agentId] || r.type, program: t.program, file: r.file, kind: r.kind,
      })));
    return extra.length ? [...all, ...extra] : all;
  }

  // Stamps agents whose state changed. Done and idle count as one: looking at a
  // finished agent turns done into idle, and looking isn't the agent doing anything.
  track(list, now) {
    let dirty = false;
    for (const a of list) {
      const s = a.status === "done" ? "idle" : a.status;
      if (this.changed[a.address]?.s === s) continue;
      this.changed[a.address] = { s, at: now };
      dirty = true;
    }
    if (!dirty) return;
    // Gone and old: the list alone is empty right after a start.
    const listed = new Set(list.map((a) => a.address));
    for (const [k, c] of Object.entries(this.changed)) if (!listed.has(k) && now - c.at > 30 * 86400000) delete this.changed[k];
    localStorage.setItem("changed", JSON.stringify(this.changed));
  }

  // Keep offline pins until their terminal returns, and keep each pending until
  // core echoes the label so a failed write doesn't erase the old pin.
  migratePins(all) {
    const listed = new Map(all.filter((t) => t.state === "live").map((t) => [t.address, t]));
    const pending = this.pendingPins.filter((address) => {
      const terminal = listed.get(address);
      if (!terminal) return true;
      if (terminal.labels?.["herdr.pinned"]) return false;
      if (!this.migratingPins.has(address)) {
        this.migratingPins.add(address);
        run("terminal.pin", { terminal: address, pinned: true });
      }
      return true;
    });
    if (pending.length === this.pendingPins.length) return;
    this.pendingPins = pending;
    if (pending.length) localStorage.setItem("pins", JSON.stringify(pending));
    else localStorage.removeItem("pins");
  }

  // Publishes every undismissed alert card as shared("agents.alerts") = {cards, more: 0} for the Inbox to draw, from
  // shared("status.signals") and the agents' state ages. Called by render and by a timer, so it also runs while hidden.
  publishAlerts(now) {
    const all = withShells(agents(), shared("tabs.busyShells"));
    this.track(all, now);
    const sel = shared("space-folders.machine");
    const onList = onMachine(all, sel);
    const raw = shared("status.signals");
    // Usage and disk belong to the machine the status bar shows: skip them when the picked machine differs.
    const signals = raw && !(typeof sel === "string" && (raw.machine ?? "") !== sel) ? raw : null;
    // The label (a host read of the panes and spaces) is only needed for an agent whose space has no name.
    let label = () => undefined;
    if (onList.some((a) => !a.space_name)) {
      const leads = leadPanes(panes());
      const tabs = new Map(spaces().flatMap((sp) => sp.tabs).map((tab) => [tab.id, tab]));
      const tabCounts = new Map();
      for (const a of onList) tabCounts.set(a.tab, (tabCounts.get(a.tab) ?? 0) + 1);
      label = (a) => labelOf(a, tabs, leads, tabCounts);
    }
    const rows = onList.map((a) => ({ address: a.address, name: a.space_name || label(a) || a.address, status: a.status, since: this.since(a) }));
    // Published before the alert-list early return below: an unchanged card list must not freeze the Spaces pin.
    const attention = attentionOf(rows);
    const attJson = JSON.stringify(attention);
    if (attJson !== this.attentionJson) {
      this.attentionJson = attJson;
      setShared("agents.attention", attention);
    }
    const { cards, kept } = liveAlerts(signals, rows, now, this.dismissed);
    if (kept.length !== this.dismissed.size) {
      this.dismissed = new Set(kept);
      localStorage.setItem("alerts.dismissed", JSON.stringify(kept));
    }
    const json = JSON.stringify(cards);
    if (json === this.alertsJson) return;
    this.alertsJson = json;
    setShared("agents.alerts", { cards, more: 0 });
  }

  since(a) {
    return this.changed[a.address]?.at ?? 0;
  }

  rank(a) {
    return RANK[a.status] ?? 0;
  }

  peek(addr) {
    run("terminal.peek", { terminal: addr });
  }

  // Live sub-agents of `addr`, depth first, each with the tree lines in front of it.
  tree(all, addr, lead = []) {
    const kids = all.filter((k) => k.parent === addr && k.state === "live");
    return kids.flatMap((k, i) => {
      const last = i === kids.length - 1;
      return [
        { t: k, lines: [...lead, last ? "└" : "├"] },
        ...this.tree(all, k.address, [...lead, last ? "" : "│"]),
      ];
    });
  }

  // A native agent has no terminal: run a viewer in a helper one and peek it.
  openDetail(k) {
    if (this.nativeOn) return run("pane.focus", { terminal: k.parent });
    if (!k.file || !this.script) return run("pane.focus", { terminal: k.parent });
    const id = k.address.slice(7);
    const name = `view-${id.toLowerCase().replace(/[^a-z0-9]/g, "").slice(-24)}`;
    const rec = `${home()}/.claude/herdr-subagents/${k.parent}/${id}.json`;
    // The peek takes an address, not a name. A live viewer already has the name: that run
    // fails, so look the address up in the list instead.
    const find = async () => {
      const r = await hc(["ls", "--json"]);
      return JSON.parse(r.stdout).terminals?.find((t) => t.name === name)?.address;
    };
    hc(["run", "--json", "--bg", "--no-parent", "--no-notify", "--rm", "--name", name, "--", "node", this.script, "view", k.file, k.shell ? "shell" : "agent", rec])
      .then((r) => { try { return JSON.parse(r.stdout).address; } catch { return null; } })
      .then((addr) => addr || find())
      .then((addr) => addr && run("terminal.peek", { terminal: addr }))
      .catch(() => {});
  }

  openSub(k) {
    if (k.native) this.openDetail(k);
    else if (this.listed.has(k.address)) run("pane.focus", { terminal: k.address });
    else this.peek(k.address);
  }

  subRow(t, s, shown, compact) {
    const k = s.t;
    const st = kidStatus(k, this.listed);
    const pic = k.shell ? svg("mods/workspace-chrome/terminal.svg").size(14).flex_none().text_color(t.dim) : icon(k.program, 14, t.foreground);
    const on = k.address === shown;
    return h_flex()
      .id(`sub-${k.address}`)
      .pl(16)
      .pr(8)
      .rounded(8)
      .h(26)
      .flex_none()
      .gap(0)
      .items_center()
      .text_size(12.5)
      .when(on, (el) => el.bg(t.raised))
      .hover((s) => s.bg(t.hover))
      .on_click(() => this.openSub(k))
      .children(s.lines.map((l) => treeGuide(t, l)))
      .when(Boolean(pic), el => el.child(div().relative().flex_none().mr(8).child(pic)
        .when(st === "working", el => el.child(div().absolute().right(-4).bottom(-4).child(svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().text_color(t.working).spin(900))))
        .when(st === "done", el => el.child(div().absolute().right(-2).bottom(-2).size(7).rounded(4).bg(t.done).border(1).border_color(on ? t.raised : surface(t))))))
      .child(div().flex_1().min_w(0).truncate().text_color(on ? t.foreground : t.muted).child(k.name || k.template || k.program?.name || k.address))
      .when(st === "blocked" || st === "idle" || !pic, el => el.child(this.status(t, { status: st }, compact)));
  }

  subMatrix(t, parentAddr, items, lines, shown) {
    return h_flex()
      .id(`sub-matrix-${parentAddr}`)
      .pl(16)
      .pr(8)
      .flex_none()
      .gap(0)
      .items_stretch()
      .children(lines.map((l) => treeGuide(t, l, true)))
      .child(h_flex().flex_1().min_w(0).flex_wrap().items_center().gap(4).py(3).children(items.map((s) => {
        const k = s.t;
        const st = kidStatus(k, this.listed);
        const on = k.address === shown;
        const label = k.name || k.template || k.program?.name || k.address;
        const pic = k.shell
          ? svg("mods/workspace-chrome/terminal.svg").size(13).flex_none().text_color(on ? t.foreground : t.dim)
          : icon(k.program, 13, on || st === "working" ? t.foreground : t.muted) ?? div().size(7).rounded(4).bg(t[st] ?? t.dim);
        return div()
          .id(`sub-${k.address}`)
          .relative()
          .flex_none()
          .size(20)
          .flex()
          .items_center()
          .justify_center()
          .rounded(5)
          .cursor_pointer()
          .when(on, (el) => el.bg(t.selected))
          .when(!on, (el) => el.hover((h) => h.bg(t.hover)))
          .tooltip(st === "blocked" ? `${label} — Needs you` : label)
          .on_click(() => this.openSub(k))
          .child(pic)
          .when(st === "working", (el) => el.child(div().absolute().right(-2).bottom(-2).child(svg("mods/workspace-chrome/spinner.svg").size(9).flex_none().text_color(t.working).spin(900))))
          .when(st === "done", (el) => el.child(div().absolute().right(-1).bottom(-1).size(7).rounded(4).bg(t.done).border(1).border_color(on ? t.selected : surface(t))))
          .when(st === "blocked", (el) => el.child(div().absolute().right(-2).bottom(-2).size(11).rounded(4).bg(t.blocked).text_size(8.5).font_bold().text_color(t.background).flex().items_center().justify_center().child("!")));
      })));
  }

  // compact: a ! for blocked where a header already says "Needs you".
  status(t, a, compact = false) {
    const color = t[a.status] ?? t.dim;
    if (a.status === "working") return svg("mods/workspace-chrome/spinner.svg").size(12).mx(1).flex_none().text_color(t.working).spin(900);
    if (a.status === "blocked" && compact) return div().size(14).flex_none().rounded(4).bg(t.blocked + "26").text_size(10.5).font_bold().text_color(t.blocked).flex().items_center().justify_center().child("!");
    if (a.status === "blocked") return div().flex_none().px(6).h(18).rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).flex().items_center().child("Needs you");
    // Idle: a ring; done: a dot.
    if (a.status === "idle") return div().size(7).mx(3).flex_none().rounded(4).border(1.5).border_color(t.idle ?? t.dim);
    return div().size(7).mx(3).flex_none().rounded(4).bg(a.status === "done" ? color : t.dim + "00");
  }

  render(cx) {
    const t = theme();
    const collapsed = narrow();
    let list = withShells(agents(), shared("tabs.busyShells"));
    this.listed = new Map(list.map((a) => [a.address, a.status]));
    const all = this.withNative(terminals());
    this.migratePins(all);
    const shown = focused()?.agent;
    const now = Date.now();
    this.track(list, now);
    list = onMachine(list, shared("space-folders.machine"));
    // A kept sub-agent (one with a pane) is in agents() too: where a tree shows
    // it, it gets no row of its own, unless it's pinned.
    const nested = new Set(collapsed ? [] : list.flatMap((a) => this.tree(all, a.address).map((s) => s.t.address)));
    list = list.filter((a) => a.pinned || !nested.has(a.address));
    const tabCounts = new Map();
    for (const a of list) tabCounts.set(a.tab, (tabCounts.get(a.tab) ?? 0) + 1);
    // A helper's done is its own row's news: it doesn't pull a working parent out of Working.
    const kidRank = (k) => { const s = kidStatus(k, this.listed); return RANK[s === "done" ? "idle" : s] ?? 0; };
    const urgency = new Map(list.map((a) => [a.address, Math.max(this.rank(a), ...this.tree(all, a.address).map((s) => kidRank(s.t)))]));
    const rankOf = (a) => urgency.get(a.address);
    const pinned = list.filter((a) => a.pinned);
    // Spaces by their most urgent agent (needs you, done, working, idle), then by latest change.
    const top = new Map();
    for (const a of list) {
      if (a.pinned) continue;
      const c = top.get(a.space) ?? { r: 0, at: 0 };
      top.set(a.space, { r: Math.max(c.r, rankOf(a)), at: Math.max(c.at, this.since(a)) });
    }
    const rest = list.filter((a) => !a.pinned).sort((x, y) => x.space === y.space
      ? rankOf(y) - rankOf(x) || this.since(y) - this.since(x) || y.seq - x.seq
      : top.get(y.space).r - top.get(x.space).r || top.get(y.space).at - top.get(x.space).at || String(x.space).localeCompare(String(y.space)));
    list = [...pinned, ...rest];
    setAgentOrder(list.map((a) => a.address));

    const withKids = (a, i) => {
      const subs = collapsed ? [] : this.tree(all, a.address);
      const r = row(a, i, subs);
      if (this.folded.has(a.address)) return [r];
      const out = [r];
      for (let j = 0; j < subs.length; ) {
        const s = subs[j++];
        out.push(this.subRow(t, s, shown, false));
        const nested = [];
        while (j < subs.length && subs[j].lines.length > 1) nested.push(subs[j++]);
        if (nested.length) out.push(this.subMatrix(t, s.t.address, nested, [nested[0].lines[0], "└"], shown));
      }
      return out;
    };

    // The fold chevron; folded, the count too, colored by the most urgent one.
    const fold = (a, subs) => {
      const sts = subs.map((s) => kidStatus(s.t, this.listed));
      const top = sts.reduce((m, s) => ((RANK[s] ?? 0) > (RANK[m] ?? 0) ? s : m), null);
      const open = !this.folded.has(a.address);
      return div()
        .id(`fold-${a.address}`)
        .h(18)
        .px(3)
        .gap(3)
        .flex()
        .items_center()
        .rounded(4)
        .text_size(11)
        .text_color(open ? t.dim : (t[top] ?? t.dim))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => {
          cx.stop_propagation();
          open ? this.folded.add(a.address) : this.folded.delete(a.address);
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/chevron-${open ? "down" : "right"}.svg`).size(11).flex_none())
        .when(!open, (el) => el.child(String(subs.length)));
    };

    // A row reads "space \u00b7 detail": the detail is a tab someone named or the
    // agent's own title, never an automatic tab number unless two rows would
    // otherwise read the same.
    // Read the pane snapshot once: every host read copies the whole list into JS.
    const leads = leadPanes(panes());
    const tabs = new Map(spaces().flatMap(s => s.tabs).map(tab => [tab.id, tab]));
    const labels = new Map(list.map(a => {
      return [a.address, labelOf(a, tabs, leads, tabCounts)];
    }));
    const label = (a) => labels.get(a.address);
    const detail = new Map(list.map(a => [a.address, /^\d+$/.test(label(a)) ? null : label(a)]));
    const seen = {};
    for (const a of list) { const k = `${a.space_name}\u0000${detail.get(a.address) ?? ""}`; seen[k] = (seen[k] ?? 0) + 1; }
    for (const a of list) {
      if (detail.get(a.address) == null && seen[`${a.space_name}\u0000`] > 1) detail.set(a.address, label(a));
    }

    const row = (a, i, subs = []) => {
      const pic = icon(a.program, 16, t.foreground);
      const more = detail.get(a.address);
      if (collapsed) {
        return h_flex()
          .id(`ag-${a.address}`)
          .h(26)
          .mx(6)
          .px(2)
          .rounded(6)
          .flex_none()
          .items_center()
          .gap(4)
          .when(a.focused, (el) => el.bg(t.selected))
          .hover((s) => s.bg(t.hover))
          .on_click(() => run("pane.focus", { pane: a.pane }))
          .child(div().flex_1().min_w(0).whitespace_nowrap().text_right().text_color(a.focused ? t.foreground : t.muted).child(String(i + 1)))
          .child(h_flex().w(14).flex_none().items_center().justify_center().child(this.status(t, a, true)));
      }
      const when = this.since(a);
      const idle = a.status === "idle" && !a.focused;
      const isPinned = a.pinned;
      const pin = div()
        .id(`pin-${a.address}`)
        .flex_none()
        .p(2)
        .rounded(4)
        .text_color(t.dim)
        .cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .tooltip(isPinned ? "Unpin" : "Pin to the top")
        .on_click((_e, cx) => {
          cx.stop_propagation();
          run("terminal.pin", { terminal: a.address, pinned: !isPinned });
          // The row moves away from under the pointer, and no hover-out comes.
          this.hovered = null;
          cx.notify();
        })
        .child(svg(`mods/workspace-chrome/${isPinned ? "pin-off" : "pin"}.svg`).size(13));
      // Under a space header the space goes without saying; an automatic tab number says nothing.
      // Without a space header above (pinned) the row names its space.
      const full = isPinned;
      const name = full ? a.space_name || label(a) : more ?? (/^\d+$/.test(label(a)) ? a.program?.name || label(a) : label(a));
      return h_flex()
        .id(`ag-${a.address}`)
        .px(8)
        .h(30)
        .flex_none()
        .rounded(8)
        .items_center()
        .gap(9)
        .when(a.focused, (el) => el.bg(t.selected))
        .cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_hover((on, cx) => {
          if (on) this.hovered = a.address;
          else if (this.hovered === a.address) this.hovered = null;
          cx.notify();
        })
        .on_click(() => run("pane.focus", { pane: a.pane }))
        .when(Boolean(pic), el => el.child(div().id(`agent-fold-${a.address}`).relative().flex_none()
          .when(subs.length > 0, el => el.on_click((_e, cx) => {
            cx.stop_propagation();
            this.folded.has(a.address) ? this.folded.delete(a.address) : this.folded.add(a.address);
            cx.notify();
          })).child(pic)
          .when(a.status === "working", el => el.child(div().absolute().right(-4).bottom(-4).child(svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().text_color(t.working).spin(900))))
          .when(a.status === "done", el => el.child(div().absolute().right(-2).bottom(-2).size(7).rounded(4).bg(t.done).border(1).border_color(a.focused ? t.selected : surface(t))))))
        .child(h_flex().flex_1().min_w(0).gap(5).items_center()
          .child(div().min_w(0).max_w(full && more ? 120 : 200).truncate().text_color(idle ? t.muted : t.foreground).child(name))
          .when(full && Boolean(more), el => el.child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(`\u00b7 ${more}`))))
        .when(subs.length > 0, el => el.child(fold(a, subs)))
        .when(this.hovered === a.address, el => el.child(pin))
        .when(this.hovered !== a.address && Boolean(when), el => el.child(div().flex_none().text_size(11).text_color(t.dim).child(duration(now - when))))
        .when(a.status === "blocked" || !pic, el => el.child(this.status(t, a, false)));
    };

    // Groups in list order: one per space (its agents are contiguous after the sort).
    const groups = pinned.length ? [{ id: "pinned", label: "Pinned", status: null, members: pinned }] : [];
    for (const a of rest) {
      const id = `sp-${a.space}`;
      if (groups.at(-1)?.id === id) groups.at(-1).members.push(a);
      else groups.push({ id, label: a.space_name || "", status: null, members: [a] });
    }

    // A group's header; it folds the group. Folded, it says how many and the most urgent state.
    const header = (g) => {
      const open = !this.folded.has(g.id);
      const worst = g.members.reduce((m, a) => ((RANK[a.status] ?? 0) > (RANK[m] ?? 0) ? a.status : m), null);
      return h_flex()
        .id(g.id)
        .px(8)
        .pt(8)
        .h(30)
        .flex_none()
        .gap(6)
        .items_center()
        .text_size(11)
        .font_medium()
        .cursor_pointer()
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => {
          open ? this.folded.add(g.id) : this.folded.delete(g.id);
          cx.notify();
        })
        .child(div().truncate().text_color(t[g.status] ?? t.dim).child(g.label))
        .when(!open, (el) => el.child(div().text_color(t.dim).child(String(g.members.length))))
        .child(div().flex_1())
        .when(!open, (el) => el
          .when(worst && worst !== "idle", (el) => el.child(this.status(t, { status: worst }, true)))
          .child(svg("mods/workspace-chrome/chevron-right.svg").size(11).flex_none().text_color(t.dim)));
    };
    this.publishAlerts(now);
    const rows = collapsed
      ? list.flatMap(withKids)
      : groups.flatMap((g) => [header(g), ...(this.folded.has(g.id) ? [] : g.members.flatMap(withKids))]);

    return panel(t, { part: "bottom" })
      .border_t(1)
      .border_color(t.border)
      .text_size(13)
      .when(!collapsed, (el) =>
        el.child(
          h_flex()
            .px(16)
            .h(41)
            .pt(14)
            .pb(5)
            .flex_none()
            .items_center()
            .child(div().text_size(11.5).font_medium().text_color(t.dim).child("Agents"))
        ),
      )
      .when(list.length === 0 && !collapsed, (el) =>
        el.child(div().px(12).text_size(12).text_color(t.dim).child("No agent status yet. Agents show up here when they report their status. Older versions and agents inside tmux may not.")),
      )
      .child(v_flex().id("ag-list").flex_1().min_h(0).px(collapsed ? 0 : 8).overflow_y_scrollbar().mode("always").children(rows))
      .when(collapsed, (el) =>
        el.child(
          h_flex()
            .h(28)
            .items_center()
            .justify_center()
            .child(
              div()
                .id("collapse")
                .text_size(13)
                .text_color(t.dim)
                .hover((s) => s.text_color(t.foreground))
                .on_click(toggleSidebar)
                .child("»"),
            ),
        ),
      );
  }
}
