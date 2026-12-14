// Partly adapted from herdr-powertools (github.com/stefanoginella/herdr-powertools, packages/agent-usage, Apache-2.0, Copyright 2026 Stefano Ginella): area() and the track hatch; changed: percent coordinates, shapes kept per data object in a WeakMap, no nights, dry stretch, burst line or hover.
// charts.js: drawing pieces of the Usage page (main.js): colors, the window track, axis labels, the area chart, curve and day
// columns, the share bar, the Coverage grid and a 4-per-row layout. Decision 11 of docs/tasks/plan-usage-all-agents.md.
// No data logic here: main.js computes the values (windows.js, coverage.js, ledger.js) and passes them in.

import { div, PathBuilder, Background } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { NOT_LOCAL } from "./windows.js";

export const PROVIDER_ORDER = ["claude", "codex", "opencode", "antigravity"];
// Hues kept away from the provider colors (orange, blue, green, purple) so a space is never mistaken for an agent.
export const SPACE_PALETTE = ["#4f8cf0", "#e0b040", "#2fb8a3", "#d9609a", "#9bc53d", "#46c2e0", "#a3764f", "#c9c9d6"];
const INK = "#0b0e13"; // text on a colored track segment
const H_MS = 3600000;
const DAY_MS = 24 * H_MS;
const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const p2 = (n) => String(n).padStart(2, "0");
export const hhmm = (d) => `${p2(d.getHours())}:${p2(d.getMinutes())}`;
export const dayTime = (ms) => { const d = new Date(ms); return `${DOW[d.getDay()]} ${hhmm(d)}`; };

// Shapes are drawn with window.paint_path (the global `window`) when it is there; else, or if building or painting a shape
// throws, area() draws curve()'s columns and track() a translucent block (the same guard as dg-changes history-view.js).
let paintBroken = false;
const painter = () => (!paintBroken && typeof window !== "undefined" && typeof window?.paint_path === "function" ? window : null);
const pc = (v) => `${v}%`;
const full = (w, path, bg) => w.paint_path(path, bg).absolute().top(0).left(0).size_full();
// The track hatch: one rectangle filling its block, made on first use.
let HATCH = null;
const hatchPath = () => (HATCH ??= PathBuilder.fill().add_polygon([["0%", "0%"], ["100%", "0%"], ["100%", "100%"], ["0%", "100%"]], true).build());

const isMuted = (name) => name === "Other" || name === "other" || name === NOT_LOCAL;

const hashOf = (name) => { let h = 5381; for (let i = 0; i < name.length; i++) h = ((h << 5) + h + name.charCodeAt(i)) >>> 0; return h; };

/** A space -> color function. A name always starts from the same palette slot (a hash of the name), so a project keeps its color
 *  across agents, periods and filters; names on the page that collide step to the next free slot. Other/other and "not in local logs" are t.muted. */
export function spaceColors(t, ranked) {
  const map = new Map();
  const used = new Set();
  const give = (name) => {
    if (isMuted(name) || map.has(name)) return;
    let i = hashOf(name) % SPACE_PALETTE.length;
    for (let n = 0; n < SPACE_PALETTE.length && used.has(i); n++) i = (i + 1) % SPACE_PALETTE.length;
    used.add(i);
    map.set(name, SPACE_PALETTE[i]);
  };
  [...ranked].sort().forEach(give);
  return (name) => { if (isMuted(name)) return t.muted; give(name); return map.get(name); };
}

/** dry t.ansi1, tight t.blocked, ok t.ansi2; unknown and stale t.dim. */
export function verdictColor(t, v) {
  return v === "dry" ? t.ansi1 : v === "tight" ? t.blocked : v === "ok" ? t.ansi2 : t.dim;
}

export const square = (color, size = 9, radius = 3) => div().flex_none().size(size).rounded(radius).bg(color);
export const dot = (color, size = 7) => div().flex_none().size(size).rounded_full().bg(color);

/** Items in rows of 4 equal columns (the last row padded so widths stay equal). */
export function grid4(items, gap = 10) {
  const rows = [];
  for (let i = 0; i < items.length; i += 4) {
    const row = items.slice(i, i + 4).map((el) => el.flex_1().min_w(0));
    while (row.length < 4) row.push(div().flex_1().min_w(0));
    rows.push(h_flex().gap(gap).items_start().children(row));
  }
  return v_flex().gap(gap).children(rows);
}

/**
 * The 16 px window track: segments [{text, pct, color}] (pct of the track, text may be empty), the projection
 * {from, to, color} (percent, or null; hatched in its color, a translucent block without a painter) and the white tick
 * at nowFrac (0..1).
 */
export function track(t, segments, proj, nowFrac) {
  const el = h_flex().relative().h(16).w_full().rounded(4).bg(t.raised).overflow_hidden();
  for (const s of segments) {
    if (!(s.pct > 0)) continue;
    el.child(h_flex().h_full().flex_none().w(`${s.pct}%`).items_center().overflow_hidden().whitespace_nowrap()
      .bg(s.color).border_r(1).border_color(INK).text_size(10).text_color(INK)
      .when(Boolean(s.text), (e) => e.px(5).child(s.text)));
  }
  if (proj && proj.to > proj.from) {
    const block = div().relative().h_full().flex_none().w(`${proj.to - proj.from}%`);
    const w = painter();
    let hatched = false;
    if (w) {
      try {
        block.child(full(w, hatchPath(), Background.pattern_slash(proj.color, 1.5, 6).opacity(0.75)));
        hatched = true;
      } catch { paintBroken = true; }
    }
    el.child(hatched ? block : block.bg(proj.color).opacity(0.35));
  }
  return el.child(div().absolute().top(0).h_full().w(2).left(`${Math.max(0, Math.min(1, nowFrac)) * 100}%`).bg("#ffffff"));
}

/** Labels under a window: 7 weekdays for a week, 5 hours under a day, week starts for a month. [{text, frac, now}]. */
export function windowTicks(w, now) {
  const len = w.end - w.start;
  let step;
  let fmt;
  if (len >= 20 * DAY_MS) { step = 7 * DAY_MS; fmt = (d) => `${d.getDate()} ${MON[d.getMonth()]}`; }
  else if (len >= DAY_MS) { step = DAY_MS; fmt = (d) => DOW[d.getDay()]; }
  else { step = len / 5; fmt = hhmm; }
  const out = [];
  for (let i = 0, at = w.start; at < w.end - 1 && i < 40; i++, at = w.start + i * step) {
    out.push({ text: fmt(new Date(at)), frac: (at - w.start) / len, span: step / len, now: now >= at && now < at + step });
  }
  return out;
}

/** Round a chart maximum up to 1, 2, 2.5, 5 or 10 times a power of ten, so the axis labels read as round numbers. */
export function niceMax(v) {
  if (!(v > 0)) return 1;
  const pow = 10 ** Math.floor(Math.log10(v));
  const m = v / pow;
  return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * pow;
}

/** Labels under a chart. A tick with a span is centred in its slot (a day, an hour block) with a tick mark above it. */
export function axis(t, ticks, size = 10) {
  return div().relative().h(size + 8).w_full()
    .children(ticks.map((k) => {
      const color = k.now ? t.foreground : t.dim;
      if (!k.span) return div().absolute().top(0).left(`${k.frac * 100}%`).whitespace_nowrap().text_size(size).text_color(color).child(k.text);
      return v_flex().absolute().top(0).left(`${k.frac * 100}%`).w(`${k.span * 100}%`).items_center()
        .child(div().w(1).h(3).bg(k.now ? t.foreground : t.border))
        .child(div().whitespace_nowrap().text_size(size).text_color(color).child(k.text));
    }));
}

/** Y labels for a chart of height H, one per entry of [{text, frac}] (frac 0 = bottom, 1 = top), right aligned. */
export function yAxis(t, labels, H = 96, width = 30, size = 9) {
  return div().relative().flex_none().w(width).h(H)
    .children(labels.map((l) => div().absolute().right(0).whitespace_nowrap().text_size(size).text_color(t.dim)
      .top(Math.round((1 - l.frac) * H) - Math.round(size / 2) - 1).child(l.text)));
}

/**
 * A curve from windows.js `cumulative`: one column per entry, past columns stacked per space (bottom = first key),
 * future columns one translucent block of futureColor, a 2 px dim marker at the even-pace height, 50 % and 100 % lines.
 */
export function curve(t, cols, colorOf, futureColor, H = 96) {
  const px = (v) => Math.round((Math.max(0, Math.min(100, v)) * H) / 100);
  const columns = cols.map((c) => {
    const col = v_flex().relative().flex_1().min_w(0).h_full().justify_end();
    if (c.future) {
      col.child(div().w_full().h(px(c.total)).bg(futureColor).opacity(0.35));
    } else {
      const segs = [];
      let acc = 0;
      for (const [name, v] of Object.entries(c.parts ?? {})) {
        const h = px(acc + v) - px(acc);
        acc += v;
        if (h > 0) segs.push(div().w_full().flex_none().h(h).bg(colorOf(name)).opacity(0.85));
      }
      col.children(segs.reverse()); // a v_flex lists top first; the first space sits at the bottom
    }
    return col.child(div().absolute().left(0).w_full().h(2).bottom(Math.max(0, px(c.even) - 1)).bg(t.dim));
  });
  const line = (top) => div().absolute().left(0).w_full().h(1).top(top).bg(t.border);
  return div().relative().h(H).w_full()
    .child(line(0))
    .child(line(Math.round(H / 2)))
    .child(h_flex().absolute().top(0).left(0).size_full().gap(columns.length > 12 ? 1 : 4).items_end().children(columns));
}

// area()'s shapes, made once per outline object (windows.js areaPoints()): a new limit model makes new objects, so old
// shapes go with them. Percent coordinates fit any box width.
const shapes = new WeakMap();
const polyline = (pts, width, dash) => {
  const b = PathBuilder.stroke(width).move_to(pc(pts[0][0]), pc(pts[0][1]));
  for (let i = 1; i < pts.length; i++) b.line_to(pc(pts[i][0]), pc(pts[i][1]));
  if (dash) b.dash_array(dash);
  return b.build();
};
function shapesOf(pts) {
  let s = shapes.get(pts);
  if (!s) {
    s = {
      bands: pts.bands.map((band) => PathBuilder.fill().add_polygon(band.pts.map(([x, y]) => [pc(x), pc(y)]), true).build()),
      even: polyline(pts.even, 1, [3, 3]),
      projection: pts.projection ? polyline(pts.projection, 1.5, [4, 3]) : null,
    };
    shapes.set(pts, s);
  }
  return s;
}

/**
 * The area chart of a limit window: a = {pts (areaPoints()), dayCols (a function returning cumulative()'s per-day
 * columns), w, now, projected, tone, colorOf}. Back to front: every second day shaded, the top and 50 % lines, one
 * filled band per space, the even pace dashed in t.dim, the projection dashed in tone, then "heading for N%" and
 * "even pace". Without a painter (or when painting throws) it is curve() over the per-day columns.
 */
export function area(t, a, H = 96) {
  const w = painter();
  if (w && a.pts) {
    try {
      const s = shapesOf(a.pts);
      const box = div().relative().h(H).w_full();
      windowTicks(a.w, a.now).forEach((k, i) => {
        if (k.span && i % 2 === 1) box.child(div().absolute().top(0).h_full().left(pc(k.frac * 100)).w(pc(k.span * 100)).bg(t.hover).opacity(0.5));
      });
      const gridLine = (top) => div().absolute().left(0).w_full().h(1).top(top).bg(t.border);
      box.child(gridLine(0)).child(gridLine(Math.round(H / 2)));
      a.pts.bands.forEach((band, i) => box.child(full(w, s.bands[i], Background.solid(a.colorOf(band.name)).opacity(0.85))));
      box.child(full(w, s.even, t.dim));
      if (s.projection) box.child(full(w, s.projection, a.tone));
      const label = (text, color) => div().absolute().whitespace_nowrap().text_size(9.5).text_color(color).bg(t.background).px(3).rounded(3).child(text);
      let headTop = null;
      if (s.projection && a.projected != null) {
        const yEnd = a.pts.projection[1][1];
        headTop = Math.max(0, Math.min(H - 12, Math.round((yEnd / 100) * H) - 13));
        box.child(label(`heading for ${Math.round(a.projected)}%`, a.tone).right(0).top(headTop));
      }
      let evenTop = Math.round(0.28 * H) + 2;
      if (headTop != null && Math.abs(headTop - evenTop) < 13) evenTop += 13;
      return box.child(label("even pace", t.muted).left("72%").top(evenTop));
    } catch { paintBroken = true; }
  }
  return curve(t, a.dayCols(), a.colorOf, a.tone, H);
}

/** Day columns: [{id, segs: [{color, frac}] (bottom first, frac of H), tip}]. */
export function columns(t, cols, H = 96) {
  return h_flex().h(H).w_full().gap(3).items_end()
    .children(cols.map((c) => {
      const segs = c.segs.map((s) => ({ ...s, h: Math.round(s.frac * H) })).filter((s) => s.h > 0);
      const col = v_flex().id(c.id).flex_1().min_w(4).rounded(2).overflow_hidden().justify_end().tooltip(c.tip);
      if (!segs.length) return col.h(2).bg(t.raised);
      return col.children(segs.reverse().map((s) => div().w_full().flex_none().h(s.h).bg(s.color)));
    }));
}

/** A 10 px bar split by share: [{color, share}]. */
export function shareBar(t, parts) {
  return h_flex().h(10).w_full().rounded(5).overflow_hidden().bg(t.raised)
    .children(parts.filter((p) => p.share > 0).map((p) => div().h_full().flex_none().w(`${p.share * 100}%`).bg(p.color)));
}

export const legend = (t, items) => h_flex().gap(12).flex_wrap()
  .children(items.map((i) => h_flex().gap(4).items_center().text_size(11).text_color(t.muted).child(square(i.color, 8, 2)).child(i.label)));

const COVERAGE_COLS = ["Agent", "Tokens", "Cost", "Model", "Per session", "Plan limits", "Source"];
const MARK = { full: "✓", partial: "◐", none: "–" };

/** The Coverage grid from coverage.js: ✓ green full, ◐ amber partial and – dim none, each not-full cell with its why. */
export function coverageGrid(t, cov) {
  const color = { full: t.ansi2, partial: t.blocked, none: t.dim };
  const cellEl = (c) => v_flex().gap(1)
    .child(div().text_color(color[c.level] ?? t.dim).child(c.level === "none" ? MARK.none : `${MARK[c.level] ?? ""} ${c.text}`))
    .when(c.level !== "full" && Boolean(c.why), (e) => e.child(div().text_size(10.5).text_color(t.dim).child(c.why)));
  const line = (id, cells, head) => h_flex().id(id).items_start().border_b(1).border_color(t.border)
    .text_size(head ? 11 : 12).text_color(head ? t.dim : t.foreground)
    .child(div().w(120).flex_none().px(8).py(6).child(cells[0]))
    .children(cells.slice(1).map((c) => div().flex_1().min_w(0).px(8).py(6).child(c)));
  return v_flex()
    .child(line("cov-head", COVERAGE_COLS, true))
    .children(cov.rows.map((r) => line(`cov-${r.provider}`, [
      r.label,
      ...["tokens", "cost", "model", "perSession", "limits"].map((k) => cellEl(r.cells[k])),
      div().text_size(11).text_color(t.dim).child(r.source),
    ], false)));
}
