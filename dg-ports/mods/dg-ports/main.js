// dg-ports: a plug button for the status row (scans the listening ports of this computer and of each machine
// with spaces, publishes shared "ports.live") and, with props.view "popup", the list it opens.
// Adapted from VladTemp27/herdr-mods live-ports (Apache License 2.0, see NOTICE): the button, the popup
// anchoring and the Stop logic follow its main.js; the popup is rebuilt on look.js.
import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { spaces, panes, machines, theme, run, props, exec, shared, setShared, settings, window, openOverlay, closeOverlay, checking, appHome, readTextFile } from "herdr";
import { panel, header, caption, cardRow, iconButton, emptyState, style } from "./look.js";
import { scanMachine, spaceOwners } from "./scan.js";
import { portsSettings, parsePortsSettings } from "./settings.js";

const PLUG = "mods/dg-ports/plug.svg";
const EXTERNAL = "mods/dg-ports/external.svg";
const STOP = "mods/dg-ports/stop.svg";
const EMPTY = { bySpace: {}, external: [] };
// Fixed heights let the button place the popup exactly above itself (a card row is 48 + 2 x 3 margin).
const SIZE = { width: 380, group: 30, row: 54, empty: 132, max: 440 };

const mono = () => settings().font_family ?? "JetBrains Mono";
const data = () => shared("ports.live") ?? EMPTY;
const groupsOf = (d) => spaces().filter((s) => d.bySpace[s.id]?.length).map((s) => ({ space: s, ports: d.bySpace[s.id] }));
const countOf = (d) => Object.values(d.bySpace).reduce((n, l) => n + l.length, 0);

function popupHeight(d) {
  const groups = groupsOf(d);
  const body = groups.reduce((h, g) => h + SIZE.group + g.ports.length * SIZE.row, 0)
    + (d.external.length ? SIZE.group : 0) + (!groups.length && !d.external.length ? SIZE.empty : 0);
  return style().headerH + 2 + Math.min(SIZE.max, body);
}

export default class Ports extends View {
  init(_props, cx) {
    this.popup = props()?.view === "popup";
    this.showExternal = false;
    if (this.popup) return;
    this.fileRaw = null;
    this.last = 0;
    this.ctx = { cwdCache: new Map(), rootCache: new Map() };
    cx.spawn(async (cx) => {
      const text = await readTextFile(`${appHome()}/data/dg-ports/settings.json`).catch(() => null);
      this.fileRaw = parsePortsSettings(text);
      cx.notify();
    });
    cx.timer.every(1000, (cx) => this.tick(cx));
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
    return { bySpace, external };
  }

  closePopup() {
    if (!this.overlay) return;
    try { closeOverlay(this.overlay); } catch { /* already closed */ }
    this.overlay = null;
  }

  render(cx) {
    return this.popup ? this.renderPopup(cx) : this.renderButton(cx);
  }

  renderButton(cx) {
    const t = theme();
    if (!this.config().enabled) return div().size_full().bg(t.chrome).border_t(1).border_color(t.border);
    const d = data();
    const count = countOf(d);
    this.viewport = globalThis.window?.viewport_size?.();
    return h_flex().id("ports-button").size_full().justify_center().items_center().gap(6)
      .bg(t.chrome).border_t(1).border_color(t.border)
      .text_size(11.8).text_color(t.muted)
      .cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground))
      .tooltip(`${count} in spaces · ${d.external.length} other`)
      .on_mouse_move((e) => { this.anchor = e.bounds; })
      .on_mouse_down("left", (e) => { this.anchor = e.bounds ?? this.anchor; })
      .on_click(() => this.open())
      .child(svg(PLUG).size(13).flex_none())
      .child(String(count));
  }

  // Bottom edge 6 px above the button, right edges aligned.
  open() {
    const height = popupHeight(data());
    const zoom = settings().zoom ?? 1;
    const v = this.viewport;
    const b = this.anchor ?? (v && { x: v.width - 40, y: v.height - 24, width: 32, height: 20 });
    const at = b ? { x: Math.max(8, b.x + b.width - SIZE.width * zoom), y: Math.max(8, b.y - height * zoom - 6) } : "pointer";
    this.overlay = openOverlay({ mod: "dg-ports", kind: "popup", at, props: { view: "popup", height }, width: SIZE.width, height });
  }

  renderPopup(cx) {
    const t = theme();
    const d = data();
    const groups = groupsOf(d);
    const empty = !groups.length && !d.external.length;
    return panel(t, { id: "ports-popup" })
      .child(header(t, { icon: PLUG, title: "Ports", subtitle: `${countOf(d)} in spaces · ${d.external.length} other` }))
      .child(v_flex().id("ports-list").flex_1().min_h(0).overflow_y_scrollbar()
        .when(empty, (el) => el.child(emptyState(t, { icon: PLUG, title: "No listening ports", hint: "Servers you start in a space show here." })))
        .children(groups.flatMap((g) => [this.spaceCaption(g, t), ...g.ports.map((p) => this.portRow(p, t))]))
        .when(d.external.length > 0, (el) => el
          .child(caption(t, `${this.showExternal ? "▾" : "▸"} Other processes`, d.external.length, { id: "group-external" })
            .h(SIZE.group).cursor_pointer().hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { this.showExternal = !this.showExternal; cx.notify(); }))
          .when(this.showExternal, (el) => el.children(d.external.map((p) => this.portRow(p, t))))));
  }

  spaceCaption({ space, ports }, t) {
    return caption(t, space.name, ports.length, { id: `group-${space.id}` })
      .h(SIZE.group).cursor_pointer().hover((s) => s.bg(t.hover)).tooltip("Go to this space")
      .on_click(() => { run("space.select", { id: space.id }); closeOverlay(props().overlay); });
  }

  portRow(p, t) {
    const where = p.machine ?? "local";
    const url = p.reachable === false ? null : `http://localhost:${p.port}`;
    return cardRow(t, `port-${where}-${p.pid}-${p.port}`).h(SIZE.row - 6)
      .child(div().w(52).flex_none().font_family(mono()).font_bold().child(String(p.port)))
      .child(v_flex().flex_1().min_w(0).gap(2)
        .child(div().truncate().child(p.name))
        .child(div().truncate().text_size(11).text_color(t.muted).child(p.machine ? `${p.bind} on ${p.machine}` : p.bind)))
      .child(h_flex().gap(2).items_center()
        .when(Boolean(url), (el) => el.child(iconButton(t, `open-${where}-${p.port}`, EXTERNAL, "Open in browser", (cx) => cx.open_url(url))))
        .child(iconButton(t, `stop-${where}-${p.pid}-${p.port}`, STOP, `Stop ${p.name} (PID ${p.pid})`, () => this.stop(p), { color: t.ansi1 })));
  }

  // SIGTERM on the machine it runs on, then drop it from the shared list at once; the next scan is the truth.
  stop(p) {
    const on = p.machine ?? null;
    exec("kill", [String(p.pid)], { on }).catch(() => null);
    const d = data();
    const drop = (l) => l.filter((x) => x.pid !== p.pid || (x.machine ?? null) !== on);
    const bySpace = Object.fromEntries(Object.entries(d.bySpace).map(([k, l]) => [k, drop(l)]).filter(([, l]) => l.length));
    setShared("ports.live", { bySpace, external: drop(d.external) });
  }
}
