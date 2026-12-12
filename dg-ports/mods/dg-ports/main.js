// dg-ports: a plug button for the status row (scans the listening ports of this computer and of each machine
// with spaces, publishes shared "ports.live") and the list it opens: hover opens it, a click pins it, like the status-bar cards.
// Adapted from VladTemp27/herdr-mods live-ports (Apache License 2.0, see NOTICE): the button, the popup
// and the Stop logic follow its main.js; the popup is rebuilt on look.js.
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex, Popup } from "gpui-base";
import { spaces, panes, machines, theme, run, exec, shared, setShared, settings, window, checking, appHome, readTextFile } from "herdr";
import { panel, header, caption, cardRow, iconButton, emptyState, style } from "./look.js";
import { scanMachine, spaceOwners, dropIgnored, dropMirrors } from "./scan.js";
import { portsSettings, parsePortsSettings } from "./settings.js";

const PLUG = "mods/dg-ports/plug.svg";
const EXTERNAL = "mods/dg-ports/external.svg";
const STOP = "mods/dg-ports/stop.svg";
const EMPTY = { bySpace: {}, external: [] };
// Fixed heights size the card (a card row is 48 + 2 x 3 margin).
const SIZE = { width: 380, group: 30, row: 54, empty: 132, max: 440 };

const mono = () => settings().font_family ?? "JetBrains Mono";
const data = () => shared("ports.live") ?? EMPTY;
const groupsOf = (d) => spaces().filter((s) => d.bySpace[s.id]?.length).map((s) => ({ space: s, ports: d.bySpace[s.id] }));
// An ssh process on this computer is a port forwarded from a machine: its own folded group, so it does not bury the rest.
const isForward = (p) => p.machine == null && /^ssh$/i.test(p.name);
const countOf = (d) => Object.values(d.bySpace).reduce((n, l) => n + l.length, 0);

function popupHeight(d) {
  const groups = groupsOf(d);
  const body = groups.reduce((h, g) => h + SIZE.group + g.ports.length * SIZE.row, 0)
    + (d.external.some((p) => !isForward(p)) ? SIZE.group : 0) + (d.external.some(isForward) ? SIZE.group : 0) + (!groups.length && !d.external.length ? SIZE.empty : 0);
  return style().headerH + 2 + Math.min(SIZE.max, body);
}

export default class Ports extends View {
  init(_props, cx) {
    this.showExternal = false;
    this.showForwarded = false;
    for (const k of ["open", "buttonHovered", "cardHovered"]) setShared(`ports.${k}`, false);
    this.fileRaw = null;
    this.last = 0;
    this.ctx = { cwdCache: new Map(), rootCache: new Map() };
    cx.spawn(async (cx) => {
      const text = await readTextFile(`${appHome()}/data/dg-ports/settings.json`).catch(() => null);
      this.fileRaw = parsePortsSettings(text);
      cx.notify();
    });
    cx.timer.every(1000, (cx) => this.tick(cx));
    // Safety net: hover-leave is unreliable for the popup layer, so the card closes once the pointer is outside the button and the card.
    cx.timer.every(500, () => {
      if (!shared("ports.open")) return;
      try {
        const m = globalThis.window.mouse_position();
        const inside = (r) => r && m.x >= r.x && m.x <= r.x + r.width && m.y >= r.y && m.y <= r.y + r.height;
        if (!inside(this.anchor) && !inside(this.cardRect)) {
          setShared("ports.buttonHovered", false);
          setShared("ports.cardHovered", false);
        }
      } catch {}
      if (!shared("ports.buttonHovered") && !shared("ports.cardHovered")) this.closePopup();
    });
  }

  config() {
    return portsSettings(shared("ports.settings") ?? this.fileRaw);
  }

  tick(cx) {
    if (checking()) return;
    const s = this.config();
    if (!s.enabled) {
      if (shared("ports.live") != null) setShared("ports.live", null);
      this.closePopup();
      return;
    }
    if (window()?.active === false || this.busy || Date.now() - this.last < s.interval * 1000) return;
    this.scan(cx);
  }

  scan(cx) {
    this.busy = true;
    this.last = Date.now();
    cx.spawn(async (cx) => {
      try {
        const next = await this.scanAll();
        // A scan that lands after the switch went off must not bring the ports back; setShared redraws every mod, so publish real changes only.
        if (this.config().enabled && JSON.stringify(next) !== JSON.stringify(shared("ports.live"))) setShared("ports.live", next);
      } catch (e) {
        console.warn(`dg-ports scan failed: ${e}`);
      }
      this.busy = false;
      cx.notify();
    });
  }

  // This computer plus each machine holding spaces that is not unavailable, in parallel; one that fails keeps its last ports.
  async scanAll() {
    const spaceList = spaces();
    const paneList = panes();
    const down = new Set(machines().filter((m) => m.layout === "unavailable").map((m) => m.name));
    const order = [null, ...[...new Set(spaceList.map((s) => s.machine ?? null).filter((m) => m !== null && !down.has(m)))].sort()];
    const results = await Promise.allSettled(order.map(async (on) => {
      const ctx = { ...this.ctx, owners: [] }; // the caches are shared, the owners are per machine
      ctx.owners = await spaceOwners(exec, on, spaceList, paneList, ctx);
      return scanMachine(exec, on, ctx);
    }));
    const previous = data();
    const bySpace = {};
    const external = [];
    order.forEach((on, i) => {
      let r = results[i].value;
      if (results[i].status === "rejected") {
        console.warn(`dg-ports: scanning ${on ?? "this computer"} failed: ${results[i].reason}`);
        const mine = (l) => (l ?? []).filter((p) => (p.machine ?? null) === on);
        r = {
          bySpace: Object.fromEntries(Object.entries(previous.bySpace).map(([k, l]) => [k, mine(l)])),
          external: mine(previous.external),
        };
      }
      for (const [k, l] of Object.entries(r.bySpace)) if (l.length) (bySpace[k] ??= []).push(...l);
      external.push(...r.external);
    });
    return dropIgnored(dropMirrors({ bySpace, external }), this.config().ignore);
  }

  closePopup() {
    this.cardRect = null;
    for (const k of ["open", "cardHovered"]) setShared(`ports.${k}`, false);
  }

  // Only one status-row card at a time: the status-bar cards are told to close through their own flags.
  openPopup() {
    for (const k of ["usage", "sys", "media"]) if (shared(`${k}.open`)) { setShared(`${k}.cardHovered`, false); setShared(`${k}.open`, false); }
    setShared("ports.open", true);
  }

  render(cx) {
    return this.renderButton(cx);
  }

  renderButton(cx) {
    const t = theme();
    if (!this.config().enabled) return div().size_full().bg(t.chrome).border_t(1).border_color(t.border);
    const d = data();
    const count = countOf(d);
    const open = Boolean(shared("ports.open"));
    const trigger = h_flex().id("ports-button").size_full().justify_center().items_center().gap(6)
      .bg(t.chrome).border_t(1).border_color(t.border)
      .text_size(11.8).text_color(t.muted)
      .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(`${count} in spaces · ${d.external.filter((p) => !isForward(p)).length} other · ${d.external.filter(isForward).length} forwarded`)
      .when(open, (el) => el.bg(t.selected))
      .on_mouse_move((e) => { this.anchor = e.bounds; })
      .on_hover((hovered, cx) => {
        setShared("ports.buttonHovered", hovered);
        if (hovered) this.openPopup();
        else {
          cx.timer.after(260, () => {
            if (!shared("ports.buttonHovered") && !shared("ports.cardHovered")) this.closePopup();
          });
        }
      })
      .child(svg(PLUG).size(13).flex_none())
      .child(String(count));
    return Popup.new("ports-anchor", trigger).anchor("top_center")
      .when(open, (el) => el.content(
        v_flex().id("ports-card-hit").pb(6)
          .on_hover((hovered, cx) => {
            setShared("ports.cardHovered", hovered);
            if (!hovered) {
              cx.timer.after(260, () => {
                if (!shared("ports.cardHovered") && !shared("ports.buttonHovered")) this.closePopup();
              });
            }
          })
          .on_mouse_move((e) => { this.cardRect = e.bounds; })
          .child(div().w(SIZE.width).h(popupHeight(d)).child(this.renderPopup(cx)))));
  }

  renderPopup(cx) {
    const t = theme();
    const d = data();
    const groups = groupsOf(d);
    const empty = !groups.length && !d.external.length;
    return panel(t, { id: "ports-popup" })
      .child(header(t, { icon: PLUG, title: "Ports", subtitle: `${countOf(d)} in spaces · ${d.external.filter((p) => !isForward(p)).length} other · ${d.external.filter(isForward).length} forwarded` }))
      .child(v_flex().id("ports-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(empty, (el) => el.child(emptyState(t, { icon: PLUG, title: "No listening ports", hint: "Servers you start in a space show here." })))
        .children(groups.flatMap((g) => [this.spaceCaption(g, t), ...g.ports.map((p) => this.portRow(p, t))]))
        .children(this.foldedGroup(t, "external", "Other processes", d.external.filter((p) => !isForward(p)), this.showExternal, (v) => { this.showExternal = v; }))
        .children(this.foldedGroup(t, "forwarded", "Forwarded by ssh", d.external.filter(isForward), this.showForwarded, (v) => { this.showForwarded = v; })));
  }

  // A folded caption with a count, and its rows once opened; nothing when the group is empty.
  foldedGroup(t, id, title, list, open, set) {
    if (!list.length) return [];
    return [
      caption(t, `${open ? "▾" : "▸"} ${title}`, list.length, { id: `group-${id}` })
        .h(SIZE.group).cursor_pointer().hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { set(!open); cx.notify(); }),
      ...(open ? list.map((p) => this.portRow(p, t, true)) : []),
    ];
  }

  spaceCaption({ space, ports }, t) {
    return caption(t, space.name, ports.length, { id: `group-${space.id}` })
      .h(SIZE.group).cursor_pointer().hover((s) => s.bg(t.hover)).tooltip("Go to this space")
      .on_click(() => { run("space.select", { id: space.id }); this.closePopup(); });
  }

  // `named`: the process name shows only for "other processes", where it is the one clue to what listens.
  portRow(p, t, named = false) {
    const where = p.machine ?? "local";
    // Remote ports too: the user mirrors server ports onto this PC, so localhost reaches them.
    const url = `http://localhost:${p.port}`;
    return cardRow(t, `port-${where}-${p.pid}-${p.port}`).h(SIZE.row - 6)
      .child(div().w(52).flex_none().font_family(mono()).font_bold().child(String(p.port)))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .when(named, (el) => el.child(div().truncate().child(p.name)))
        .child(div().truncate().text_size(named ? 11 : 12.5).text_color(named ? t.muted : t.foreground).child(p.machine ? `${p.bind} on ${p.machine}` : p.bind)))
      .child(h_flex().gap(2).items_center()
        .child(iconButton(t, `open-${where}-${p.port}`, EXTERNAL, "Open in browser", (cx) => cx.open_url(url)))
        .child(iconButton(t, `stop-${where}-${p.pid}-${p.port}`, STOP, `Stop ${p.name} (PID ${p.pid})`, () => this.stop(p), { color: t.ansi1 })));
  }

  // SIGTERM on the machine it runs on, then drop it from the shared list at once; the next scan is the truth.
  stop(p) {
    const on = p.machine ?? null;
    (p.win ? exec("taskkill", ["/PID", String(p.pid), "/F"], { on }) : exec("kill", [String(p.pid)], { on })).catch(() => null);
    const d = data();
    const drop = (l) => l.filter((x) => x.pid !== p.pid || (x.machine ?? null) !== on);
    const bySpace = Object.fromEntries(Object.entries(d.bySpace).map(([k, l]) => [k, drop(l)]).filter(([, l]) => l.length));
    setShared("ports.live", { bySpace, external: drop(d.external) });
  }
}
