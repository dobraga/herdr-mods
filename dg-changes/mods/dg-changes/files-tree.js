// The Files tab: a lazy file browser for the focused pane's folder that opens files as main tabs (VS Code preview/pinned).
// Ported from dg-files (dg-files/mods/dg-files/main.js), itself a modified copy of Herdr's `files` mod (Apache-2.0).
// Keep in sync with dg-files: a tree fix goes to both files.
import { div, svg, image } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { spaces, exec as hostExec, watchFolder, window, shared } from "herdr";
import { iconFor, iconPath } from "./icon-for.js";
import { hiddenBy } from "./ignore.js";
import { marksFrom, sortEntries, accordionClose, joinPath } from "./files-model.js";
import { limited } from "./exec-limit.js";

const PER_FOLDER = 500, TOTAL = 5000;
const exec = limited(hostExec);

function activeOpenFile(spaceId, root, on) {
  if (!spaceId || !root) return null;
  const activeTabId = spaces().find((s) => s.id === spaceId)?.tabs?.find((t) => t.active)?.id;
  if (!activeTabId) return null;
  const slots = shared("file-view.slots") ?? {};
  const match = Object.values(slots).find(
    (s) => s?.tabId === activeTabId && s.root === root && (s.on ?? null) === (on ?? null),
  );
  return match?.path ?? null;
}

async function directory(path, on) {
  const windowsDirectory = async () => {
    const r = await exec("powershell", ["-NoProfile", "-Command", "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); & { param($p) @(Get-ChildItem -LiteralPath $p -Force -ErrorAction Stop | Where-Object Name -ne '.git' | Select-Object -First 501 | ForEach-Object { @{ name=$_.Name; dir=($_.PSIsContainer -and (-not ($_.Attributes -band [IO.FileAttributes]::ReparsePoint) -or -not $_.LinkType -or ($_.Target -and [IO.Directory]::Exists(([IO.Path]::Combine([IO.Path]::GetDirectoryName($_.FullName), $_.Target[0])))))) } }) | ConvertTo-Json -Compress } '" + path.replace(/['‘’‚‛]/g, "$&$&") + "'"], { on });
    if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
    const result = JSON.parse(r.stdout || "[]");
    return Array.isArray(result) ? result : [result];
  };
  if (!on && window()?.platform === "windows") return windowsDirectory();
  const script = 'n=0; for p in "$1"/* "$1"/.[!.]* "$1"/..?*; do [ -e "$p" ] || [ -L "$p" ] || continue; name=${p##*/}; [ "$name" = .git ] && continue; if [ -d "$p" ]; then kind=d; else kind=f; fi; printf "%s\\0%s\\0" "$kind" "$name"; n=$((n+1)); [ "$n" -gt 500 ] && break; done; test -d "$1"';
  let r;
  try { r = await exec("sh", ["-c", script, "files", path], { on }); }
  catch (e) {
    if (on && String(e).includes("cannot start sh: program not found")) return windowsDirectory();
    throw e;
  }
  if (r.code !== 0) throw new Error(r.stderr || "Cannot list this folder");
  const fields = r.stdout.split("\0"), out = [];
  for (let i = 0; i + 1 < fields.length; i += 2) out.push({ name: fields[i + 1], dir: fields[i] === "d" });
  return out;
}

// One per panel copy (never in popups). main.js injects the helpers it already has:
// location() -> {cwd, on, space, ...}; key() -> string that changes when the tree must re-root;
// repoStatus(root, on, request, cx, current) -> shared `git status` scan; openFileTab({...}) opens a kind "file" tab;
// openMenu(entry) opens the row context menu, entry = {path, fullPath, spaceId, root, on, name, isDir}
// ("Open with…" shows only when !isDir && !on: `on` is the remote machine, null when local).
export class FileTree {
  constructor({ location, key, repoStatus, openFileTab, openMenu }) {
    this.location = location;
    this.key = key;
    this.repoStatus = repoStatus;
    this.openFileTab = openFileTab;
    this.openMenu = openMenu;
    this.context = null;
    this.saved = new Map();
    this.treeScroll = ScrollHandle.new();
    this.fileSettingsSeed = null;
    this.rowPaths = [];
    this.followKey = null;
    this.scrollTo = null;
    this.entries = new Map();
    this.folders = new Set();
    this.pending = new Set();
    this.marks = {};
    this.revealedDir = null;
    this.pendingReveal = null;
  }

  // The parsed <appHome>/data/files-tabs/settings.json (main.js reads it and seeds files-tabs.settings).
  seedSettings(seed) {
    this.fileSettingsSeed = seed;
  }

  refreshIfDue(cx) {
    const active = window()?.active !== false, context = this.context;
    const refocused = active && this.windowActive === false;
    this.windowActive = active;
    if (!context) return;
    if (refocused && (context.dirtyAt || !context.watch)) context.catchUp = true;
    if (!active || this.loading) return;
    const now = Date.now();
    if (context.catchUp || (context.dirtyAt && now >= context.watchAt) || now >= context.pollAt) this.refresh(cx);
  }

  watch(root, context, cx) {
    if (context.on || context.watch?.root === root) return;
    context.watch?.pending?.cancel();
    const watch = { root };
    context.watch = watch;
    cx.spawn(async (cx) => {
      try {
        while (this.context === context && context.watch === watch) {
          watch.pending = watchFolder(root);
          const paths = await watch.pending;
          if (paths.length && context.watch === watch && this.current(context)) {
            context.dirtyAt = Date.now() + 1;
            this.refreshIfDue(cx);
          }
        }
      } catch {
        if (context.watch === watch) context.watch = null;
      }
    });
  }

  current(context) {
    return this.context === context && this.key() === context.key;
  }

  async loadFolder(path, context) {
    const { on, cwd: root } = context;
    const entries = await directory(path ? `${root}/${path}` : root, on);
    if (!this.current(context) || (path && !this.folders.has(path))) return;
    const used = [...this.entries.entries()].filter(([p]) => p !== path).reduce((n, [, e]) => n + e.length, 0);
    this.entries.set(path, sortEntries(entries.slice(0, Math.max(0, Math.min(PER_FOLDER, TOTAL - used)))));
    if (entries.length > PER_FOLDER || used + entries.length > TOTAL) this.limited = true;
  }

  refresh(cx) {
    const { cwd, on, space } = this.location(), next = this.key();
    const visiting = next !== this.context?.key;
    if (visiting) {
      if (this.context) {
        this.saved.set(this.context.key, { folders: this.folders });
        this.context.watch?.pending?.cancel();
      }
      const saved = this.saved.get(next);
      this.context = { key: next, cwd, on, space, dirtyAt: 0 };
      this.root = cwd;
      this.on = on;
      this.spaceId = space;
      this.entries = new Map();
      this.folders = new Set(saved?.folders);
      this.pending = new Set();
      this.marks = {};
      this.error = null;
      this.limited = false;
      this.loading = false;
      this.revealedDir = null;
      this.scrollTo = null;
      // A reveal stored for another location does not apply to this one.
      if (this.pendingReveal && this.pendingReveal.key !== next) this.pendingReveal = null;
    }
    const context = this.context, now = Date.now();
    if (!cwd) {
      context.catchUp = false;
      context.dirtyAt = 0;
      context.pollAt = now + 10000;
      return;
    }
    if (this.loading) return;
    if (context.catchUp && !context.dirtyAt) context.dirtyAt = now + 1;
    const request = {
      after: visiting ? now + 1 : context.dirtyAt || (context.lastStatus ?? -1) + 1,
      visiting,
      urgent: visiting || context.catchUp,
      allowInactive: visiting,
    };
    context.catchUp = false;
    context.pollAt = context.watchAt = now + 10000;
    this.loading = true;
    this.limited = false;
    cx.spawn(async (cx) => {
      try {
        this.watch(cwd, context, cx);
        const dirtyAtListing = context.dirtyAt;
        for (const path of ["", ...this.folders]) {
          if (!this.current(context)) return;
          await this.loadFolder(path, context);
        }
        const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on }).catch(() => null);
        if (!this.current(context)) return;
        let marks = {};
        let covered = dirtyAtListing;
        if (top?.code === 0) {
          const root = top.stdout.trim();
          const scan = await this.repoStatus(root, on, request, cx, () => this.context === context);
          if (!scan || !this.current(context)) return;
          const { status, started, pollAt, watchAt } = scan;
          context.lastStatus = started;
          context.pollAt = pollAt;
          context.watchAt = watchAt;
          covered = Math.min(dirtyAtListing, started);
          if (request.urgent && request.after > started) context.catchUp = true;
          if (status?.code === 0) marks = marksFrom(status.stdout, root, TOTAL);
        } else {
          context.watchAt = Date.now();
        }
        if (!this.current(context)) return;
        if (context.dirtyAt <= covered) context.dirtyAt = 0;
        this.marks = marks;
        this.error = null;
      } catch (e) { if (this.current(context)) this.error = String(e); }
      finally { if (this.context === context) this.loading = false; cx.notify(); }
    });
  }

  toggle(path, cx) {
    if (this.folders.has(path)) {
      for (const folder of [...this.folders]) if (folder === path || folder.startsWith(path + "/")) {
        this.folders.delete(folder);
        this.entries.delete(folder);
      }
    } else {
      this.collapseOthers(path);
      this.folders.add(path);
      if (!this.entries.has(path) && !this.pending.has(path)) {
        const context = this.context;
        this.pending.add(path);
        cx.spawn(async (cx) => {
          try { await this.loadFolder(path, context); }
          catch (e) { if (this.current(context)) this.error = String(e); }
          finally { if (this.context === context) this.pending.delete(path); cx.notify(); }
        });
      }
    }
    cx.notify();
  }

  // Behaviour toggles from Settings → Files (default on). `shared` is live; the file seeds it after a restart.
  setting(key) {
    const v = shared("files-tabs.settings")?.[key];
    return v === undefined ? this.fileSettingsSeed?.[key] !== false : v !== false;
  }

  // Accordion: opening a folder closes every open folder that is not on its path (or inside it).
  collapseOthers(path) {
    if (!this.setting("accordion")) return;
    for (const folder of accordionClose(this.folders, path)) {
      this.folders.delete(folder);
      this.entries.delete(folder);
    }
  }

  open(path, name, pin) {
    this.openFileTab({
      spaceId: this.spaceId ?? spaces().find((s) => s.active)?.id,
      kind: "file",
      path,
      root: this.root,
      on: this.on,
      name,
      pin,
    });
  }

  rows(prefix, depth, out, t, activePath, inIgnored = false) {
    if (out.length >= TOTAL || depth > 40) return out;
    const settings = shared("files-tabs.settings");
    const hidden = hiddenBy(settings);
    const showIgnored = settings?.showIgnored === true;
    for (const entry of this.entries.get(prefix) ?? []) {
      if (out.length >= TOTAL) break;
      const ignored = hidden(entry.name);
      if (ignored && !showIgnored) continue;
      // An ignored folder dims everything inside it, so its children need no match of their own.
      const dim = inIgnored || ignored;
      const path = prefix ? `${prefix}/${entry.name}` : entry.name;
      const open = this.folders.has(path);
      const mark = this.marks[`${this.root}/${path}`];
      const selected = (!entry.dir && activePath === path) || (entry.dir && this.revealedDir === path);
      this.rowPaths.push(path);
      out.push(
        h_flex()
          .id(`file-${path}`)
          .h(28)
          .flex_none()
          .pl(8 + depth * 18)
          .pr(8)
          .gap(7)
          .items_center()
          .rounded(7)
          .cursor_pointer()
          .when(dim, (el) => el.opacity(0.45).italic())
          .when(selected, (el) => el.bg(t.selected))
          .hover((s) => s.bg(t.hover))
          .on_click((e, cx) => (entry.dir ? this.toggle(path, cx) : this.open(path, entry.name, e.click_count >= 2)))
          .on_mouse_down("right", (_e, cx) => {
            cx.stop_propagation();
            this.openMenu({
              path,
              fullPath: joinPath(this.root, path),
              spaceId: this.spaceId ?? spaces().find((s) => s.active)?.id,
              root: this.root,
              on: this.on,
              name: entry.name,
              isDir: entry.dir,
            });
          })
          .child(entry.dir ? svg(`mods/dg-files/chevron-${open ? "down" : "right"}.svg`).size(12).flex_none().text_color(t.dim) : div().w(12).flex_none())
          .child(
            this.setting("materialIcons")
              ? image(iconPath(iconFor(entry.name, entry.dir, open))).size(16).flex_none()
              : svg(`mods/dg-files/${entry.dir ? "folder" : "file"}.svg`).size(14).flex_none().text_color(t.muted),
          )
          .child(div().flex_1().min_w(0).truncate().child(entry.name))
          .when(Boolean(mark), (el) => el.child(div().text_size(11).text_color(mark === "A" ? t.ansi2 : mark === "D" || mark === "U" ? t.ansi1 : t.blocked).child(mark))),
      );
      if (entry.dir && open) this.rows(path, depth + 1, out, t, activePath, dim);
    }
    return out;
  }

  // rev = revealTarget(...)'s {dir, seq}: main.js already checked space, root and seq.
  // `root` is the root revealTarget used (rev.root also works); dir is relative to it.
  // Applied in the next body(), after any re-root, as dg-files did (refresh, then reveal).
  // Dropped if the location (key) changed since this call, or if the tree's root is not `root`.
  applyReveal(rev, root = rev?.root) {
    if (rev?.dir) this.pendingReveal = { dir: rev.dir, seq: rev.seq, root: root ?? null, key: this.key() };
  }

  // Expands every folder down to relDir (loading the ones not fetched yet).
  expandDir(relDir, cx) {
    this.collapseOthers(relDir);
    const parts = relDir.split("/").filter(Boolean);
    const toLoad = [];
    let acc = "";
    for (const part of parts) {
      acc = acc ? `${acc}/${part}` : part;
      this.folders.add(acc);
      if (!this.entries.has(acc) && !this.pending.has(acc)) toLoad.push(acc);
    }
    if (toLoad.length && this.context) {
      const context = this.context;
      for (const f of toLoad) this.pending.add(f);
      cx.spawn(async (cx) => {
        try {
          for (const f of toLoad) {
            if (!this.current(context)) return;
            await this.loadFolder(f, context);
          }
        } catch {}
        finally {
          if (this.context === context) {
            for (const f of toLoad) this.pending.delete(f);
          }
          cx.notify();
        }
      });
    }
  }

  // The scrolling tree with its empty, error and limit lines (the panel draws the header).
  body(t, cx) {
    if (this.key() !== this.context?.key) this.refresh(cx);
    else this.refreshIfDue(cx);
    const rev = this.pendingReveal;
    if (rev && (rev.key !== this.context?.key || (rev.root && rev.root !== this.root))) this.pendingReveal = null;
    else if (rev && this.root) {
      this.revealedDir = rev.dir;
      this.pendingReveal = null;
      this.expandDir(rev.dir, cx);
    }
    const activeSpaceId = this.spaceId ?? spaces().find((s) => s.active)?.id;
    const activePath = activeOpenFile(activeSpaceId, this.root, this.on);
    // Follow the active file tab (preview or pinned): expand its folders and scroll it into view, once per switch.
    const activeTabId = spaces().find((s) => s.id === activeSpaceId)?.tabs?.find((t) => t.active)?.id;
    const followKey = activePath ? `${activeTabId}|${this.root}|${activePath}` : null;
    if (followKey && followKey !== this.followKey && this.setting("followActive")) {
      this.followKey = followKey;
      this.scrollTo = activePath;
      const dir = activePath.split("/").slice(0, -1).join("/");
      if (dir) this.expandDir(dir, cx);
    }
    this.rowPaths = [];
    const rowEls = this.rows("", 0, [], t, activePath);
    if (this.scrollTo) {
      const idx = this.rowPaths.indexOf(this.scrollTo);
      if (idx >= 0) {
        this.treeScroll.scroll_to_item(idx);
        this.scrollTo = null;
      }
    }
    return v_flex()
      .id("files-tree")
      .track_scroll(this.treeScroll)
      .flex_1()
      .min_h(0)
      .overflow_y_scrollbar()
      .p(6)
      .children(rowEls)
      .when(Boolean(this.error) || !this.entries.get("")?.length, (el) =>
        el.child(div().p(8).text_size(12).text_color(t.dim).child(this.error || (this.loading ? "Loading files…" : this.root ? "No files" : "No folder"))),
      )
      .when(this.limited, (el) => el.child(div().p(8).text_size(11).text_color(t.dim).child("File list limited to 500 entries per folder and 5,000 total")));
  }
}
