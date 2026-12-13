// The Chat list (role "list"): the left panel of the Chat layout. One row per space on the selected machine
// (shared "space-folders.machine"), most urgent first, each with its lead agent's icon, state, age and one muted line.
// A click opens that space and the lead's tab in the centre; + and New open the new-agent popover (role "new").
// A 1 s timer publishes shared("herd.blocked") (blocked agents per machine, for dg-nav's Chat badge) and reads the screen
// of each row's lead agent (hc read) while the Chat panel is the shown side panel.

import { div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, checking, exec, hc, home, openOverlay, panes, run, setShared, shared, spaces, theme } from "herdr";
import { WC, header, button, emptyState, panel, style } from "./look.js";
import { limited, isBusy } from "./exec-limit.js";
import { parseChat } from "./chat.js";
import { lastLine } from "./live.js";
import { projectsOf, blockedByMachine, ageOf, rowLine, machineLabel, letterTile, closedFolders, profileOfSpace } from "./model.js";

const screen = limited((_c, args) => hc(args), { max: 2 }); // hc read calls, called as ("hc", ["read", "--lines", N, address], { on })

const SCREEN_MS = 10_000; // a changed `seq` re-reads the screen at most this often
const HISTORY_LINES = 300; // history lines read above the screen, for the last answer
export const POPOVER = { mod: "dg-herd", kind: "popup", width: 360, height: 440 };

const onOf = (machine) => (typeof machine === "string" && machine ? machine : null);
const selOf = (v) => (typeof v === "string" ? v : null);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
// The blocked map as a stable text, so a new key order is no change.
const mapKey = (m) => JSON.stringify(Object.entries(m).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

export function stateColor(t, status) {
  return { blocked: t.ansi1, working: t.working ?? t.accent, done: t.done ?? t.ansi3, idle: t.muted }[status] ?? t.muted;
}

// An agent's program icon: svg tinted when the program asks for it, else the image as is. null without an icon.
export function programIcon(t, program, size) {
  if (!program?.icon) return null;
  return program.tint ? svg(program.icon).size(size).flex_none().text_color(t.foreground) : image(program.icon).size(size).flex_none();
}

// The rounded tile of an agent (`size` px) with its program icon and an optional state dot (`dot` px) on the corner.
export function agentTile(t, agent, size, dot, ring) {
  const s = style();
  const icon = programIcon(t, agent?.program, Math.round(size * 0.55));
  return div().relative().size(size).flex_none().flex().items_center().justify_center().rounded(s.r(size >= 34 ? 9 : 6))
    .bg(t.raised).border_1().border_color(t.border)
    .when(Boolean(icon), (el) => el.child(icon))
    .when(!icon && Boolean(agent), (el) => el.child(svg(WC + "terminal.svg").size(Math.round(size * 0.5)).flex_none().text_color(t.muted)))
    .when(dot > 0 && Boolean(agent?.status), (el) => el.child(div().absolute().right(-2).bottom(-2).size(dot).rounded_full()
      .bg(stateColor(t, agent.status)).border(2).border_color(ring)));
}

// One tile per tab of a space: its first terminal pane (program icon + state). A space on another machine has no panes here: its agents stand in.
export function tabTiles(space, allPanes, rowAgents) {
  const tiles = (space?.tabs ?? []).map((tb) => allPanes.find((p) => p.tab === tb.id && p.terminal)).filter(Boolean);
  return tiles.length ? tiles : rowAgents;
}

const homes = {}; // machine -> its $HOME, asked once, for a folder path written with "~"
async function expand(machine, path) {
  if (!path.startsWith("~")) return path;
  if (!machine) return home() + path.slice(1);
  homes[machine] ??= (await exec("sh", ["-c", 'printf %s "$HOME"'], { on: machine })).stdout.trim();
  return homes[machine] + path.slice(1);
}

export class List {
  constructor(cx) {
    this.live = new Map(); // lead agent address -> { status, seq, readAt, reading, line, chat }
    this.hovered = null; // space id of the row under the mouse (its + shows)
    this.blocked = null; // mapKey of the last published herd.blocked
    this.sig = "";
    this.ticks = 0;
    if (checking()) return;
    this.offSleep = screen.useSleep((ms) => cx.sleep(ms));
    cx.timer.every(1000, (cx) => this.tick(cx));
    this.tick(cx);
  }

  close() {
    this.offSleep?.();
  }

  sel() { return selOf(shared("space-folders.machine")); }

  // The Chat panel is the shown side panel and the side bar is open (hidden blocks keep running their timers).
  shown() {
    const v = shared("nav.view");
    return v?.side === "chat" && !v?.collapsed;
  }

  tick(cx) {
    const all = agents();
    const blocked = blockedByMachine(all);
    const key = mapKey(blocked);
    if (key !== this.blocked) { this.blocked = key; setShared("herd.blocked", blocked); }
    const sel = this.sel();
    const rows = projectsOf(spaces(), all, sel);
    const leads = new Set(rows.map((r) => r.lead?.address).filter(Boolean));
    for (const address of [...this.live.keys()]) if (!leads.has(address)) this.live.delete(address);
    if (this.shown()) this.poll(rows, cx, Date.now());
    const sig = JSON.stringify([sel, rows.map((r) => [r.space, r.lead?.address, r.lead?.status, r.agents.length])]);
    if (sig !== this.sig || ++this.ticks % 30 === 0) { this.sig = sig; cx.notify(); }
  }

  // Only each row's lead: read when its status changed, or its `seq` changed and the last read is 10 s old.
  poll(rows, cx, now) {
    for (const r of rows) {
      const a = r.lead;
      if (!a) continue;
      let l = this.live.get(a.address);
      if (!l) this.live.set(a.address, (l = {}));
      if (!l.reading && (l.status !== a.status || (l.seq !== a.seq && now - (l.readAt ?? 0) >= SCREEN_MS))) this.readScreen(l, a, onOf(r.machine), cx);
    }
  }

  // A busy error keeps the old value and tries again on the next tick.
  readScreen(l, agent, on, cx) {
    l.reading = true;
    l.status = agent.status;
    l.seq = agent.seq;
    cx.spawn(async (cx) => {
      try {
        const r = await screen("hc", ["read", "--lines", String(HISTORY_LINES), agent.address], { on });
        if (r?.code === 0) {
          l.line = lastLine(r.stdout);
          l.chat = parseChat(r.stdout);
        }
      } catch (e) {
        if (isBusy(e)) l.status = null;
      }
      l.reading = false;
      l.readAt = Date.now();
      cx.notify();
    });
  }

  open(row) {
    run("space.select", { id: row.space });
    if (row.lead) run("tab.select", { id: row.lead.tab });
    run("dg-nav.view:terminals");
  }

  // A saved folder with no space: open one there (the machine in front when none is picked).
  openFolder(f, machine, cx) {
    cx.spawn(async () => {
      const folder = await expand(machine, f.path).catch(() => null);
      run("space.new", { ...(machine ? { machine } : {}), ...(folder ? { folder } : {}) });
    });
  }

  popover(space) {
    openOverlay({ ...POPOVER, props: { role: "new", space: space ?? null } });
  }

  render() {
    const t = theme();
    const s = style();
    const root = panel(t, { id: "herd-list" }).text_color(t.foreground).text_size(13);
    if (checking()) return root.child(header(t, { icon: WC + "layers.svg", title: "Chat" }));
    const sel = this.sel();
    const all = spaces();
    const allPanes = panes();
    const active = all.find((x) => x.active) ?? null;
    const prof = shared("space-folders.profile") || null;
    const entry = (shared("space-folders") ?? {})[onOf(sel) ?? ""];
    const sps = prof ? all.filter((x) => profileOfSpace(entry, x) === prof) : all;
    const rows = projectsOf(sps, agents(), sel);
    const count = rows.reduce((n, r) => n + r.agents.length, 0);
    const now = Date.now();
    const bg = t[s.surface] ?? t.background;
    const head = header(t, {
      icon: WC + "layers.svg",
      title: "Chat",
      subtitle: `${machineLabel(sel)} · ${plural(count, "agent")} · ${plural(rows.length, "project")}`,
      right: [button(t, "herd-new", "New", () => this.popover(active?.id), { kind: "accent", icon: WC + "plus.svg" })],
    });
    if (!rows.length && !closedFolders(all, (shared("space-folders") ?? {})[onOf(sel) ?? ""], null).length) {
      return root.child(head).child(emptyState(t, { icon: WC + "layers.svg", title: "No projects on this server.", hint: "Use New to open an agent." }));
    }
    const items = rows.map((r) => {
      const id = String(r.space);
      const on = active?.id === r.space;
      const hover = this.hovered === id;
      const tiles = tabTiles(all.find((x) => x.id === r.space), allPanes, r.agents);
      const lt = letterTile(r.name || id);
      const tile = div().relative().size(28).flex_none().flex().items_center().justify_center().rounded(s.r(8))
        .bg(t.raised).border_1().border_color(t.border).text_color(t[`ansi${lt.slot + 1}`] ?? t.foreground).text_size(12).font_semibold()
        .child(lt.letters)
        .when(Boolean(r.lead?.status), (el) => el.child(div().absolute().right(-2).bottom(-2).size(9).rounded_full()
          .bg(stateColor(t, r.lead.status)).border(2).border_color(on ? t.selected : bg)));
      const plus = div().id(`herd-add-${id}`).size(22).flex_none().flex().items_center().justify_center().rounded(s.r(6))
        .when(hover, (el) => el.border_1().border_dashed().border_color(t.border).text_color(t.muted).cursor_pointer()
          .tooltip("New agent here")
          .hover((h) => h.border_color(t.accent).text_color(t.accent))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { cx.stop_propagation(); this.popover(r.space); })
          .child(div().text_size(14).child("+")));
      return h_flex().id(`herd-row-${id}`).w_full().flex_none().gap(9).px(12).py(5).items_center().cursor_pointer()
        .when(on, (el) => el.bg(t.selected)).when(!on, (el) => el.hover((h) => h.bg(t.hover)))
        .on_hover((over, cx) => {
          if (over) this.hovered = id;
          else if (this.hovered === id) this.hovered = null;
          cx.notify();
        })
        .on_click((_e, cx) => { cx.stop_propagation(); this.open(r); })
        .child(tile)
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(h_flex().gap(6).items_center()
            .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(r.name || id))
            .when(Boolean(r.lead), (el) => el.child(div().flex_none().text_size(11.5).text_color(t.muted).child(ageOf(r.lead.since, now)))))
          .when(tiles.length > 0, (el) => el.child(h_flex().pt(1).gap(3).items_center()
            .children(tiles.map((a) => agentTile(t, a, 20, 0, bg))))))
        .child(plus);
    });
    const machine = onOf(sel);
    const closed = closedFolders(all.filter((x) => (x.machine ?? "") === (machine ?? "")), (shared("space-folders") ?? {})[machine ?? ""], shared("space-folders.profile") || null).map((f) => {
      const lt = letterTile(f.name);
      return h_flex().id(`herd-folder-${f.id}`).w_full().flex_none().gap(9).px(12).py(5).items_center().cursor_pointer().opacity(0.6)
        .hover((h) => h.bg(t.hover))
        .on_click((_e, cx) => { cx.stop_propagation(); this.openFolder(f, machine, cx); })
        .child(div().size(28).flex_none().flex().items_center().justify_center().rounded(s.r(8)).bg(t.raised).border_1().border_color(t.border)
          .text_color(t[`ansi${lt.slot + 1}`] ?? t.foreground).text_size(12).font_semibold().child(lt.letters))
        .child(div().flex_1().min_w(0).truncate().text_size(13).font_semibold().child(f.name));
    });
    return root.child(head).child(v_flex().id("herd-rows").flex_1().min_h(0).overflow_y_scrollbar().py(4).children([...items, ...closed]));
  }
}
