// Adapted from herdr-powertools (github.com/stefanoginella/herdr-powertools, packages/git-panel, Apache-2.0, Copyright 2026 Stefano Ginella); changed: draws history.js's flat item list (commit rows plus inline message and file rows) in a virtual list with a clamped 6-column lane cell, lane lines through the detail rows, and a 1px-div fallback when window.paint_path is unavailable; no pane, menus, check marks or stash rows.
// The history list of dg-changes: draws what history.js's items(h) describes.
//
// Entry point (the only export), called from main.js's render while the mode is History:
//
//   historyBody({ h, t, scroll, activeKey, onClick }) -> gpui element (flex_1, min_h 0)
//
//   h          the history state (history.js newHistory()), read only. items(h) is called once per
//              render, here.
//   t          the theme object (theme() from "herdr").
//   scroll     a VirtualListScrollHandle owned by main.js (created once, in init()). Its
//              viewport_size().width pins every row to the list's width, so subjects truncate.
//   activeKey  key of the `file` item to highlight (f:<sha>:<n>), or null.
//   onClick    onClick(key) is called from the list's on_item_click for every key (commit sha,
//              "work", "m:<sha>", "f:<sha>:<n>", "x:<sha>", "more"). The renderer holds no
//              handlers (they throw there). The list id is `changes-history-${h.version}`: the
//              caller must ignore a key that was drawn under an older version (history.js
//              resolve() also returns null for a key it no longer knows).
//
// With no commits it returns a text: "No commits yet" once a read found none (h.empty), else
// "Reading the repository…".
//
// Lane lines are drawn with window.paint_path (the global `window`, not herdr's) when it is
// there; else, or if building or painting a path throws, each segment is a 1px absolutely
// positioned div (a curve becomes a horizontal and a vertical bar).

import { div, PathBuilder } from "gpui-kit";
import { h_flex, v_flex, v_virtual_list, Scrollbar } from "gpui-base";
import { ago, initials, hash, when } from "./git-log.js";
import { items, ROW } from "./history.js";
import { WC, statusLetter, emptyState } from "./look.js";

// The lane cell: the room left of the first column, a column's width, and the most columns
// drawn (a wider history is drawn with its last columns on top of each other).
const PAD = 9, LANE = 12, LANES = 6;
const AVATAR = 16, AGO = 28, LINE = 1.5;

// ---- lane lines

const paths = new Map();
let paintBroken = false;

const painter = () => (!paintBroken && typeof window !== "undefined" && typeof window?.paint_path === "function" ? window : null);

// One line of the graph as a shape, made once and kept: the same few shapes make every row.
function shape(x1, y1, x2, y2, loose) {
  const id = `${x1},${y1},${x2},${y2},${loose}`;
  let p = paths.get(id);
  if (!p) {
    const b = PathBuilder.stroke(LINE).move_to(x1, y1);
    if (x1 === x2) b.line_to(x2, y2);
    // Into a commit from above, the line leaves straight down and arrives level; out of
    // one to below, it leaves level and arrives straight down.
    else if (y1 === 0) b.cubic_bezier_to(x2, y2, x1, y2 * 0.7, x1, y2);
    else b.cubic_bezier_to(x2, y2, x2, y1, x2, y1 + (y2 - y1) * 0.3);
    if (loose) b.dash_array([2, 2]);
    p = b.build();
    if (paths.size > 4000) paths.clear();
    paths.set(id, p);
  }
  return p;
}

// The fallback: 1px bars. A curve is a bar along one axis and a bar along the other.
function bars(x1, y1, x2, y2, loose, color) {
  const bar = (x, y, w, h) => div().absolute().left(x).top(y).w(w).h(h).bg(color).when(loose, (e) => e.opacity(0.5));
  const vertical = (x, a, b) => bar(x - 0.5, Math.min(a, b), 1, Math.abs(b - a) + 0.5);
  const horizontal = (y, a, b) => bar(Math.min(a, b), y - 0.5, Math.abs(b - a) + 0.5, 1);
  if (x1 === x2) return [vertical(x1, y1, y2)];
  if (y1 === 0) return [vertical(x1, y1, y2), horizontal(y2, x1, x2)];
  return [horizontal(y1, x1, x2), vertical(x2, y1, y2)];
}

// The elements of one line, in the cell's own coordinates.
function line(x1, y1, x2, y2, loose, color) {
  const w = painter();
  if (w) {
    try {
      return [w.paint_path(shape(x1, y1, x2, y2, loose ? 1 : 0), color).absolute().top(0).left(0).size_full()];
    } catch {
      paintBroken = true;
    }
  }
  return bars(x1, y1, x2, y2, loose, color);
}

const palette = (t) => [t.ansi4, t.ansi5, t.ansi2, t.ansi3, t.ansi6, t.ansi1, t.ansi12, t.ansi13];
const laneColor = (t, n) => { const p = palette(t); return p[n % p.length]; };
const laneX = (lane) => PAD + Math.min(lane, LANES - 1) * LANE;
const cellWidth = (width) => PAD * 2 + (Math.max(1, Math.min(width, LANES)) - 1) * LANE;

// The graph cell of a commit or work row: its lines, then its mark.
function cell(row, it, t, width, head) {
  const color = laneColor(t, row.color), cx = laneX(row.lane), ys = [0, ROW / 2, ROW];
  const el = div().relative().w(cellWidth(width)).h(ROW).flex_none();
  for (const [a, ay, b, by, c, loose] of row.lines) for (const e of line(laneX(a), ys[ay], laneX(b), ys[by], loose, laneColor(t, c))) el.child(e);
  // HEAD is a ring; what is not committed, and a merge, are hollow; the rest are dots.
  if (head) el.child(div().absolute().left(cx - 5).top(ROW / 2 - 5).w(10).h(10).rounded(5).bg(t.background).border(2).border_color(color));
  else if (it.kind === "work" || it.merge) el.child(div().absolute().left(cx - 4).top(ROW / 2 - 4).w(8).h(8).rounded(4).bg(t.background).border(1.5).border_color(color));
  else el.child(div().absolute().left(cx - 3.5).top(ROW / 2 - 3.5).w(7).h(7).rounded(3.5).bg(color));
  return el;
}

// The cell of a detail row: the lanes going on below its commit, straight through.
function through(it, t, width) {
  const el = div().relative().w(cellWidth(width)).h(it.size).flex_none();
  for (const { lane, color } of it.through ?? []) for (const e of line(laneX(lane), 0, laneX(lane), it.size, false, laneColor(t, color))) el.child(e);
  return el;
}

// ---- rows

const tint = (c, t) => (/^#[0-9a-f]{6}$/i.test(String(c)) ? c + "30" : t.border);

// Whose commit a row is: the author's initials in a circle, always the same colour for a name.
function author(name, t) {
  const p = [t.ansi4, t.ansi2, t.ansi5, t.ansi3, t.ansi6, t.ansi1, t.ansi12, t.ansi10, t.ansi13, t.ansi11, t.ansi14, t.ansi9];
  const color = p[Math.abs(Number(hash(String(name ?? "")))) % p.length];
  return div().flex_none().w(AVATAR).h(AVATAR).rounded(AVATAR / 2).bg(tint(color, t)).flex().items_center().justify_center()
    .text_size(8.5).font_semibold().text_color(color).child(initials(name));
}

function pill(p, t, color) {
  const el = h_flex().flex_shrink(1).min_w(28).max_w(104).h(17).px(5).items_center().rounded(4).text_size(10.5);
  if (p.kind === "tag") el.border_1().border_color(t.border).text_color(t.muted);
  else if (p.current) el.bg(color).text_color(t.background).font_semibold();
  else if (p.kind === "detached") el.border_1().border_color(color).text_color(t.foreground);
  else el.border_1().border_color(t.border).text_color(t.muted);
  return el.child(div().min_w(0).truncate().child(p.name));
}

// Rows are pinned to the list's width so the subject and the labels shrink around the lanes.
const frame = (wide, height) => h_flex().w(wide > 0 ? wide : "auto").max_w_full().min_w(0).overflow_hidden().h(height).flex_none();

// A detail row of the open commit: a faint background, then (after the lane lines) a 2px bar in the
// commit's lane colour and a little indent. Same height as before: nothing here adds to it.
const group = (el, it, t, width) => el.bg(t.raised).child(through(it, t, width))
  .child(div().flex_none().w(2).h(it.size).bg(it.color != null ? laneColor(t, it.color) : t.accent).mr(4));

function commitRow(it, t, wide, width) {
  const el = frame(wide, ROW).pr(10).gap(6).items_center().cursor_pointer().when(it.open, (e) => e.bg(t.selected)).hover((e) => e.bg(t.hover)).child(cell(it.row, it, t, width, it.current));
  const pills = it.pills ?? [];
  if (pills.length) {
    el.child(h_flex().flex_shrink(1).min_w(0).max_w("45%").gap(4).items_center().overflow_hidden()
      .children(pills.slice(0, 2).map((p) => pill(p, t, laneColor(t, it.row.color))))
      .when(pills.length > 2, (e) => e.child(div().flex_none().text_size(10.5).text_color(t.dim).child(`+${pills.length - 2}`))));
  }
  return el
    .child(div().flex_1().min_w(0).truncate().text_color(it.merge ? t.muted : t.foreground).when(it.open, (e) => e.font_semibold()).child(it.subject))
    .child(author(it.author, t))
    .child(div().flex_none().min_w(AGO).flex().justify_end().text_size(10.5).text_color(t.dim).child(ago(it.time)));
}

function workRow(it, t, wide, width) {
  return frame(wide, ROW).pr(10).gap(6).items_center().cursor_pointer().hover((e) => e.bg(t.hover)).child(cell(it.row, it, t, width, false))
    .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(`Uncommitted changes (${it.count})`));
}

function msgRow(it, t, wide, width) {
  const body = it.error ? [div().h(17).truncate().text_color(t.ansi1).child(it.error)]
    : it.loading ? [div().h(17).text_color(t.dim).child("Loading…")]
    : it.lines.map((l, i) => div().h(17).flex_none().truncate().text_color(t.foreground).child(it.truncated && i === it.lines.length - 1 ? `${l}…` : l));
  return group(frame(wide, it.size).items_start().pr(10).gap(4), it, t, width)
    .child(v_flex().flex_1().min_w(0).py(5).text_size(12).children(body)
      .child(div().h(17).flex_none().truncate().text_size(10.5).text_color(t.dim).child([it.author, when(it.time), it.sha.slice(0, 7)].filter(Boolean).join(" · "))));
}

// Looks like a row of the Changes list (main.js): status letter, dim directory and name, +N/−N.
function fileRow(it, t, wide, width, active) {
  const parts = it.path.split("/"), name = parts.pop();
  return group(frame(wide, it.size).pr(10).gap(8).items_center().cursor_pointer(), it, t, width).when(active, (e) => e.bg(t.selected)).hover((e) => e.bg(t.hover))
    .child(statusLetter(t, it.mark, it.mark === "A" ? t.ansi2 : it.mark === "D" || it.mark === "U" ? t.ansi1 : t.blocked))
    .child(h_flex().flex_1().min_w(0).text_size(12)
      .child(div().text_color(t.dim).truncate().child(parts.length ? parts.join("/") + "/" : ""))
      .child(div().max_w(260).min_w(0).truncate().child(name)))
    .when(it.binary, (e) => e.child(div().flex_none().text_size(11).text_color(t.dim).child("bin")))
    .when(!it.binary && it.add > 0, (e) => e.child(div().flex_none().text_size(11).text_color(t.ansi2).child(`+${it.add}`)))
    .when(!it.binary && it.del > 0, (e) => e.child(div().flex_none().text_size(11).text_color(t.ansi1).child(`−${it.del}`)));
}

function moreFilesRow(it, t, wide, width) {
  return group(frame(wide, it.size).pr(10).gap(8).items_center(), it, t, width)
    .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(`${it.hidden} more files`));
}

function moreRow(it, t, wide) {
  return frame(wide, it.size).px(10).items_center().cursor_pointer().hover((e) => e.bg(t.hover)).text_size(11.5).text_color(t.accent).child("Load more");
}

function viewportWidth(scroll) {
  try { return Number(scroll?.viewport_size?.().width) || 0; } catch { return 0; }
}

export function historyBody({ h, t, scroll, activeKey = null, onClick }) {
  if (!h.commits.length) return h.empty ? div().flex_1().min_h(0).child(emptyState(t, { icon: WC + "git-branch.svg", title: "No commits yet" })) : div().flex_1().min_h(0).p(14).text_color(t.dim).child("Reading the repository…");
  const { keys, sizes, list, width } = items(h);
  const wide = viewportWidth(scroll), id = `changes-history-${h.version}`;
  const draw = (it) => {
    switch (it.kind) {
      case "commit": return commitRow(it, t, wide, width);
      case "work": return workRow(it, t, wide, width);
      case "msg": return msgRow(it, t, wide, width);
      case "file": return fileRow(it, t, wide, width, it.key === activeKey);
      case "more-files": return moreFilesRow(it, t, wide, width);
      default: return moreRow(it, t, wide);
    }
  };
  return div().flex_1().min_h(0).relative()
    .child(v_virtual_list(id, list.length, sizes, (i) => keys[i], (range) => {
      const out = [];
      for (let i = range.start; i < Math.min(list.length, range.end); i++) out.push(draw(list[i]));
      return out;
    }).track_scroll(scroll).on_item_click((key) => onClick?.(key)).size_full())
    .child(Scrollbar.vertical(id).viewport_from_layout().absolute().inset_0());
}
