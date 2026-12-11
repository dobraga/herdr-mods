// The Search mode body of dg-changes: the query field, the Aa / ab / .* toggles, a summary line and the results grouped by file.
//
// Entry point (the only export), called from main.js's render while the mode is Search:
//
//   searchBody({ s, t, input, onPick, onToggle, onFold }) -> gpui element (flex_1, min_h 0)
//
//   s         the search state owned by main.js, read only here except `s.reveal` (cleared once the list is scrolled):
//             { query, matchCase, word, regex, busy, error, cursor, folded, rev, scroll, reveal,
//               results: null | { version, params, rows, matchRows, count, files, capped, partial } }
//             rows are { kind: "head", g } (g: { path, matches }) and { kind: "match", g, m }; `cursor` is the index
//             in rows of the selected match (-1 for none); `folded` is a Set of file paths whose matches are hidden;
//             `rev` grows when the visible rows change (it is part of the list id); `scroll` is a VirtualListScrollHandle.
//   t         the theme object (theme() from "herdr").
//   input     the InputState of the query field, drawn with Input.new(input).
//   onPick    onPick(i, version, pin): a match row was clicked (i = index in results.rows).
//   onFold    onFold(path, version): a file row was clicked.
//   onToggle  onToggle(which): "c" case, "w" word, "r" regex.
//   The list renders no handlers (they throw there): rows are told apart by the key `${version}:${i}`, resolved in
//   on_item_click. main.js must ignore a key whose version is not the current one.
//
// The text of a match row is trimmed, cut to a window around the first hit (as the old popup did) and drawn in the
// code font with every hit filled `accent`.

import { div } from "gpui-kit";
import { h_flex, v_flex, v_virtual_list, Input, Scrollbar } from "gpui-base";
import { settings } from "herdr";
import { highlightRanges } from "./search.js";
import { WC, tint, meta, field, emptyState } from "./look.js";

const TOGGLE = 24, HEAD_H = 24, MATCH_H = 22;
const TEXT_BEFORE_HIT = 40, TEXT_WINDOW = 160, MIN_QUERY = 2;

const baseName = (p) => p.slice(p.lastIndexOf("/") + 1);
const dirName = (p) => (p.lastIndexOf("/") >= 0 ? p.slice(0, p.lastIndexOf("/")) : "");

// The line as shown: leading whitespace trimmed, cut to a window around the first hit; hits as [start, end] in the shown text.
function lineView(m, p) {
  const text = m.text.replace(/\t/g, " ");
  const lead = text.length - text.trimStart().length;
  const hits = highlightRanges({ text, query: p.query, matchCase: p.matchCase, regex: p.regex, word: p.word, col: m.col });
  const first = hits.length ? hits[0][0] : lead;
  const start = Math.max(lead, first - TEXT_BEFORE_HIT);
  const end = Math.min(text.length, start + TEXT_WINDOW);
  const pre = start > lead ? "…" : "", post = end < text.length ? "…" : "";
  const ranges = [];
  for (const [a, b] of hits) {
    const x = Math.max(a, start), y = Math.min(b, end);
    if (y > x) ranges.push([x - start + pre.length, y - start + pre.length]);
  }
  return { text: pre + text.slice(start, end) + post, ranges };
}

function paintLine(row, text, ranges, t) {
  let pos = 0;
  for (const [a0, b] of ranges) {
    const a = Math.max(a0, pos);
    if (b <= a) continue;
    if (a > pos) row.child(div().flex_none().child(text.slice(pos, a)));
    row.child(div().flex_none().rounded(2).bg(t.accent).text_color(t.background).child(text.slice(a, b)));
    pos = b;
  }
  if (pos < text.length) row.child(div().flex_none().child(text.slice(pos)));
  return row;
}

function headRow(r, t, folded) {
  const dir = dirName(r.g.path);
  return h_flex().h(HEAD_H).px(8).gap(6).items_center().cursor_pointer().flex_none().hover((e) => e.bg(t.hover))
    .child(div().w(10).flex_none().text_size(10).text_color(t.dim).child(folded ? "▸" : "▾"))
    .child(div().flex_none().max_w(200).truncate().text_size(12).font_medium().text_color(t.foreground).child(baseName(r.g.path)))
    .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(dir))
    .child(meta(t, null, String(r.g.matches.length)));
}

function matchRow(r, t, p, selected, font) {
  const view = lineView(r.m, p);
  return h_flex().h(MATCH_H).pl(24).pr(8).gap(8).items_center().cursor_pointer().flex_none().rounded(5)
    .hover((e) => e.bg(t.hover))
    .when(selected, (e) => e.bg(t.selected))
    .child(div().w(34).flex_none().text_right().text_size(11).text_color(t.dim).child(String(r.m.line)))
    .child(paintLine(h_flex().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().font_family(font).text_size(12).text_color(t.foreground), view.text, view.ranges, t));
}

function toggle(id, label, on, t, fn, tip) {
  return div().id(id).w(TOGGLE).h(TOGGLE).flex_none().flex().items_center().justify_center().rounded(5).text_size(11)
    .when(on, (e) => e.bg(tint(t.accent, "26")).text_color(t.accent))
    .when(!on, (e) => e.text_color(t.muted).hover((x) => x.bg(t.hover).text_color(t.foreground)))
    .cursor_pointer()
    .tooltip(tip)
    .on_click(() => fn())
    .child(label);
}

function summary(s) {
  const res = s.results;
  if (s.error) return { text: s.error, error: true };
  if (s.query.length < MIN_QUERY) return { text: `Type at least ${MIN_QUERY} characters` };
  if (!res) return { text: s.busy ? "Searching…" : "No matches" };
  if (!res.count) return { text: "No matches" };
  const note = res.capped ? " (500+, refine the query)" : res.partial ? " (some files could not be read)" : "";
  return { text: `${res.count}${res.capped ? "+" : ""} ${res.count === 1 ? "result" : "results"} in ${res.files} ${res.files === 1 ? "file" : "files"}${note}` };
}

export function searchBody({ s, t, input, onPick, onToggle, onFold }) {
  const res = s.results;
  const sum = summary(s);
  const shown = [];
  if (res && !s.error) res.rows.forEach((r, i) => { if (r.kind === "head" || !s.folded.has(r.g.path)) shown.push(i); });

  let list = null;
  if (shown.length) {
    const id = `changes-search-${res.version}-${s.rev}`;
    const font = settings()?.font_family ?? "JetBrains Mono";
    const keys = shown.map((i) => `${res.version}:${i}`);
    const sizes = shown.map((i) => (res.rows[i].kind === "head" ? HEAD_H : MATCH_H));
    if (s.reveal) {
      s.reveal = false;
      const at = shown.indexOf(s.cursor);
      if (at >= 0) {
        // Bring the selected row into view only when it is outside of it.
        const top = sizes.slice(0, at).reduce((a, b) => a + b, 0), off = s.scroll.offset().y, vh = s.scroll.viewport_size().height;
        if (top < off || top + sizes[at] > off + vh) s.scroll.scroll_to_item(at, "center");
      }
    }
    list = div().flex_1().min_h(0).relative()
      .child(v_virtual_list(id, shown.length, sizes, (n) => keys[n], (range) => {
        const out = [];
        for (let n = range.start; n < Math.min(shown.length, range.end); n++) {
          const i = shown[n], r = res.rows[i];
          out.push(r.kind === "head" ? headRow(r, t, s.folded.has(r.g.path)) : matchRow(r, t, res.params, i === s.cursor, font));
        }
        return out;
      }).track_scroll(s.scroll).on_item_click((key) => {
        const [version, idx] = String(key).split(":").map(Number);
        const r = res.rows[idx];
        if (!r) return;
        if (r.kind === "head") onFold?.(r.g.path, version);
        else onPick?.(idx, version, false);
      }).size_full())
      .child(Scrollbar.vertical(id).viewport_from_layout().absolute().inset_0());
  }

  return v_flex().flex_1().min_h(0)
    .child(
      h_flex().flex_none().px(8).pt(8).pb(4).gap(6).items_center()
        .child(
          field(t, WC + "search.svg", { focus: true }).flex_1().min_w(0)
            .child(Input.new(input).flex_1().h_full().text_size(12).text_color(t.foreground)),
        )
        .child(toggle("changes-search-case", "Aa", s.matchCase, t, () => onToggle?.("c"), "Match case (Alt+C)"))
        .child(toggle("changes-search-word", "ab", s.word, t, () => onToggle?.("w"), "Whole word (Alt+W)"))
        .child(toggle("changes-search-regex", ".*", s.regex, t, () => onToggle?.("r"), "Regex (Alt+R)")),
    )
    .child(div().flex_none().px(10).pb(4).truncate().text_size(11).text_color(sum.error ? t.ansi1 : t.dim).child(sum.text))
    .child(list ?? (s.error || s.busy
      ? div().flex_1().min_h(0)
      : div().flex_1().min_h(0).child(s.query.length < MIN_QUERY
        ? emptyState(t, { icon: WC + "search.svg", title: "Search this folder", hint: "Alt+C match case · Alt+W whole word · Alt+R regex" })
        : emptyState(t, { icon: WC + "search.svg", title: "No matches", hint: "Try fewer words, or turn off case, word or regex." }))));
}
