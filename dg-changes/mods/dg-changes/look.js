// look.js: the panel look the Tasks list got in commit 8799112 (header tile, segmented control, quiet icon buttons,
// tinted chips, card rows, empty states), shared by Explorer (dg-changes), Skills (dg-skills), Inbox (dg-inbox),
// PRs (dg-prs), Settings (dg-settings) and Spaces (dg-spaces). A mod loads files only from its own folder, so this file is
// copied byte for byte into each of them; dg-changes/tests/look-copies.test.js and the look-copy tests of dg-settings and
// dg-spaces check the copies. Edit the dg-changes copy, then copy it over.
// Every helper takes the theme `t` first and returns an element the caller may keep chaining. No state, no herdr calls.

import { div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";

/** Icons of Herdr's built-in workspace-chrome mod (lucide), e.g. WC + "x.svg". */
export const WC = "mods/workspace-chrome/";

/** A theme hex colour plus a 2-digit alpha ("1a" 10 %, "1f" 12 %, "26" 15 %, "33" 20 %, "4d" 30 %); other colours pass through. */
export const tint = (c, a = "1f") => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? c + a : c);

// An icon ending in .svg is drawn as an svg; anything else (↻, ↩) as a text glyph of about the same size.
const glyph = (icon, size, color, spin = 0) => {
  if (!String(icon).endsWith(".svg")) return div().flex_none().text_size(size + 1).text_color(color).child(String(icon));
  const el = svg(icon).size(size).flex_none().text_color(color);
  return spin > 0 ? el.spin(spin) : el;
};

/** A rounded square tinted with `color`, the icon centred in `color`. Header 26/14, row 28/14, empty state 36/18. */
export function tile(t, icon, color = t.accent, size = 28, iconSize = 14) {
  return div().size(size).flex_none().flex().items_center().justify_center().rounded(size >= 36 ? 10 : 8).bg(tint(color, "1f"))
    .child(glyph(icon, iconSize, color));
}

/** Panel header, 46 px: tile, title, dim subtitle, then `right` (elements; null entries are skipped). */
export function header(t, { icon, title, subtitle = "", right = [], border = true }) {
  return h_flex().h(46).flex_none().px(14).gap(8).items_center()
    .when(border, (el) => el.border_b(1).border_color(t.border))
    .child(tile(t, icon, t.accent, 26, 14))
    .child(v_flex().flex_1().min_w(0)
      .child(div().truncate().text_size(14).font_semibold().child(title))
      .when(Boolean(subtitle), (el) => el.child(div().truncate().text_size(11).text_color(t.dim).child(subtitle))))
    .children(right.filter(Boolean));
}

/** Quiet square icon button: no border, hover background, a hover label. `disabled`: dimmed and the click does nothing. `spin` (ms): an svg icon turns once every `spin` ms (a spinner). */
export function iconButton(t, id, icon, tip, onClick, { color = null, disabled = false, size = 24, spin = 0 } = {}) {
  return div().id(id).tooltip(tip).size(size).flex_none().flex().items_center().justify_center().rounded(6)
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .when(!disabled, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
    .child(glyph(icon, 13, disabled ? t.dim : color ?? t.muted, spin));
}

/**
 * One framed row of options, the chosen one raised. options: [{ value, label, id?, count?, tip?, dot?, menu? }]; an
 * option's id defaults to `${id}-${value}`. `dot`: a colour, drawn as a 5 px dot after the label (an alert). `menu(cx)`:
 * called on a right-click of that option. Every option keeps a 1 px border and one weight, so switching moves nothing.
 * The row never wraps; it overflows only if the labels are too wide.
 */
export function segmented(t, id, options, value, pick) {
  return h_flex().flex_none().p(3).gap(2).rounded(8).bg(t.background).border_1().border_color(t.border)
    .children(options.map((o) => {
      const on = o.value === value;
      return h_flex().id(o.id ?? `${id}-${o.value}`).h(24).px(9).gap(5).items_center().rounded(6).text_size(11.5).font_medium().cursor_pointer()
        .border_1().border_color(on ? t.input : t.background).bg(on ? t.raised : t.background).text_color(on ? t.foreground : t.muted)
        .hover((s) => s.bg(on ? t.raised : t.hover).text_color(t.foreground))
        .when(Boolean(o.tip), (el) => el.tooltip(o.tip))
        .on_click((_e, cx) => pick(o.value, cx))
        .child(String(o.label))
        .when(o.count > 0, (el) => el.child(div().text_size(10.5).text_color(t.dim).child(String(o.count))))
        .when(Boolean(o.dot), (el) => el.child(div().size(5).flex_none().rounded(3).bg(o.dot)))
        .when(typeof o.menu === "function", (el) => el.on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); o.menu(cx); }));
    }));
}

/** A small filter chip, 22 px; the chosen one has an accent border. The click does not reach the row under it. */
export function pill(t, id, label, on, onClick, tip = null) {
  return h_flex().id(id).h(22).px(8).flex_none().items_center().rounded(6).text_size(11.5).cursor_pointer()
    .bg(on ? t.selected : t.raised).text_color(on ? t.foreground : t.muted)
    .border_1().border_color(on ? t.accent : t.border)
    .hover((s) => s.bg(t.hover).text_color(t.foreground))
    .when(Boolean(tip), (el) => el.tooltip(tip))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
    .child(String(label));
}

/** A small framed meta chip, 18 px: an optional 10 px icon and a short text. */
export function meta(t, icon, text) {
  return h_flex().h(18).px(6).gap(4).flex_none().max_w(200).items_center().rounded(5).bg(t.background).border_1().border_color(t.border)
    .text_size(10.5).text_color(t.muted)
    .when(Boolean(icon), (el) => el.child(glyph(icon, 10, t.dim)))
    .child(div().truncate().child(String(text)));
}

/** A tinted status chip, 16 px: text in `color` on a 15 % tint of it. */
export function tag(t, text, color = t.muted) {
  return h_flex().h(16).px(6).flex_none().items_center().rounded(4).bg(tint(color, "26")).text_color(color)
    .text_size(10.5).font_medium().child(String(text));
}

/** A 16 px tinted square holding one git status letter (M, A, D, U). */
export function statusLetter(t, text, color = t.muted) {
  return div().size(16).flex_none().flex().items_center().justify_center().rounded(4).bg(tint(color, "26"))
    .text_color(color).text_size(10).font_semibold().child(String(text));
}

/** A list caption: small dim capitals, a count chip when count > 0, then `right` pushed to the end. */
export function caption(t, label, count = 0, { right = [], px = 14, id = null } = {}) {
  return (id ? h_flex().id(id) : h_flex()).flex_none().px(px).pt(12).pb(4).gap(6).items_center()
    .text_size(11).font_semibold().text_color(t.dim)
    .child(label)
    .when(count > 0, (el) => el.child(div().px(5).rounded(4).bg(t.raised).child(String(count))))
    .when(right.some(Boolean), (el) => el.child(div().flex_1()).children(right.filter(Boolean)));
}

/** Centred empty state: a 36 px tile, a title, a dim hint and an optional action element. */
export function emptyState(t, { icon, title, hint = "", color = t.accent, action = null }) {
  return v_flex().flex_none().w_full().px(14).py(22).gap(8).items_center()
    .child(tile(t, icon, color, 36, 18))
    .child(div().max_w(280).text_size(13).font_semibold().text_center().child(title))
    .when(Boolean(hint), (el) => el.child(div().max_w(280).text_size(12).text_color(t.dim).text_center().child(hint)))
    .when(Boolean(action), (el) => el.child(action));
}

/**
 * A text button, 26 px. kind: "plain" | "primary" | "accent" | "danger". `off`: same size, dimmed, the click does
 * nothing. `wide`: full width, label at the left, grows for wrapped text (answer options).
 */
export function button(t, id, label, onClick, { kind = "plain", icon = null, tip = null, off = false, h = 26, wide = false } = {}) {
  const primary = kind === "primary", accent = kind === "accent";
  const fg = primary ? t.solid_foreground : accent ? t.accent : kind === "danger" ? t.ansi1 : t.foreground;
  const base = h_flex().id(id).px(9).gap(6).flex_none().items_center().rounded(7).text_size(12).font_medium().text_color(fg)
    .bg(primary ? t.solid : accent ? tint(t.accent, "1a") : t.raised)
    .border_1().border_color(primary ? t.solid : accent ? tint(t.accent, "4d") : t.border);
  return (wide ? base.w_full().min_h(h).py(4).justify_start() : base.h(h).justify_center())
    .when(Boolean(tip), (el) => el.tooltip(tip))
    .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
    .when(off, (el) => el.opacity(0.45))
    .when(!off, (el) => el.cursor_pointer().hover((s) => s.opacity(0.85)).on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); }))
    .when(Boolean(icon), (el) => el.child(glyph(icon, 12, fg)))
    .child(wide ? div().flex_1().min_w(0).child(label) : label);
}

/** A card: 9 px radius, surface background. A row (items centred) by default, `col` for a column; `hover`: the border darkens. */
export function cardRow(t, id, { col = false, hover = true } = {}) {
  return (col ? v_flex().id(id).gap(6) : h_flex().id(id).gap(10).items_center())
    .flex_none().mx(8).my(3).px(10).py(8).rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised)
    .when(hover, (el) => el.hover((s) => s.border_color(t.input)));
}

/** The frame of a one-line field, 28 px, with an optional leading icon; add the Input as its child. */
export function field(t, icon = null, { focus = false } = {}) {
  return h_flex().h(28).px(8).gap(6).items_center().rounded(7).border_1().border_color(focus ? t.accent : t.input).bg(t.background)
    .when(Boolean(icon), (el) => el.child(glyph(icon, 13, t.dim)));
}
