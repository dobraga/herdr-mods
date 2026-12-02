// Search in Project (Ctrl+Shift+F): ripgrep (git grep fallback) over the project, grouped by file, opened at the match.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { spaces, panes, focused, exec, run, theme, settings, props, closeOverlay, shared, setShared, checking } from "herdr";
import { rgArgs, gitGrepArgs, parseOutput, groupByFile, highlightRanges } from "./search.js";

const MIN_QUERY = 2;
const DEBOUNCE_MS = 150;
const EXEC_TIMEOUT_MS = 10000;
const ROW_H = 28;
const TEXT_BEFORE_HIT = 40;
const TEXT_WINDOW = 160;
const INSTALL_RG = "Install ripgrep (rg) to search outside a git repo";

function location() {
  const space = spaces().find((s) => s.active), live = focused();
  // With no terminal in the shown space, focused() can still report the previous space's pane: ignore it.
  const f = live && space && live.space !== space.id ? null : live;
  const allPanes = panes();
  const pane = f?.pane ? allPanes.find((p) => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  const spaceTabIds = new Set((space?.tabs ?? []).map((t) => t.id));
  const fallbackCwd = allPanes.find((p) => spaceTabIds.has(p.tab) && p.cwd)?.cwd;
  return { cwd: pane?.cwd || f?.cwd || fallbackCwd || space?.folder, on, spaceId: space?.id };
}

// Same as dg-file-picker's openFileTab, plus `jump` {path, line, query, seq} for dg-file-view. A reused slot is
// always written (setShared) so the jump reaches the tab that is already open.
function openFileTab({ spaceId, kind, path, root, on, name, pin, line, query }) {
  if (!spaceId || !root || !path) return;
  const slots = { ...(shared("file-view.slots") ?? {}) };
  const allSpaces = spaces();
  const allTabIds = new Set(allSpaces.flatMap((s) => (s.tabs ?? []).map((t) => t.id)));
  const spaceTabIds = new Set((allSpaces.find((s) => s.id === spaceId)?.tabs ?? []).map((t) => t.id));
  const liveFileTabs = new Set(panes().filter((p) => p.mod === "dg-file-view").map((p) => p.tab));
  const now = Date.now();

  for (const [id, s] of Object.entries(slots)) {
    const dead = s?.tabId ? !allTabIds.has(s.tabId) : now - (s?.updatedAt ?? 0) > 5000;
    if (!s || dead) delete slots[id];
  }

  const isLiveInSpace = (s) =>
    s.spaceId === spaceId &&
    ((s.tabId && spaceTabIds.has(s.tabId) && liveFileTabs.has(s.tabId)) || (!s.tabId && now - (s.updatedAt ?? 0) <= 5000));
  const jumpFor = (s) => ({ path, line, query, seq: Math.max(now, (s?.jump?.seq ?? 0) + 1) });

  const normOn = on ?? null;
  const existing = Object.values(slots).find(
    (s) => isLiveInSpace(s) && s.root === root && s.path === path && s.kind === kind && (s.on ?? null) === normOn,
  );
  if (existing) {
    if (pin && existing.preview) {
      existing.preview = false;
      existing.updatedAt = now;
    }
    existing.jump = jumpFor(existing);
    setShared("file-view.slots", slots);
    if (existing.tabId) run("tab.select", { id: existing.tabId });
    return;
  }

  const previewSlot = Object.values(slots).find((s) => isLiveInSpace(s) && s.preview);
  if (previewSlot) {
    Object.assign(previewSlot, { kind, path, root, on: normOn, name, preview: !pin, updatedAt: now, jump: jumpFor(previewSlot) });
    setShared("file-view.slots", slots);
    if (previewSlot.tabId) {
      run("tab.rename", { id: previewSlot.tabId, name });
      run("tab.select", { id: previewSlot.tabId });
    }
    return;
  }

  const slotId = `fv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = { spaceId, tabId: null, kind, path, root, on: normOn, name, preview: !pin, updatedAt: now, jump: jumpFor(null) };
  slots[slotId] = entry;
  setShared("file-view.slots", slots);
  run("tab.new", { name, space: spaceId, mod: "dg-file-view", props: { slotId, ...entry, beforeTabs: [...spaceTabIds] } });
}

const errText = (e) => String(e?.message ?? e);
const isTimeout = (e) => /timed? ?out/i.test(errText(e));
// exec rejects when the program cannot start (e.g. "cannot start rg: program not found").
// A missing working folder ("No such file" for the cwd) is a real error and must surface, so only the program counts.
const isMissing = (e) => !isTimeout(e) && /program not found|cannot start|ENOENT/i.test(errText(e));
const firstLine = (s) => String(s ?? "").split("\n").map((x) => x.trim()).find(Boolean) ?? "";

function baseName(p) {
  const i = p.lastIndexOf("/");
  return i >= 0 ? p.slice(i + 1) : p;
}
function dirName(p) {
  const i = p.lastIndexOf("/");
  return i >= 0 ? p.slice(0, i) : "";
}

function joinFullPath(root, rel) {
  if (!root) return rel;
  if (root === "/") return "/" + rel;
  return `${root.replace(/[\\/]+$/, "")}/${rel}`;
}

// The line as shown: leading whitespace trimmed, cut to a window around the first hit, hits as [start, end] in the shown text.
function lineView(m, p) {
  const text = m.text.replace(/\t/g, " ");
  const lead = text.length - text.trimStart().length;
  const hits = highlightRanges({ text, query: p.query, matchCase: p.matchCase, regex: p.regex, word: p.word, col: m.col });
  const first = hits.length ? hits[0][0] : lead;
  const start = Math.max(lead, first - TEXT_BEFORE_HIT);
  const end = Math.min(text.length, start + TEXT_WINDOW);
  const pre = start > lead ? "…" : "";
  const post = end < text.length ? "…" : "";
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

export default class ProjectSearch extends View {
  init(_props, cx) {
    this.query = "";
    this.matchCase = false;
    this.regex = false;
    this.word = false;
    this.root = null;
    this.cwd = null;
    this.on = null;
    this.spaceId = null;
    this.engine = null; // "rg" | "git", set by the first search that ran; null until then
    this.rgMissing = false;
    this.res = null; // {params, groups, rows, matchRows, count, files, capped, partial}
    this.err = null;
    this.busy = false;
    this.reqId = 0; // bumped by every query/toggle change: a result for an older id is dropped
    this.inflight = false;
    this.pending = false;
    this.pos = 0; // index into res.matchRows
    this.scroll = 0;
    this.reveal = false;
    this.opening = false;
    this.closed = false;
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "Search in project files…" });
    this.input.on("change", (_e, cx) => {
      this.query = this.input.value();
      this.pos = 0;
      this.scroll = 0;
      this.scheduleSearch(cx);
      cx.notify();
    });
    this.input.on("submit", (e, cx) => {
      const pin = Boolean(e?.shift || e?.secondary || e?.modifiers?.shift || e?.modifiers?.control || e?.modifiers?.platform);
      this.choose(this.currentRow(), pin, cx);
    });
    if (checking()) return;
    this.input.focus();
    cx.timer.after(80, () => this.input.focus());
    cx.timer.after(300, () => this.input.focus());

    const loc = location();
    this.spaceId = loc.spaceId;
    this.on = loc.on;
    this.cwd = loc.cwd;
    this.root = loc.cwd;
    if (!loc.cwd) {
      this.err = "No folder in active space";
      this.ready = Promise.resolve();
      return;
    }
    // Search from the git toplevel when there is one, else from the folder itself.
    this.ready = exec("git", ["rev-parse", "--show-toplevel"], { cwd: loc.cwd, on: loc.on })
      .then((top) => {
        const r = top?.code === 0 ? top.stdout.trim() : "";
        if (r) this.root = r;
      })
      .catch(() => {});
  }

  close() {
    // Drop any search still running or waiting: its result must not be applied to a popup that is gone.
    this.closed = true;
    this.reqId++;
    this.pending = false;
    closeOverlay(props().overlay);
  }

  scheduleSearch(cx) {
    const id = ++this.reqId;
    if (this.query.length < MIN_QUERY) {
      this.res = null;
      if (this.cwd) this.err = null;
      this.busy = false;
      return;
    }
    this.busy = true;
    cx.timer.after(DEBOUNCE_MS, (cx) => {
      if (id === this.reqId) this.runSearch(cx);
    });
  }

  // One search at a time: a request that arrives meanwhile waits, and then only the latest query runs.
  runSearch(cx) {
    if (!this.cwd || this.closed) return;
    if (this.inflight) {
      this.pending = true;
      return;
    }
    this.inflight = true;
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          if (this.closed) break;
          this.pending = false;
          const id = this.reqId;
          const p = { query: this.query, matchCase: this.matchCase, regex: this.regex, word: this.word };
          if (p.query.length < MIN_QUERY) break;
          const settingsNow = shared("files-tabs.settings");
          const list = settingsNow?.quickOpenIgnore;
          // undefined = search.js default list, [] = no excludes (toggle off).
          p.ignore = settingsNow?.ignoreEverywhere === false ? [] : Array.isArray(list) ? list : undefined;
          let out;
          try {
            out = await this.search(p);
          } catch (e) {
            out = { error: isTimeout(e) ? "Search timed out after 10 s, refine the query" : errText(e) };
          }
          if (this.closed) break;
          if (id === this.reqId) {
            try {
              this.apply(p, out);
            } catch (e) {
              this.res = null;
              this.err = errText(e);
            }
            this.busy = false;
            cx.notify();
          }
          if (!this.pending) break;
        }
      } finally {
        this.inflight = false;
        cx.notify();
      }
    });
  }

  apply(p, out) {
    this.pos = 0;
    this.scroll = 0;
    this.reveal = true;
    if (out.error) {
      this.res = null;
      this.err = out.error;
      return;
    }
    this.err = null;
    const groups = groupByFile(out.matches);
    const rows = [];
    const matchRows = [];
    for (const g of groups) {
      rows.push({ kind: "head", g });
      for (const m of g.matches) {
        matchRows.push(rows.length);
        rows.push({ kind: "match", g, m });
      }
    }
    this.res = { params: p, groups, rows, matchRows, count: out.matches.length, files: groups.length, capped: out.capped, partial: Boolean(out.partial) };
  }

  // Runs rg, or git grep when rg cannot start. Returns {matches, capped, partial} or {error}.
  async search(p) {
    await this.ready;
    const cwd = this.root;
    const opts = { cwd, on: this.on, timeout: EXEC_TIMEOUT_MS };
    const base = { query: p.query, matchCase: p.matchCase, regex: p.regex, word: p.word, ignore: p.ignore };
    if (!this.rgMissing) {
      let r = null;
      try {
        // The explicit "." keeps rg from reading stdin when stdin is a pipe.
        r = await exec("rg", [...rgArgs(base), "."], opts);
      } catch (e) {
        if (!isMissing(e)) throw e;
      }
      if (r && r.code !== 127) {
        this.engine = "rg";
        if (r.code === 1) return { matches: [], capped: false };
        if (r.code === 0) return parseOutput(r.stdout, "rg", { ignore: p.ignore });
        if (r.code === 2 && r.stdout.trim()) return { ...parseOutput(r.stdout, "rg", { ignore: p.ignore }), partial: true };
        return { error: firstLine(r.stderr) || (r.code === 2 ? "Search failed" : `rg exited with code ${r.code}`) };
      }
      this.rgMissing = true;
    }
    let g = null;
    try {
      g = await exec("git", gitGrepArgs(base), opts);
    } catch (e) {
      if (!isMissing(e)) throw e;
    }
    if (!g || g.code === 127) return { error: INSTALL_RG };
    if (g.code === 0 || g.code === 1) {
      this.engine = "git";
      return g.code === 1 ? { matches: [], capped: false } : parseOutput(g.stdout, "git", { ignore: p.ignore });
    }
    if (/not a git repository/i.test(g.stderr)) return { error: INSTALL_RG };
    this.engine = "git";
    return { error: firstLine(g.stderr) || `git grep exited with code ${g.code}` };
  }

  currentRow() {
    const i = this.res?.matchRows[this.pos];
    return i == null ? null : this.res.rows[i];
  }

  move(d) {
    const n = this.res?.matchRows.length ?? 0;
    if (!n) return;
    this.pos = (this.pos + d + n) % n;
    this.reveal = true;
  }

  toggle(which, cx) {
    if (which === "c") this.matchCase = !this.matchCase;
    else if (which === "r") this.regex = !this.regex;
    else this.word = !this.word;
    this.pos = 0;
    this.scroll = 0;
    this.scheduleSearch(cx);
    this.input.focus();
    cx.notify();
  }

  choose(row, pin, cx) {
    if (!row || this.opening || !this.spaceId || !this.root || !this.res) return;
    const m = row.kind === "match" ? row.m : row.g.matches[0];
    if (!m) return;
    const p = this.res.params;
    // The literal text of the row's first hit: dg-file-view's find is a case-insensitive literal search.
    const hits = highlightRanges({ text: m.text, query: p.query, matchCase: p.matchCase, regex: p.regex, word: p.word, col: m.col });
    const query = hits.length ? m.text.slice(hits[0][0], hits[0][1]) : p.regex ? "" : p.query;
    let root = this.root;
    let path = m.path;
    // The Files tab keys files by the space's cwd, not the git toplevel the search runs from;
    // re-root so the same file is recognised (and reuses its tab) whichever way it is opened.
    const cwd = this.cwd?.replace(/[\\/]+$/, "");
    if (cwd && root !== cwd) {
      const full = joinFullPath(root, path);
      if (full.startsWith(cwd + "/")) {
        root = cwd;
        path = full.slice(cwd.length + 1);
      }
    }
    this.opening = true;
    this.close();
    openFileTab({ spaceId: this.spaceId, kind: "file", path, root, on: this.on, name: baseName(m.path), pin, line: m.line, query });
  }

  statusMessage() {
    if (this.err) return this.err;
    if (this.query.length < MIN_QUERY) return `Type at least ${MIN_QUERY} characters`;
    if (this.busy || !this.res) return "Searching…";
    return "No matches";
  }

  render() {
    const t = theme();
    const res = this.res;
    const rows = res?.rows ?? [];
    const sel = res ? res.matchRows[Math.min(this.pos, res.matchRows.length - 1)] ?? -1 : -1;

    const height = this.listHeight >= 200 ? this.listHeight : 420;
    const total = rows.length * ROW_H;
    const maxScroll = Math.max(0, total - height);
    this.scroll = Math.max(0, Math.min(this.scroll, maxScroll));
    if (this.reveal) {
      this.reveal = false;
      if (sel >= 0) {
        const top = (rows[sel - 1]?.kind === "head" ? sel - 1 : sel) * ROW_H;
        if (top < this.scroll) this.scroll = top;
        else if ((sel + 1) * ROW_H > this.scroll + height) this.scroll = (sel + 1) * ROW_H - height;
        this.scroll = Math.max(0, Math.min(this.scroll, maxScroll));
      } else this.scroll = 0;
    }
    const visible = (i) => (i + 1) * ROW_H > this.scroll && i * ROW_H < this.scroll + height;
    const place = (el, i) => el.absolute().left(0).right(0).top(i * ROW_H - this.scroll).bottom(height - ((i + 1) * ROW_H - this.scroll));
    const font = settings().font_family ?? "JetBrains Mono";
    const badge = (label) => div().px(5).rounded(4).bg(t.background).border(1).border_color(t.border).text_size(10).text_color(t.dim).child(label);

    const rowEl = (r, i) => {
      if (r.kind === "head") {
        const dir = dirName(r.g.path);
        return h_flex()
          .id(`ps-${i}`)
          .mx(4)
          .px(10)
          .h(ROW_H)
          .rounded(7)
          .gap(8)
          .items_center()
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .on_click((e, cx) => this.choose(r, e.click_count >= 2 || Boolean(e.modifiers?.shift), cx))
          .child(svg("mods/files/file.svg").size(14).flex_none().text_color(t.accent))
          .child(div().flex_none().max_w(300).truncate().font_medium().text_color(t.foreground).child(baseName(r.g.path)))
          .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(dir))
          .child(badge(`${r.g.matches.length}`));
      }
      const view = lineView(r.m, res.params);
      return h_flex()
        .id(`ps-${i}`)
        .mx(4)
        .pl(28)
        .pr(10)
        .h(ROW_H)
        .rounded(7)
        .gap(10)
        .items_center()
        .cursor_pointer()
        .when(i === sel, (el) => el.bg(t.hover))
        .hover((s) => s.bg(t.hover))
        .on_click((e, cx) => this.choose(r, e.click_count >= 2 || Boolean(e.modifiers?.shift), cx))
        .child(div().w(40).flex_none().text_right().text_size(11.5).text_color(t.dim).child(String(r.m.line)))
        .child(
          paintLine(h_flex().flex_1().min_w(0).overflow_hidden().whitespace_nowrap().font_family(font).text_size(12).text_color(t.foreground), view.text, view.ranges, t),
        );
    };

    const chip = (id, label, on, which) =>
      div()
        .id(id)
        .px(6)
        .py(1)
        .rounded(4)
        .border(1)
        .border_color(t.border)
        .text_size(11)
        .cursor_pointer()
        .bg(on ? t.selected : t.background)
        .text_color(on ? t.foreground : t.dim)
        .hover((s) => s.text_color(t.foreground))
        .on_click((_e, cx) => this.toggle(which, cx))
        .child(label);

    const summary = res
      ? `${res.count}${res.capped ? "+" : ""} ${res.count === 1 ? "match" : "matches"} in ${res.files} ${res.files === 1 ? "file" : "files"}`
      : this.busy
        ? "Searching…"
        : "";
    const note = res?.capped ? "500+ matches, refine the query" : res?.partial ? "Some files could not be read" : null;

    return v_flex()
      .id("project-search")
      .track_focus(this.handle)
      .size_full()
      .min_h(0)
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .on_key_down((e, cx) => {
        const k = e.key;
        if (k === "escape") return this.close();
        if (e.modifiers.alt && (k === "c" || k === "r" || k === "w")) {
          this.toggle(k, cx);
          cx.stop_propagation();
          return;
        }
        if (k === "down" || (k === "n" && e.modifiers.control)) this.move(1);
        else if (k === "up" || (k === "p" && e.modifiers.control)) this.move(-1);
        else if (k === "enter" && this.currentRow()) {
          this.choose(this.currentRow(), Boolean(e.modifiers?.shift || e.modifiers?.control || e.modifiers?.platform), cx);
          return;
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().text_size(15).font_semibold().text_color(t.foreground).child("Search in Project"))
          .when(Boolean(this.engine), (el) => el.child(badge(this.engine === "rg" ? "rg" : "git grep")))
          .child(div().flex_1().truncate().text_size(11).text_color(t.dim).child(summary))
          .child(div().text_size(11).text_color(t.dim).child("Enter: open · Shift+Enter: pin"))
          .child(div().id("ps-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => this.close()).child("Esc")),
      )
      .child(
        h_flex()
          .h(36)
          .flex_none()
          .px(10)
          .gap(8)
          .items_center()
          .rounded(9)
          .border_1()
          .border_color(t.accent)
          .bg(t.background)
          .child(svg("mods/workspace-chrome/search.svg").size(15).text_color(t.dim))
          .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground))
          .child(chip("ps-case", "Aa", this.matchCase, "c"))
          .child(chip("ps-regex", ".*", this.regex, "r"))
          .child(chip("ps-word", "W", this.word, "w")),
      )
      .child(
        v_flex()
          .id("ps-list")
          .on_size_change((size, cx) => {
            this.listHeight = size.height / settings().zoom;
            cx.notify();
          })
          .flex_1()
          .min_h(200)
          .overflow_hidden()
          .on_scroll_wheel((e, cx) => {
            this.scroll = Math.max(0, Math.min(this.scroll - e.delta.y, maxScroll));
            cx.notify();
          })
          .when(!rows.length, (el) => el.child(div().h(44).px(10).py(12).text_size(12).text_color(t.dim).child(this.statusMessage())))
          .when(rows.length > 0, (el) => el.children(rows.map((r, i) => (visible(i) ? place(rowEl(r, i), i) : null)).filter(Boolean))),
      )
      .when(Boolean(note), (el) => el.child(div().flex_none().px(10).text_size(11.5).text_color(t.dim).child(note)));
  }
}
