// Quick Open (Ctrl+P): fuzzy-search workspace files and open them in a preview/pinned main tab.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input } from "gpui-base";
import { spaces, panes, focused, exec, run, theme, settings, props, closeOverlay, shared, setShared, window, home, checking } from "herdr";

import { buildEntries, listFiles, cleanPathInput, isDirectPath, joinFullPath, splitParent, shortDir, expandLocalPath, probePath, quickRows, rowAction, openTarget } from "./quick-open.js";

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

function openFileTab({ spaceId, kind, path, root, on, name, pin }) {
  if (!spaceId || !root || !path) return;
  const slots = { ...(shared("file-view.slots") ?? {}) };
  const allSpaces = spaces();
  const allTabIds = new Set(allSpaces.flatMap((s) => (s.tabs ?? []).map((t) => t.id)));
  const spaceTabIds = new Set((allSpaces.find((s) => s.id === spaceId)?.tabs ?? []).map((t) => t.id));
  const liveFileTabs = new Set(panes().filter((p) => p.mod === "dg-file-view").map((p) => p.tab));
  const now = Date.now();
  let changed = false;

  for (const [id, s] of Object.entries(slots)) {
    const dead = s?.tabId ? !allTabIds.has(s.tabId) : now - (s?.updatedAt ?? 0) > 5000;
    if (!s || dead) {
      delete slots[id];
      changed = true;
    }
  }

  const isLiveInSpace = (s) =>
    s.spaceId === spaceId &&
    ((s.tabId && spaceTabIds.has(s.tabId) && liveFileTabs.has(s.tabId)) || (!s.tabId && now - (s.updatedAt ?? 0) <= 5000));

  const normOn = on ?? null;
  const existing = Object.values(slots).find(
    (s) => isLiveInSpace(s) && s.root === root && s.path === path && s.kind === kind && (s.on ?? null) === normOn,
  );
  if (existing) {
    if (pin && existing.preview) {
      existing.preview = false;
      existing.updatedAt = now;
      changed = true;
    }
    if (changed) setShared("file-view.slots", slots);
    if (existing.tabId) run("tab.select", { id: existing.tabId });
    return;
  }

  const previewSlot = Object.values(slots).find((s) => isLiveInSpace(s) && s.preview);
  if (previewSlot) {
    Object.assign(previewSlot, { kind, path, root, on: normOn, name, preview: !pin, updatedAt: now });
    setShared("file-view.slots", slots);
    if (previewSlot.tabId) {
      run("tab.rename", { id: previewSlot.tabId, name });
      run("tab.select", { id: previewSlot.tabId });
    }
    return;
  }

  const slotId = `fv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = { spaceId, tabId: null, kind, path, root, on: normOn, name, preview: !pin, updatedAt: now };
  slots[slotId] = entry;
  setShared("file-view.slots", slots);
  run("tab.new", { name, space: spaceId, mod: "dg-file-view", props: { slotId, ...entry, beforeTabs: [...spaceTabIds] } });
}


export default class FilePicker extends View {
  init(_props, cx) {
    this.filter = "";
    this.scopeDir = "";
    this.files = [];
    this.root = null;
    this.on = null;
    this.spaceId = null;
    this.loading = true;
    this.error = null;
    this.at = 0;
    this.scroll = 0;
    this.cachedQuery = null;
    this.cachedScope = null;
    this.cachedFiles = null;
    this.cachedRows = [];
    this.extQuery = null;
    this.extResult = null;
    this.extLoading = false;
    this.extSeq = 0;
    this.extDirCache = null;
    this.handle = cx.focus_handle();
    this.input = InputState.new({ placeholder: "Search files, ~/path, /path (!neg, 'exact, ^pre, suf$)…" });
    this.input.on("change", (_e, cx) => {
      this.filter = this.input.value();
      this.at = 0;
      this.scroll = 0;
      this.syncExternal(cx);
      cx.notify();
    });
    this.input.on("submit", (e, cx) => {
      const row = this.rows()[this.at];
      const pin = Boolean(e?.shift || e?.secondary || e?.modifiers?.shift || e?.modifiers?.control || e?.modifiers?.platform);
      this.choose(row, pin, cx);
    });
    this.input.focus();
    if (checking()) return;
    cx.timer.after(80, () => this.input.focus());
    cx.timer.after(300, () => this.input.focus());

    const loc = location();
    this.spaceId = loc.spaceId;
    this.on = loc.on;
    this.root = loc.cwd;
    this.cwd = loc.cwd;
    if (!loc.cwd) {
      this.loading = false;
      this.error = "No folder in active space";
      return;
    }
    cx.spawn(async (cx) => {
      try {
        const res = await listFiles(exec, loc.cwd, loc.on, { ignore: shared("files-tabs.settings")?.quickOpenIgnore, windows: window()?.platform === "windows" });
        this.root = res.root;
        this.files = buildEntries(res.files);
        this.cachedFiles = null;
      } catch (e) {
        this.error = String(e || "Cannot list files");
      } finally {
        this.loading = false;
        cx.notify();
      }
    });
  }

  close() {
    closeOverlay(props().overlay);
  }

  enterDir(dirPath, cx) {
    this.scopeDir = dirPath || "";
    this.filter = "";
    this.input.set_value("");
    this.at = 0;
    this.scroll = 0;
    this.cachedQuery = null;
    this.syncExternal(cx);
    this.input.focus();
    cx.notify();
  }

  enterExternalDir(absDir, cx) {
    const label = shortDir(absDir, this.on, home());
    const next = label === "/" ? "/" : label.replace(/\/+$/, "") + "/";
    this.scopeDir = "";
    this.filter = next;
    this.input.set_value(next);
    this.at = 0;
    this.scroll = 0;
    this.cachedQuery = null;
    this.syncExternal(cx);
    this.input.focus();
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
      const res = await probePath(exec, q, this.on, { windows: window()?.platform === "windows", homeDir: home() });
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

  revealDir(dirPath) {
    if (!dirPath || !this.root || !this.spaceId) return;
    this.close();
    setShared("files-tabs.reveal", {
      spaceId: this.spaceId,
      root: this.root,
      dir: dirPath,
      seq: Date.now(),
    });
    run("layout.show", { id: "panel" });
    run("layout.select", { stack: "panel-body", child: "changes" });
  }

  rows() {
    const q = this.filter.trim();
    const scope = this.scopeDir;
    const direct = !scope && isDirectPath(cleanPathInput(this.filter));
    const cacheable = q && !direct;
    if (cacheable && this.cachedQuery === q && this.cachedScope === scope && this.cachedFiles === this.files) {
      return this.cachedRows;
    }
    const openPaths = new Set(
      Object.values(shared("file-view.slots") ?? {})
        .filter((s) => s?.spaceId === this.spaceId && s?.root === this.root)
        .map((s) => s.path),
    );
    const result = quickRows({ files: this.files, filter: this.filter, scope, openPaths, root: this.root, ext: { query: this.extQuery, result: this.extResult } });
    if (cacheable) {
      this.cachedQuery = q;
      this.cachedScope = scope;
      this.cachedFiles = this.files;
      this.cachedRows = result;
    }
    return result;
  }

  choose(row, secondary, cx) {
    if (!row || !this.spaceId) return;
    const action = rowAction(row, secondary);
    if (action === "enter-external") {
      this.enterExternalDir(row.externalPath, cx);
      return;
    }
    if (action === "reveal" || action === "enter") {
      if (!this.root) return;
      if (action === "reveal") this.revealDir(row.path);
      else this.enterDir(row.path, cx);
      return;
    }
    const target = openTarget(row, { root: this.root, cwd: this.cwd });
    if (!target) return;
    this.close();
    openFileTab({
      spaceId: this.spaceId,
      kind: "file",
      path: target.path,
      root: target.root,
      on: this.on,
      name: row.name,
      pin: secondary,
    });
  }

  render() {
    const t = theme();
    const rows = this.rows();
    const openMap = new Map(
      Object.values(shared("file-view.slots") ?? {})
        .filter((s) => s?.spaceId === this.spaceId && s?.root && s?.path)
        .map((s) => [joinFullPath(s.root, s.path), s]),
    );
    this.at = rows.length ? Math.max(0, Math.min(this.at, rows.length - 1)) : 0;

    const ROW_H = 32;
    const total = rows.length * ROW_H;
    const height = Math.min(360, this.listHeight ?? 360);
    const fixed = total > height;
    const maxScroll = Math.max(0, total - height);
    this.scroll = Math.max(0, Math.min(this.scroll, maxScroll));
    if (rows.length) {
      const top = this.at * ROW_H;
      if (top < this.scroll) this.scroll = top;
      if (top + ROW_H > this.scroll + height) this.scroll = top + ROW_H - height;
    }

    const place = (el, i) =>
      fixed
        ? el.absolute().left(0).right(0).top(i * ROW_H - this.scroll).bottom(height - ((i + 1) * ROW_H - this.scroll))
        : el;
    const visible = (i) => !fixed || ((i + 1) * ROW_H > this.scroll && i * ROW_H < this.scroll + height);

    const scopePrefix = this.scopeDir ? this.scopeDir + "/" : "";
    const rowEl = (r, i) => {
      const on = i === this.at;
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
        .id(`fp-${i}`)
        .mx(4)
        .px(10)
        .h(ROW_H)
        .rounded(7)
        .gap(8)
        .items_center()
        .cursor_pointer()
        .when(on, (el) => el.bg(t.hover))
        .hover((s) => s.bg(t.hover))
        .on_click((e, cx) => this.choose(r, e.click_count >= 2 || Boolean(e.modifiers?.shift), cx))
        .child(
          svg(isDir ? "mods/dg-files/folder.svg" : "mods/files/file.svg")
            .size(14)
            .flex_none()
            .text_color(isDir || openSlot ? t.accent : t.muted),
        )
        .child(
          div()
            .flex_none()
            .max_w(260)
            .truncate()
            .font_medium()
            .text_color(t.foreground)
            .child(isDir ? `${r.name}/` : r.name),
        )
        .child(div().flex_1().min_w(0).truncate().text_size(11.5).text_color(t.dim).child(displayDir))
        .when(isDir && r.count != null, (el) =>
          el.child(
            div()
              .px(5)
              .rounded(4)
              .bg(t.background)
              .border(1)
              .border_color(t.border)
              .text_size(10)
              .text_color(t.dim)
              .child(`${r.count} ${r.count === 1 ? "item" : "items"}`),
          ),
        )
        .when(Boolean(openSlot), (el) =>
          el.child(div().px(5).rounded(4).bg(t.background).border(1).border_color(t.border).text_size(10).text_color(t.dim).child(openSlot.preview ? "preview" : "open")),
        );
    };

    const rootLabel = this.root?.split(/[\\/]/).pop() || "root";
    const crumbs = this.scopeDir ? this.scopeDir.split("/") : [];

    return v_flex()
      .id("file-picker")
      .track_focus(this.handle)
      .w_full()
      .min_h(0)
      .p(18)
      .gap(10)
      .bg(t.popover)
      .text_size(13)
      .on_key_down((e, cx) => {
        const k = e.key;
        if (k === "escape") return this.close();
        if (k === "backspace" && !this.filter && this.scopeDir) {
          this.upDir(cx);
          cx.stop_propagation();
          return;
        }
        if (k === "tab" && rows[this.at]?.kind === "dir") {
          if (rows[this.at].externalPath) this.enterExternalDir(rows[this.at].externalPath, cx);
          else this.enterDir(rows[this.at].path, cx);
          cx.stop_propagation();
          return;
        }
        if (k === "down" || (k === "n" && e.modifiers.control)) {
          if (rows.length) this.at = (this.at + 1) % rows.length;
        } else if (k === "up" || (k === "p" && e.modifiers.control)) {
          if (rows.length) this.at = (this.at + rows.length - 1) % rows.length;
        } else return;
        cx.stop_propagation();
        cx.notify();
      })
      .child(
        h_flex()
          .items_center()
          .gap(8)
          .child(div().flex_1().text_size(15).font_semibold().text_color(t.foreground).child("Quick Open"))
          .child(div().text_size(11).text_color(t.dim).child("Enter: open / enter dir · Shift+Enter: pin / reveal"))
          .child(div().id("fp-esc").px(6).py(2).rounded(5).text_size(11).text_color(t.dim).cursor_pointer().hover((s) => s.bg(t.hover).text_color(t.foreground)).on_click(() => this.close()).child("Esc")),
      )
      .when(Boolean(this.scopeDir), (el) =>
        el.child(
          h_flex()
            .gap(4)
            .items_center()
            .text_size(11.5)
            .child(
              div()
                .id("fp-crumb-root")
                .px(6)
                .py(2)
                .rounded(5)
                .cursor_pointer()
                .bg(t.background)
                .border(1)
                .border_color(t.border)
                .text_color(t.muted)
                .hover((s) => s.bg(t.hover).text_color(t.foreground))
                .on_click((_e, cx) => this.enterDir("", cx))
                .child(rootLabel),
            )
            .children(
              crumbs.flatMap((seg, idx) => {
                const target = crumbs.slice(0, idx + 1).join("/");
                const last = idx === crumbs.length - 1;
                return [
                  div().text_color(t.dim).child("/"),
                  div()
                    .id(`fp-crumb-${idx}`)
                    .px(6)
                    .py(2)
                    .rounded(5)
                    .cursor_pointer()
                    .bg(last ? t.selected : t.background)
                    .border(1)
                    .border_color(t.border)
                    .text_color(last ? t.foreground : t.muted)
                    .hover((s) => s.bg(t.hover).text_color(t.foreground))
                    .on_click((_e, cx) => this.enterDir(target, cx))
                    .child(seg),
                ];
              }),
            )
            .child(div().flex_1())
            .child(div().text_size(10.5).text_color(t.dim).child("Backspace: up")),
        ),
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
          .child(Input.new(this.input).flex_1().h_full().text_size(12.8).text_color(t.foreground)),
      )
      .child(
        v_flex()
          .id("fp-list")
          .on_size_change((size, cx) => {
            this.listHeight = size.height / settings().zoom;
            cx.notify();
          })
          .h(rows.length ? Math.min(360, total) : 44)
          .min_h(0)
          .mb(4)
          .when(fixed, (el) =>
            el.overflow_hidden().on_scroll_wheel((e, cx) => {
              this.scroll = Math.max(0, Math.min(this.scroll - e.delta.y, maxScroll));
              while (this.at < rows.length - 1 && this.at * ROW_H < this.scroll) this.at++;
              while (this.at > 0 && (this.at + 1) * ROW_H > this.scroll + height) this.at--;
              cx.notify();
            }),
          )
          .when(!rows.length, (el) => {
            const direct = !this.scopeDir && isDirectPath(cleanPathInput(this.filter));
            const msg = direct
              ? this.extLoading
                ? "Looking up path…"
                : "No matching files"
              : this.error || (this.loading ? "Indexing files…" : "No matching files");
            return el.child(div().px(10).py(12).text_size(12).text_color(t.dim).child(msg));
          })
          .when(rows.length > 0, (el) => el.children(rows.map((r, i) => (visible(i) ? place(rowEl(r, i), i) : null)).filter(Boolean))),
      );
  }
}
