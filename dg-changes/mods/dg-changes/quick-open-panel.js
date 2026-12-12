// Quick Open inside the Files tab ("Go to file", Ctrl+P): a field under the branch bar and a list that replaces the tree
// while it is open. The pure helpers are in quick-open.js.
//
//   new QuickOpen({ exec, location, openFileTab, reveal, giveBack })   one per panel copy, built in main.js's init
//     exec         main.js's limited exec
//     location()   main.js's location() ({ cwd, on, space, ... })
//     openFileTab  main.js's openFileTab
//     reveal(dir, root)  expands `dir` (relative to the listing root `root`) in the Files tree
//     giveBack()   puts the keyboard back on the pane that asked; returns true when it did
//
//   start(loc, cx)  open with an empty query and list the files (already open: keep query, scope, selection)   key(e, cx) -> true when handled
//   field(t)  the always-visible input row     body(t, cx)  breadcrumb + list, while `open`     close()
//   focusField(), blurField()  the only code that calls input.focus() or input.blur()
//
// Enter has one path per field: the field's submit event. `key` handles Enter only when the field does not hold the
// keyboard (`!this.focused`, e.g. after a click on the panel), so one Enter never runs twice.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, ScrollHandle } from "gpui-base";
import { spaces, shared, window, home } from "herdr";
import { iconFor, iconPath } from "./icon-for.js";
import { WC, field as fieldBox, tint } from "./look.js";
import { buildEntries, listFiles, cleanPathInput, isDirectPath, joinFullPath, splitParent, shortDir, expandLocalPath, probePath, quickRows, rowAction, openTarget } from "./quick-open.js";

const isWindows = () => window()?.platform === "windows";

export class QuickOpen {
  constructor({ exec, location, openFileTab, reveal, giveBack }) {
    this.exec = exec;
    this.location = location;
    this.openFileTab = openFileTab;
    this.reveal = reveal;
    this.giveBack = giveBack;
    this.open = false;
    this.focused = false; // the field holds the keyboard (its focus and blur events, and focusField/blurField)
    this.filter = "";
    this.scopeDir = "";
    this.files = [];
    this.root = null;
    this.cwd = null;
    this.on = null;
    this.spaceId = null;
    this.loading = false;
    this.error = null;
    this.listedKey = null; // `space|cwd|on` of the last listing call
    this.listSeq = 0;
    this.at = 0;
    this.scrollTo = false;
    this.cachedQuery = null;
    this.cachedScope = null;
    this.cachedFiles = null;
    this.cachedRows = [];
    this.extQuery = null;
    this.extResult = null;
    this.extLoading = false;
    this.extSeq = 0;
    this.extDirCache = null;
    this.scroll = ScrollHandle.new();
    this.input = InputState.new({ placeholder: "Go to file (Ctrl+P)" });
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value();
      this.at = 0;
      this.scrollTo = true;
      if (this.filter && !this.open) this.open = true;
      this.syncExternal(cx);
      cx.notify();
    });
    this.input.on("submit", (e, cx) => {
      if (!this.open) return;
      const pin = Boolean(e?.shift || e?.secondary || e?.modifiers?.shift || e?.modifiers?.control || e?.modifiers?.platform);
      this.choose(this.rows()[this.at], pin, cx);
    });
    this.input.on("focus", (_e, cx) => {
      this.focused = true;
      this.open = true;
      this.ensureListed(cx);
      cx.notify();
    });
    this.input.on("blur", (_e, cx) => {
      this.focused = false;
      cx.notify();
    });
  }

  focusField() {
    this.focused = true;
    this.input.focus();
  }

  blurField() {
    this.focused = false;
    this.input.blur();
  }

  // Opens with an empty query and scope and lists the files again. When the list is already open (a file was
  // chosen and the list stayed), the query, scope and selection are kept and only the listing is checked.
  // Runs inside render (the ask), so the field's text is cleared later, from a timer.
  start(loc, cx) {
    if (this.open) {
      this.ensureListed(cx);
      return;
    }
    this.open = true;
    this.filter = "";
    this.scopeDir = "";
    this.at = 0;
    this.scrollTo = true;
    this.cachedQuery = null;
    this.syncExternal(cx);
    if (this.input.value()) cx.timer.after(0, () => this.input.set_value(""));
    this.list(loc, cx);
  }

  // Back to the tree: forgets the query and the scope.
  close() {
    const had = this.open || this.filter || this.scopeDir;
    this.open = false;
    this.filter = "";
    this.scopeDir = "";
    this.at = 0;
    this.cachedQuery = null;
    this.extSeq++;
    this.extQuery = null;
    this.extResult = null;
    this.extLoading = false;
    if (had && this.input.value()) this.input.set_value("");
  }

  // A focus on the field in another folder, space or machine than the last listing lists again.
  ensureListed(cx) {
    const loc = this.location();
    if (this.keyOf(loc) !== this.listedKey) this.list(loc, cx);
  }

  keyOf(loc) {
    return `${loc.space ?? ""}|${loc.cwd ?? ""}|${loc.on ?? ""}`;
  }

  // Lists the files of loc.cwd. The old list stays shown while a new one loads, unless the location changed.
  list(loc, cx) {
    const key = this.keyOf(loc);
    if (key !== this.listedKey) {
      this.files = [];
      this.cachedFiles = null;
      this.scopeDir = "";
      this.root = loc.cwd ?? null; // until the listing reports its own root (the git toplevel)
    }
    this.listedKey = key;
    this.spaceId = loc.space ?? spaces().find((s) => s.active)?.id ?? null;
    this.on = loc.on ?? null;
    this.cwd = loc.cwd ?? null;
    this.error = null;
    const seq = ++this.listSeq;
    if (!loc.cwd) {
      this.loading = false;
      this.error = "No folder in active space";
      return;
    }
    this.loading = true;
    cx.spawn(async (cx) => {
      try {
        const res = await listFiles(this.exec, loc.cwd, loc.on, { ignore: shared("files-tabs.settings")?.quickOpenIgnore, windows: isWindows() });
        if (seq !== this.listSeq) return;
        this.root = res.root;
        this.files = buildEntries(res.files);
        this.cachedFiles = null;
        this.error = null;
      } catch (e) {
        if (seq !== this.listSeq) return;
        this.error = String(e || "Cannot list files");
      } finally {
        if (seq === this.listSeq) this.loading = false;
        cx.notify();
      }
    });
  }

  enterDir(dirPath, cx) {
    this.scopeDir = dirPath || "";
    this.filter = "";
    this.input.set_value("");
    this.at = 0;
    this.scrollTo = true;
    this.cachedQuery = null;
    this.syncExternal(cx);
    this.focusField();
    cx.notify();
  }

  enterExternalDir(absDir, cx) {
    const label = shortDir(absDir, this.on, home());
    const next = label === "/" ? "/" : label.replace(/\/+$/, "") + "/";
    this.scopeDir = "";
    this.filter = next;
    this.input.set_value(next);
    this.at = 0;
    this.scrollTo = true;
    this.cachedQuery = null;
    this.syncExternal(cx);
    this.focusField();
    cx.notify();
  }

  syncExternal(cx) {
    const q = cleanPathInput(this.filter);
    if (this.scopeDir || !isDirectPath(q)) {
      this.extQuery = null;
      this.extResult = null;
      this.extLoading = false;
      this.extSeq++;
      return;
    }

    if (!this.on && this.extDirCache) {
      const expanded = expandLocalPath(q, this.on, home());
      const norm = expanded.length > 1 ? expanded.replace(/\/+$/, "") : expanded;
      if (norm === this.extDirCache.dir) {
        this.extSeq++;
        this.extQuery = q;
        this.extLoading = false;
        this.extResult = { kind: "dir", dir: this.extDirCache.dir, entries: this.extDirCache.entries };
        this.cachedQuery = null;
        return;
      }
      if (!expanded.endsWith("/")) {
        const { dir, base } = splitParent(expanded);
        if (dir === this.extDirCache.dir && base) {
          const exact = this.extDirCache.entries.find((e) => e.name === base);
          if (exact?.kind === "file") {
            this.extSeq++;
            this.extQuery = q;
            this.extLoading = false;
            this.extResult = { kind: "file", dir, entries: [exact] };
            this.cachedQuery = null;
            return;
          }
          if (!exact) {
            this.extSeq++;
            this.extQuery = q;
            this.extLoading = false;
            this.extResult = { kind: "partial", dir, partial: base, entries: this.extDirCache.entries };
            this.cachedQuery = null;
            return;
          }
        }
      }
    }

    const seq = ++this.extSeq;
    this.extQuery = q;
    this.extLoading = true;
    cx.spawn(async (cx) => {
      const res = await probePath(this.exec, q, this.on, { windows: isWindows(), homeDir: home() });
      if (seq !== this.extSeq) return;
      this.extLoading = false;
      this.extResult = res;
      if (res && (res.kind === "dir" || res.kind === "partial")) {
        this.extDirCache = { dir: res.dir, entries: res.entries };
      }
      this.cachedQuery = null;
      cx.notify();
    });
  }

  upDir(cx) {
    if (!this.scopeDir) return false;
    const i = this.scopeDir.lastIndexOf("/");
    this.enterDir(i >= 0 ? this.scopeDir.slice(0, i) : "", cx);
    return true;
  }

  rows() {
    const q = this.filter.trim();
    const scope = this.scopeDir;
    const direct = !scope && isDirectPath(cleanPathInput(this.filter));
    // Not cached: a direct path (it follows the probe). An empty query is cached too: it walks every file on each frame.
    const cacheable = !direct;
    const openPaths = new Set(
      Object.values(shared("file-view.slots") ?? {})
        .filter((s) => s?.spaceId === this.spaceId && s?.root === this.root)
        .map((s) => s.path),
    );
    const openKey = q ? "" : [...openPaths].sort().join("\n"); // only the empty query lists the open files first
    if (cacheable && this.cachedQuery === q && this.cachedScope === scope && this.cachedFiles === this.files && this.cachedOpen === openKey) {
      return this.cachedRows;
    }
    const result = quickRows({ files: this.files, filter: this.filter, scope, openPaths, root: this.root, ext: { query: this.extQuery, result: this.extResult } });
    if (cacheable) {
      this.cachedQuery = q;
      this.cachedOpen = openKey;
      this.cachedScope = scope;
      this.cachedFiles = this.files;
      this.cachedRows = result;
    }
    return result;
  }

  // Enter or a click on a row. secondary = Shift, Ctrl or Cmd held (pins a file, reveals a folder in the tree).
  choose(row, secondary, cx) {
    if (!row || !this.spaceId) return;
    const action = rowAction(row, secondary);
    if (action === "enter-external") {
      this.enterExternalDir(row.externalPath, cx);
      return;
    }
    if (action === "reveal" || action === "enter") {
      if (!this.root) return;
      if (action === "enter") {
        this.enterDir(row.path, cx);
        return;
      }
      const root = this.root;
      this.close();
      this.reveal(row.path, root);
      cx.notify();
      return;
    }
    const target = openTarget(row, { root: this.root, cwd: this.cwd });
    if (!target) return;
    // The list stays open with its query, scope and selection, so the next file is one Enter away.
    this.openFileTab({ spaceId: this.spaceId, kind: "file", path: target.path, root: target.root, on: this.on, name: row.name, pin: secondary });
    cx.notify();
  }

  // The key handler of the panel while the list is open. Returns true when the key was handled.
  key(e, cx) {
    if (!this.open) return false;
    const k = e.key, m = e.modifiers ?? {};
    const rows = this.rows();
    if (k === "escape") {
      if (this.filter || this.input.value()) {
        this.filter = "";
        this.input.set_value("");
        this.at = 0;
        this.scrollTo = true;
        this.cachedQuery = null;
        this.syncExternal(cx);
      } else {
        this.close();
        if (this.giveBack()) this.blurField();
      }
      return true;
    }
    if (k === "backspace" && !this.filter && this.scopeDir) return this.upDir(cx);
    if (k === "tab" && rows[this.at]?.kind === "dir") {
      const r = rows[this.at];
      if (r.externalPath) this.enterExternalDir(r.externalPath, cx);
      else this.enterDir(r.path, cx);
      return true;
    }
    if (k === "down" || (k === "n" && m.control)) {
      if (rows.length) this.at = (this.at + 1) % rows.length;
      this.scrollTo = true;
      return true;
    }
    if (k === "up" || (k === "p" && m.control)) {
      if (rows.length) this.at = (this.at + rows.length - 1) % rows.length;
      this.scrollTo = true;
      return true;
    }
    if (k === "enter" && !this.focused) {
      this.choose(rows[this.at], Boolean(m.shift || m.control || m.platform), cx);
      return true;
    }
    return false;
  }

  // The input row, shown at the top of the Files tab whether the list is open or not.
  field(t) {
    return h_flex().flex_none().px(8).pt(8).pb(4).child(
      fieldBox(t, WC + "search.svg", { focus: this.focused || this.open }).flex_1().min_w(0)
        .child(Input.new(this.input).flex_1().h_full().text_size(12).text_color(t.foreground))
        .when(Boolean(this.filter), (el) => el.child(
          div().id("qo-clear").flex_none().size(16).rounded(4).flex().items_center().justify_center().cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => this.enterDir("", cx))
            .child(svg(WC + "x.svg").size(12).text_color(t.muted)),
        )),
    );
  }

  // Breadcrumb (inside a folder) and the scrolling list; replaces the tree while `open`.
  body(t, cx) {
    const rows = this.rows();
    this.at = rows.length ? Math.max(0, Math.min(this.at, rows.length - 1)) : 0;
    if (this.scrollTo && rows.length) {
      this.scroll.scroll_to_item(this.at);
      this.scrollTo = false;
    }
    const openMap = new Map(
      Object.values(shared("file-view.slots") ?? {})
        .filter((s) => s?.spaceId === this.spaceId && s?.root && s?.path)
        .map((s) => [joinFullPath(s.root, s.path), s]),
    );
    const material = shared("files-tabs.settings")?.materialIcons !== false;
    const scopePrefix = this.scopeDir ? this.scopeDir + "/" : "";

    const rowEl = (r, i) => {
      const sel = i === this.at;
      const isDir = r.kind === "dir";
      const fullKey = isDir ? null : joinFullPath(r.externalRoot ?? this.root, r.path);
      const openSlot = fullKey ? openMap.get(fullKey) : null;
      const displayDir = r.externalRoot || r.externalPath
        ? r.dir
        : scopePrefix && r.dir.startsWith(scopePrefix)
          ? r.dir.slice(scopePrefix.length)
          : r.dir === this.scopeDir
            ? ""
            : r.dir;
      return h_flex()
        .id(`qo-${i}`)
        .h(28)
        .flex_none()
        .px(8)
        .gap(7)
        .items_center()
        .rounded(7)
        .cursor_pointer()
        .when(Boolean(openSlot?.preview), (el) => el.bg(tint(t.accent, "26")))
        .when(sel, (el) => el.bg(t.selected))
        .hover((s) => s.bg(t.hover))
        .on_click((e, cx) => this.choose(r, Boolean(e.modifiers?.shift || e.modifiers?.control || e.modifiers?.platform || (!isDir && e.click_count >= 2)), cx))
        .child(
          material
            ? image(iconPath(iconFor(r.name, isDir, false))).size(16).flex_none()
            : svg(`mods/dg-files/${isDir ? "folder" : "file"}.svg`).size(14).flex_none().text_color(isDir || openSlot ? t.accent : t.muted),
        )
        .child(div().flex_none().max_w(260).truncate().font_medium().text_color(openSlot ? t.accent : t.foreground).child(isDir ? `${r.name}/` : r.name))
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(displayDir))
        .when(isDir && r.count != null, (el) =>
          el.child(div().px(5).rounded(4).bg(t.background).border(1).border_color(t.border).text_size(10).text_color(t.dim).child(`${r.count} ${r.count === 1 ? "item" : "items"}`)),
        );
    };

    const rootLabel = this.root?.split(/[\\/]/).pop() || "root";
    const crumbs = this.scopeDir ? this.scopeDir.split("/") : [];
    const direct = !this.scopeDir && isDirectPath(cleanPathInput(this.filter));
    const empty = direct
      ? this.extLoading ? "Looking up path…" : "No matching files"
      : this.error || (this.loading ? "Indexing files…" : "No matching files");

    return v_flex()
      .flex_1()
      .min_h(0)
      .when(Boolean(this.scopeDir), (el) =>
        el.child(
          h_flex()
            .flex_none()
            .px(10)
            .pb(4)
            .gap(4)
            .items_center()
            .text_size(11.5)
            .child(
              // Right-priority: the group clips from the left, so the current folder stays visible.
              h_flex().flex_1().min_w(0).overflow_hidden().justify_end().gap(4).items_center()
            .child(
              div().id("qo-crumb-root").flex_none().whitespace_nowrap().px(6).py(2).rounded(5).cursor_pointer().bg(t.background).border(1).border_color(t.border).text_color(t.muted)
                .hover((s) => s.bg(t.hover).text_color(t.foreground))
                .on_click((_e, cx) => this.enterDir("", cx))
                .child(rootLabel),
            )
            .children(
              crumbs.flatMap((seg, idx) => {
                const target = crumbs.slice(0, idx + 1).join("/");
                const last = idx === crumbs.length - 1;
                return [
                  div().flex_none().text_color(t.dim).child("/"),
                  div().id(`qo-crumb-${idx}`).flex_none().whitespace_nowrap().px(6).py(2).rounded(5).cursor_pointer().bg(last ? t.selected : t.background).border(1).border_color(t.border).text_color(last ? t.foreground : t.muted)
                    .hover((s) => s.bg(t.hover).text_color(t.foreground))
                    .on_click((_e, cx) => this.enterDir(target, cx))
                    .child(seg),
                ];
              }),
            ))
            .child(div().flex_none().text_size(10.5).text_color(t.dim).child("⌫ up")),
        ),
      )
      .child(
        v_flex()
          .id("quick-open-list")
          .track_scroll(this.scroll)
          .flex_1()
          .min_h(0)
          .overflow_y_scrollbar()
          .p(6)
          .children(rows.map(rowEl))
          .when(!rows.length, (el) => el.child(div().p(8).text_size(12).text_color(t.dim).child(empty))),
      );
  }
}
