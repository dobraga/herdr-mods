// Git changes sidebar: lists changed files, commits, and opens diffs in main tabs (VS Code preview/pinned).
// Multirepo: when the space folder holds several Git repos, each one gets its own collapsible block.
import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Scrollbar, VirtualListScrollHandle } from "gpui-base";
import { spaces, panes, focused, exec as hostExec, watchFolder, theme, run, shared, setShared, props, openOverlay, closeOverlay, notify, window, appHome, readTextFile, writeTextFile } from "herdr";
import { normalizeRemoteSlug, discoverRepoRoots, repoName } from "./repos.js";
import { sameTarget, retarget } from "./slots.js";
import { newHistory, sync, loadMore, detail, resolve, FILES } from "./history.js";
import { historyBody } from "./history-view.js";
import { parseMode, revealTarget, repoFor, folderName, takeAsk, modeForSide, chipsForSide } from "./files-model.js";
import { gitChipOptions } from "./git-chips.js";
import { FileTree } from "./files-tree.js";
import { QuickOpen } from "./quick-open-panel.js";
import { rgArgs, gitGrepArgs, parseOutput, groupByFile, highlightRanges } from "./search.js";
import { searchBody } from "./search-view.js";
import { WC, panel, header, iconButton, segmented, pill, meta, statusLetter, caption, emptyState, button } from "./look.js";
import { limited, isBusy } from "./exec-limit.js";

const exec = limited(hostExec, { max: 4 });

// "files" | "changes" | "history" | "search" (MODES in files-model.js), kept in localStorage except "search" (a restart
// never opens in Search); the History repo choice is not persisted either.
const MODE_KEY = "dg-changes.mode";
const MIN_QUERY = 2, DEBOUNCE_MS = 150, EXEC_TIMEOUT_MS = 10000;
const INSTALL_RG = "Install ripgrep (rg) to search outside a git repo";
const errText = (e) => String(e?.message ?? e);
const isTimeout = (e) => /timed? ?out/i.test(errText(e));
// exec rejects when the program cannot start; a missing working folder is a real error, so only the program counts.
const isMissing = (e) => !isTimeout(e) && /program not found|cannot start|ENOENT/i.test(errText(e));
const firstLine = (s) => String(s ?? "").split("\n").map((x) => x.trim()).find(Boolean) ?? "";
const readMode = () => { try { return parseMode(localStorage.getItem(MODE_KEY)); } catch { return "files"; } };
// The last commit-file click, so a second click on the same file within 400 ms pins its tab.
let lastFileClick = { key: null, at: 0 };

function joinPath(root, rel) {
  if (!root) return rel;
  const sep = root.includes("\\") && !root.includes("/") ? "\\" : "/";
  return `${root.replace(/[\\/]+$/, "")}${sep}${rel}`;
}

// The panels share data in one VM, but their host tasks belong to separate copies.
const scans = globalThis[Symbol.for("herdr.repoStatus.v2")] ??= new Map();

async function repoStatus(root, on, { after, visiting, urgent, allowInactive }, cx, current) {
  const repo = JSON.stringify([on, root]), now = Date.now();
  for (const [key, scan] of scans) {
    if (scan.pollAt <= now || (!scan.pollAt && scan.task.is_done())) scans.delete(key);
  }
  while (current()) {
    let scan = scans.get(repo);
    const pending = scan && !scan.pollAt && !scan.task.is_done();
    const reusable = scan?.status?.code === 0 && Date.now() < scan.pollAt
      && (scan.started >= after || (!urgent && Date.now() < scan.watchAt));
    if (!reusable && (!pending || (visiting && scan.started !== undefined && scan.started < after))) {
      if (!allowInactive && window()?.active === false) return null;
      const next = {};
      next.task = cx.spawn(async cx => {
        await cx.sleep(25); // Let both listeners for a watch batch join before starting Git.
        if (!allowInactive && window()?.active === false) return;
        next.started = Date.now();
        try {
          next.status = await exec("git", ["--no-optional-locks", "-c", "core.fsmonitor=false", "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all"], { cwd: root, on });
        } catch (error) {
          next.error = error;
        } finally {
          const finished = Date.now(), duration = finished - next.started;
          const delay = duration < 500 ? 0 : Math.min(60000, 5 * duration);
          next.watchAt = finished + delay;
          next.pollAt = finished + Math.max(10000, delay);
          if (next.status?.code !== 0 && scans.get(repo) === next) scans.delete(repo);
        }
      });
      scans.set(repo, next);
      scan = next;
    }
    // Resume through our own host task, so another copy's close cannot cancel our follow-up work.
    while (current() && !scan.pollAt && !scan.task.is_done()) await cx.sleep(50);
    if (!current()) return null;
    if (!scan.pollAt) continue; // The scanning copy closed or reloaded.
    return scan;
  }
  return null;
}

function location() {
  const space = spaces().find((s) => s.active), live = focused();
  // With no terminal in the shown space, focused() can still report the previous space's pane: ignore it.
  const f = live && space && live.space !== space.id ? null : live;
  // A folder with no space was clicked in the sidebar (until another space or pane is shown).
  const pv = shared("space-folders.preview");
  if (pv && pv.space === (space?.id ?? null) && pv.pane === (live?.pane ?? null)) return { cwd: pv.path, folder: pv.path, on: pv.on, space: space?.id };
  const allPanes = panes();
  const pane = f?.pane ? allPanes.find((p) => p.pane === f.pane) : null;
  const on = f?.pane === null ? (f.terminal?.includes("/") ? f.terminal.split("/")[0] : null) : space?.machine ?? null;
  const spaceTabIds = new Set((space?.tabs ?? []).map((t) => t.id));
  const fallbackCwd = allPanes.find((p) => spaceTabIds.has(p.tab) && p.cwd)?.cwd;
  return { cwd: pane?.cwd || f?.cwd || fallbackCwd || space?.folder, folder: space?.folder, on, space: space?.id };
}
const key = () => JSON.stringify(location());
const newSearchState = () => ({ query: "", matchCase: false, word: false, regex: false, results: null, error: null, busy: false, cursor: -1, folded: new Set(), seq: 0, rev: 0, version: 0, reveal: false, scroll: VirtualListScrollHandle.new() });
// Reads write nothing under .git (no index refresh or lock, no fsmonitor cookie):
// the folder watch would see it, and every refresh would start the next one.
const AUTO_FETCH_MS = 5 * 60 * 1000; // background `git fetch` so the ↓/↑ indicators stay current
const BUSY_RETRY_MS = 2000; // after a refresh refused as busy (exec-limit.js)
const READ = ["--no-optional-locks", "-c", "core.fsmonitor=false", "-c", "diff.autoRefreshIndex=false"];

// `line` (with `query`) also writes slot.jump {path, line, query, seq} so dg-file-view scrolls to the match; a reused slot is always rewritten.
// A file always opens as a tab in the main area, so Terminals is shown (a page may be open beside the side bar).
function openFileTab(args) {
  openFileTabIn(args);
  if (args.spaceId && args.root && args.path) run("dg-nav.view:terminals");
}

function openFileTabIn({ spaceId, kind, path, root, on, name, pin, stage = null, commit = null, line = null, query = "" }) {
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

  const target = { kind, path, root, on, stage, commit, name };
  const withJump = (slot) => {
    if (line) slot.jump = { path, line, query, seq: Math.max(Date.now(), (slot.jump?.seq ?? 0) + 1) };
    return slot;
  };
  const existing = Object.values(slots).find((s) => isLiveInSpace(s) && sameTarget(s, target));
  if (existing) {
    if (pin && existing.preview) {
      existing.preview = false;
      existing.updatedAt = now;
      changed = true;
    }
    if (line) {
      withJump(existing);
      changed = true;
    }
    if (changed) setShared("file-view.slots", slots);
    if (existing.tabId) run("tab.select", { id: existing.tabId });
    return;
  }

  const previewSlot = Object.values(slots).find((s) => isLiveInSpace(s) && s.preview);
  if (previewSlot) {
    withJump(Object.assign(previewSlot, retarget(target), { preview: !pin, updatedAt: now }));
    setShared("file-view.slots", slots);
    if (previewSlot.tabId) {
      run("tab.rename", { id: previewSlot.tabId, name });
      run("tab.select", { id: previewSlot.tabId });
    }
    return;
  }

  const slotId = `fv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = withJump({ spaceId, tabId: null, ...retarget(target), preview: !pin, updatedAt: now });
  slots[slotId] = entry;
  setShared("file-view.slots", slots);
  run("tab.new", { name, space: spaceId, mod: "dg-file-view", props: { slotId, ...entry, beforeTabs: [...spaceTabIds] } });
}

function activeOpenDiff(spaceId, root, on) {
  if (!spaceId || !root) return null;
  const activeTabId = spaces().find((s) => s.id === spaceId)?.tabs?.find((t) => t.active)?.id;
  if (!activeTabId) return null;
  const slots = shared("file-view.slots") ?? {};
  const match = Object.values(slots).find(
    (s) => s?.tabId === activeTabId && s.root === root && s.kind === "diff" && (s.on ?? null) === (on ?? null),
  );
  return match ? { path: match.path, stage: match.stage ?? null, sha: match.commit?.sha ?? null } : null;
}

export default class ChangesTabs extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.navSide = null; // the rail's side-bar panel (shared "nav.view".side): files or changes
    if (p.contextMenu) {
      this.contextMenu = { ...p.contextMenu, overlay: p.overlay };
      return;
    }
    if (p.branchMenu) {
      this.branchMenu = { ...p.branchMenu, overlay: p.overlay };
      this.query = "";
      this.filterInput = InputState.new({ placeholder: "Filter branches…" });
      this.filterInput.on("change", (_e, cx) => { this.query = this.filterInput.value().trim().toLowerCase(); cx.notify(); });
      return;
    }
    this.offSleep = exec.useSleep((ms) => cx.sleep(ms));
    this.repos = [];
    this.inputs = new Map(); // root -> InputState (survives context changes, so a typed message is not lost)
    this.collapsed = {}; // root -> bool; unset = collapsed only when the repo has no changes
    this.syncAction = null; // { root, action }
    this.mode = readMode();
    this.history = newHistory(); // one repo's commit history (history.js), shown in History mode
    this.historyRoot = null; // the repo History shows; null = the focused repo
    this.historyScroll = VirtualListScrollHandle.new();
    this.acx = cx; // init's AsyncContext: the history list's item clicks get no cx of their own
    // Search mode (search.js, search-view.js): one search state per panel copy.
    this.search = newSearchState();
    this.searchBySpace = new Map(); // space id -> {search, mode}: what each project was left showing
    this.searchInput = InputState.new({ placeholder: "Search in project" });
    this.searchInput.on("change", (_e, cx) => {
      if (this.restoringSearch) return;
      this.search.query = this.searchInput.value();
      this.scheduleSearch(cx);
      cx.notify();
    });
    this.searchInput.on("submit", (e, cx) => {
      const pin = Boolean(e?.shift || e?.secondary || e?.modifiers?.shift || e?.modifiers?.control || e?.modifiers?.platform);
      this.chooseSearch(this.search.cursor, pin);
    });
    // Enter in the query field runs through submit alone; the key handler's Enter branch only runs while the field is not focused.
    this.searchFocused = false;
    this.searchInput.on("focus", () => { this.searchFocused = true; });
    this.searchInput.on("blur", () => { this.searchFocused = false; });
    this.askAt = 0; // the dg-changes.ask already applied (takeAsk)
    this.askPane = null; // the pane that had the keyboard when Search was asked for; Esc gives it back
    this.handle = cx.focus_handle();
    // The Files tab's tree (files-tree.js): one per panel copy, never in popups.
    this.tree = new FileTree({ location, key, repoStatus, openFileTab, openMenu: (entry) => this.openMenu(entry) });
    // Quick Open in the Files tab (quick-open-panel.js): the "Go to file" field and its list, shown instead of the tree.
    this.quick = new QuickOpen({
      exec,
      location,
      openFileTab,
      reveal: (dir, root) => {
        const loc = location(), spaceId = loc.space ?? spaces().find((s) => s.active)?.id;
        const r = revealTarget({ spaceId, root, dir, seq: Date.now() }, { spaceId, root: loc.cwd });
        if (r) this.tree.applyReveal(r, loc.cwd);
      },
      giveBack: () => {
        if (!this.askPane) return false;
        run("pane.focus", { pane: this.askPane });
        return true;
      },
    });
    // files-tabs.reveal records written before this copy started are stale (kept in shared.json).
    this.revealSince = Date.now();
    this.revealApplied = 0;
    this.loadSettingsSeed();
    this.refresh(cx);
    cx.timer.every(500, (cx) => {
      this.refreshIfDue(cx);
      if (this.mode === "files") this.tree.refreshIfDue(cx);
    });
    cx.timer.every(30000, (cx) => this.autoFetch(cx));
  }

  close() { this.offSleep?.(); }

  // Seeds files-tabs.settings from <appHome>/data/files-tabs/settings.json after a restart (as dg-files did), in every mode.
  async loadSettingsSeed() {
    try {
      const parsed = JSON.parse((await readTextFile(`${appHome()}/data/files-tabs/settings.json`)) || "{}");
      if (shared("files-tabs.settings") === undefined) setShared("files-tabs.settings", parsed);
      this.tree.seedSettings(parsed);
    } catch {}
  }

  // The eye in the Files header: show the entries "Ignored names" hides, dimmed. Shared live and saved with the Files settings.
  toggleShowIgnored(cx) {
    const next = { ...(shared("files-tabs.settings") ?? {}), showIgnored: shared("files-tabs.settings")?.showIgnored !== true };
    setShared("files-tabs.settings", next);
    cx.notify();
    cx.spawn(async () => {
      try {
        const file = `${appHome()}/data/files-tabs/settings.json`;
        const raw = await readTextFile(file);
        await writeTextFile(file, JSON.stringify({ ...JSON.parse(raw || "{}"), showIgnored: next.showIgnored }, null, 2) + "\n", raw);
      } catch {}
    });
  }

  // Right-click on a Files tree row: dg-changes' own context-menu popup ("Open with…" only for a local file).
  openMenu(entry) {
    openOverlay({
      mod: "dg-changes",
      kind: "popup",
      width: 190,
      height: !entry.isDir && !entry.on ? 108 : 76,
      props: { contextMenu: entry },
    });
  }

  // Quiet background fetch (no notification, no error note) for repos with an upstream, at most once per AUTO_FETCH_MS.
  autoFetch(cx) {
    const state = this.state;
    if (!state || window()?.active === false || this.busy || this.loading || this.fetching || this.context !== key()) return;
    const now = Date.now(), on = this.on;
    state.fetchedAt ??= new Map();
    const due = this.repos.filter((r) => !r.error && r.hasUpstream && now - (state.fetchedAt.get(r.root) ?? 0) >= AUTO_FETCH_MS);
    if (!due.length) return;
    this.fetching = true;
    cx.spawn(async (cx) => {
      try {
        for (const r of due) {
          if (!this.current(state)) break;
          state.fetchedAt.set(r.root, Date.now());
          await exec("git", ["fetch", "--prune"], { cwd: r.root, on, timeout: 60000 }).catch(() => null);
        }
      } finally {
        this.fetching = false;
        if (this.current(state)) this.refresh(cx, true);
        cx.notify();
      }
    });
  }

  inputFor(root) {
    let input = this.inputs.get(root);
    if (!input) {
      input = InputState.new({ placeholder: "Commit message" });
      let had = false;
      input.on("change", (_e, cx) => {
        const has = Boolean(input.value().trim());
        if (had !== has) { had = has; cx.notify(); }
      });
      input.on("submit", (_e, cx) => { const r = this.repos.find((x) => x.root === root); if (r) this.commit(r, cx); });
      input.on("focus", (_e, cx) => { this.typing = root; cx.notify(); });
      input.on("blur", (_e, cx) => { if (this.typing === root) this.typing = null; cx.notify(); });
      this.inputs.set(root, input);
    }
    return input;
  }

  // Read-only: render must never create state (InputState.new is forbidden during render). refresh() creates the inputs.
  message(r) { return this.inputs.get(r.root)?.value().trim() ?? ""; }

  refreshIfDue(cx) {
    const active = window()?.active !== false, state = this.state;
    const refocused = active && this.windowActive === false;
    this.windowActive = active;
    if (!state) return;
    if (refocused && (state.dirty.size || !state.watches.size)) state.catchUp = true;
    if (!active || this.loading || this.busy) return;
    const now = Date.now();
    if (state.catchUp || (state.dirty.size && now >= state.watchAt) || now >= state.pollAt) this.refresh(cx);
  }

  watch(root, state, cx) {
    if (state.on || state.watches.has(root)) return;
    const watch = { root };
    state.watches.set(root, watch);
    cx.spawn(async (cx) => {
      try {
        while (this.state === state && state.watches.get(root) === watch) {
          watch.pending = watchFolder(root);
          const paths = await watch.pending;
          if (paths.length && state.watches.get(root) === watch && this.current(state)) {
            state.dirty.set(root, Date.now() + 1);
            this.refreshIfDue(cx);
          }
        }
      } catch {
        if (state.watches.get(root) === watch) state.watches.delete(root);
      }
    });
  }

  current(state) {
    return this.state === state && key() === state.key;
  }

  // Reads one repo. Never throws: a broken repo shows its error in its own block and does not hide the others.
  async loadRepo(root, on, state, request, cx, scans) {
    const git = (args) => exec("git", [...READ, ...args], { cwd: root, on });
    const base = { root, name: repoName(root), files: [], branch: null, head: null, repoSlug: null, ahead: 0, behind: 0, hasUpstream: false, hasHead: false, limited: false, error: null };
    try {
      const after = request.visiting || request.force ? Date.now() + 1 : state.dirty.get(root) || (state.last.get(root) ?? -1) + 1;
      const scan = await repoStatus(root, on, { ...request, after }, cx, () => this.current(state));
      if (!scan || !this.current(state)) return null;
      scans.push(scan);
      const { status, started } = scan;
      state.last.set(root, started);
      if ((state.dirty.get(root) ?? 0) <= started) state.dirty.delete(root);
      if (request.urgent && after > started) state.catchUp = true;
      if (scan.error) throw scan.error;
      if (status.code !== 0) throw new Error(status.stderr);
      const head = await git(["rev-parse", "--verify", "HEAD"]);
      const branchRes = await git(["rev-parse", "--abbrev-ref", "HEAD"]);
      const remoteRes = await git(["config", "--get", "remote.origin.url"]);
      const branch = branchRes.code === 0 ? branchRes.stdout.trim() : null;
      const repoSlug = remoteRes.code === 0 ? normalizeRemoteSlug(remoteRes.stdout) : null;
      let ahead = 0, behind = 0, hasUpstream = false;
      if (head.code === 0) {
        const abRes = await git(["rev-list", "--left-right", "--count", "@{u}...HEAD"]);
        if (abRes.code === 0) {
          const [b, a] = abRes.stdout.trim().split(/\s+/);
          behind = Number(b) || 0;
          ahead = Number(a) || 0;
          hasUpstream = true;
        }
      }
      const readStats = async (args) => {
        const r = await git(["diff", ...args, "--numstat", "-z", "--no-renames"]);
        if (r.code !== 0) throw new Error(r.stderr);
        const out = {};
        for (const entry of r.stdout.split("\0")) {
          const [a, d, ...parts] = entry.split("\t");
          if (parts.length) out[parts.join("\t")] = { add: Number(a) || 0, del: Number(d) || 0, binary: a === "-" };
        }
        return out;
      };
      const entries = status.stdout.split("\0").filter(Boolean);
      // Numstat only matters for tracked entries; skip both diffs when everything is untracked.
      const tracked = entries.slice(0, 1000).some((entry) => !entry.startsWith("??"));
      const stagedStats = tracked ? await readStats(["--cached"]) : {}, workStats = tracked ? await readStats([]) : {};
      const letter = (c, fresh) => (c === "D" ? "D" : fresh || c === "A" ? "A" : "M");
      const files = [];
      for (const entry of entries.slice(0, 1000)) {
        const xy = entry.slice(0, 2), path = entry.slice(3), fresh = xy === "??";
        const conflict = xy.includes("U") || xy === "AA" || xy === "DD";
        if (conflict) { files.push({ path, status: "U", section: "changes", fresh, add: 0, del: 0 }); continue; }
        if (!fresh && xy[0] !== " ") files.push({ path, status: letter(xy[0], false), section: "staged", fresh: false, add: 0, del: 0, ...stagedStats[path] });
        if (fresh || xy[1] !== " ") files.push({ path, status: letter(xy[1], fresh), section: "changes", fresh, add: 0, del: 0, ...workStats[path] });
      }
      return { ...base, files, branch, head: head.code === 0 ? head.stdout.trim() : null, repoSlug, ahead, behind, hasUpstream, hasHead: head.code === 0, limited: entries.length > 1000 };
    } catch (e) {
      if (isBusy(e)) { const prev = this.on === on ? this.repos.find((x) => x.root === root && !x.error) : null; return { ...(prev ?? base), busy: true }; }
      return { ...base, error: String(e) };
    }
  }

  refresh(cx, force = false) {
    const { cwd, on, space, folder } = location(), context = key();
    const visiting = context !== this.context;
    if (visiting) {
      if (this.state) for (const w of this.state.watches.values()) w.pending?.cancel();
      this.context = context;
      this.state = { key: context, on, dirty: new Map(), last: new Map(), watches: new Map(), catchUp: false, pollAt: 0, watchAt: 0 };
      this.spaceId = space;
      this.repos = [];
      this.error = null;
      this.note = null;
      this.pendingDiscard = null;
      this.loading = false;
      this.historyRoot = null; // the History repo choice lives per context
      if (this.searchSpace === undefined || (space ?? null) !== this.searchSpace) this.switchSearchSpace(space ?? null, cx);
    }
    const state = this.state, now = Date.now();
    if (!cwd) {
      state.catchUp = false;
      state.dirty.clear();
      state.pollAt = now + 10000;
      return;
    }
    if (this.loading || this.busy) return;
    const request = { visiting, force, urgent: force || visiting || state.catchUp, allowInactive: force || visiting };
    state.catchUp = false;
    state.pollAt = state.watchAt = now + 10000;
    this.loading = true;
    this.waiting = false;
    cx.spawn(async (cx) => {
      try {
        const roots = await discoverRepoRoots(exec, { cwd, folder, on });
        if (!this.current(state)) return;
        if (!roots.length) { this.repos = []; this.error = "Not a git repository"; return; }
        const scans = [];
        const loaded = await Promise.all(roots.map((root) => this.loadRepo(root, on, state, request, cx, scans)));
        if (!this.current(state) || loaded.some((r) => !r)) return;
        // A repo whose folder was deleted (a removed worktree) is not listed; if none is left, say so.
        const gone = (r) => r.error && /No such file or directory/.test(r.error);
        const repos = loaded.some((r) => !gone(r)) ? loaded.filter((r) => !gone(r)) : loaded;
        if (scans.length) {
          state.pollAt = Math.min(...scans.map((x) => x.pollAt));
          state.watchAt = Math.min(...scans.map((x) => x.watchAt));
        }
        if (repos.some((r) => r.busy)) state.pollAt = Math.min(state.pollAt, Date.now() + BUSY_RETRY_MS);
        for (const r of repos) this.inputFor(r.root);
        this.on = on;
        this.repos = repos;
        this.error = null;
        for (const r of repos) if (!r.error) this.watch(r.root, state, cx);
        // History has no timer or watch of its own: it follows this refresh.
        if (window()?.active !== false) this.syncHistory(cx);
      } catch (e) { if (this.current(state)) { if (isBusy(e)) { state.pollAt = Date.now() + BUSY_RETRY_MS; this.waiting = !this.repos.length; } else this.error = String(e); } }
      finally { if (this.state === state) this.loading = false; cx.notify(); }
    });
  }

  // Lists local branches plus remote-only ones (newest first) and opens the picker popup.
  openBranchMenu(r, cx) {
    if (this.busy || this.loading || this.context !== key()) return;
    const on = this.on;
    cx.spawn(async (cx) => {
      try {
        const res = await exec.user("git", [...READ, "for-each-ref", "--sort=-committerdate", "--format=%(refname)", "refs/heads", "refs/remotes/origin"], { cwd: r.root, on });
        if (res.code !== 0) throw new Error((res.stderr || "").trim() || "git for-each-ref failed");
        const locals = [], remotes = [];
        for (const ref of res.stdout.split("\n").map((l) => l.trim()).filter(Boolean)) {
          if (ref.startsWith("refs/heads/")) locals.push(ref.slice(11));
          else if (ref.startsWith("refs/remotes/origin/")) {
            const name = ref.slice(20);
            if (name !== "HEAD") remotes.push(name);
          }
        }
        const branches = [
          ...locals.map((name) => ({ name, remote: false })),
          ...remotes.filter((n) => !locals.includes(n)).map((name) => ({ name, remote: true })),
        ];
        openOverlay({
          mod: "dg-changes",
          kind: "popup",
          width: 280,
          height: Math.min(branches.length, 9) * 28 + 58 + 56, // + room for the switch error line
          props: { branchMenu: { root: r.root, repoName: r.name, on, current: r.branch, branches } },
        });
      } catch (e) {
        this.note = `${r.name}: could not list branches: ${e}`;
        cx.notify();
      }
    });
  }

  openTab(args) { openFileTab(args); }

  pick(r, path, pin, stage) {
    const name = (path.split("/").pop() || path) + (stage === "staged" ? " (staged)" : "");
    this.openTab({
      spaceId: this.spaceId ?? spaces().find((s) => s.active)?.id,
      kind: "diff",
      path,
      root: r.root,
      on: this.on,
      stage,
      name,
      pin,
    });
  }

  // A click on the Git chip row: Changes and History are this panel's modes, PRs is the rail's other Git panel.
  pickGitChip(value, cx) {
    if (value === "prs") run("dg-nav.view:prs");
    else this.setMode(value, cx);
  }

  setMode(mode, cx) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.askPane = null; // a chip click ends any ask: a later Esc must not return to a stale pane
    if (mode !== "files") this.quick.close();
    if (mode !== "search") { try { localStorage.setItem(MODE_KEY, mode); } catch {} }
    this.syncHistory(cx);
    if (mode === "search") this.enterSearch(cx);
    cx.notify();
  }

  // ---- Search mode (the Search chip, or Ctrl+Shift+F through dg-tabs and shared "dg-changes.ask")

  // Entering Search: a query typed earlier whose search never ran (the mode changed meanwhile) runs now.
  enterSearch(cx) {
    const s = this.search;
    if (s.query.length >= MIN_QUERY && !s.results && !s.error && !s.busy) this.scheduleSearch(cx);
  }

  // Another project: park this one's search and screen, bring back the new one's (or a clean search and the saved mode).
  switchSearchSpace(space, cx) {
    const first = this.searchSpace === undefined;
    if (!first) this.searchBySpace.set(this.searchSpace, { search: this.search, mode: this.mode });
    this.searchSpace = space;
    if (first) return;
    const saved = this.searchBySpace.get(space);
    this.search = saved?.search ?? newSearchState();
    this.restoringSearch = true;
    try { this.searchInput.set_value(this.search.query); } finally { this.restoringSearch = false; }
    const mode = saved ? saved.mode : this.mode === "search" ? readMode() : this.mode;
    if (mode !== this.mode) this.setMode(mode, cx);
    else if (mode === "search") this.enterSearch(cx);
  }

  scheduleSearch(cx) {
    const s = this.search, id = ++s.seq;
    if (s.query.length < MIN_QUERY) {
      s.results = null;
      s.error = null;
      s.busy = false;
      s.cursor = -1;
      s.rev++;
      return;
    }
    s.busy = true;
    cx.timer.after(DEBOUNCE_MS, (cx) => {
      if (id !== s.seq) return;
      if (this.mode !== "search") { s.busy = false; return; }
      this.runSearch(cx);
    });
  }

  // One search at a time: a request that arrives meanwhile waits, and then only the latest query runs.
  runSearch(cx) {
    const s = this.search;
    if (this.searching) { this.searchPending = true; return; }
    this.searching = true;
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          this.searchPending = false;
          const id = s.seq;
          const p = { query: s.query, matchCase: s.matchCase, regex: s.regex, word: s.word };
          if (p.query.length < MIN_QUERY) break;
          const cfg = shared("files-tabs.settings"), list = cfg?.quickOpenIgnore;
          // undefined = search.js default list, [] = no excludes (toggle off).
          p.ignore = cfg?.ignoreEverywhere === false ? [] : Array.isArray(list) ? list : undefined;
          const loc = location();
          let out;
          try {
            out = loc.cwd ? await this.grep(p, loc) : { error: "No folder in active space" };
          } catch (e) {
            out = { error: isTimeout(e) ? "Search timed out after 10 s, refine the query" : errText(e) };
          }
          if (id === s.seq) {
            try { this.applySearch(p, out, loc); }
            catch (e) { s.results = null; s.error = errText(e); }
            s.busy = false;
            cx.notify();
          }
          if (!this.searchPending) break;
        }
      } finally {
        this.searching = false;
        cx.notify();
      }
    });
  }

  applySearch(p, out, loc) {
    const s = this.search;
    s.cursor = -1;
    s.folded = new Set();
    s.rev++;
    if (out.error) { s.results = null; s.error = out.error; return; }
    s.error = null;
    const groups = groupByFile(out.matches), rows = [], matchRows = [];
    for (const g of groups) {
      rows.push({ kind: "head", g });
      for (const m of g.matches) { matchRows.push(rows.length); rows.push({ kind: "match", g, m }); }
    }
    s.results = { version: ++s.version, params: p, rows, matchRows, count: out.matches.length, files: groups.length, capped: out.capped, partial: Boolean(out.partial), root: out.root, cwd: loc.cwd, on: loc.on ?? null, space: loc.space };
    if (matchRows.length) { s.cursor = matchRows[0]; s.reveal = true; }
  }

  // Runs rg, or git grep when rg cannot start, from the git toplevel of the folder (else the folder itself).
  // Returns {matches, capped, partial, root} or {error}.
  async grep(p, loc) {
    const on = loc.on ?? null;
    const s = this.search, ck = JSON.stringify([loc.cwd, on]);
    if (s.rootKey !== ck) {
      let root = loc.cwd;
      try {
        const top = await exec.user("git", ["rev-parse", "--show-toplevel"], { cwd: loc.cwd, on });
        if (top?.code === 0 && top.stdout.trim()) root = top.stdout.trim();
      } catch {}
      s.rootKey = ck;
      s.root = root;
    }
    const root = s.root, opts = { cwd: root, on, timeout: EXEC_TIMEOUT_MS };
    const base = { query: p.query, matchCase: p.matchCase, regex: p.regex, word: p.word, ignore: p.ignore };
    const done = (o) => (o.error ? o : { ...o, root });
    if (!this.rgMissing) {
      let r = null;
      try {
        // The explicit "." keeps rg from reading stdin when stdin is a pipe.
        r = await exec.user("rg", [...rgArgs(base), "."], opts);
      } catch (e) {
        if (!isMissing(e)) throw e;
      }
      if (r && r.code !== 127) {
        if (r.code === 1) return done({ matches: [], capped: false });
        if (r.code === 0) return done(parseOutput(r.stdout, "rg", { ignore: p.ignore }));
        if (r.code === 2 && r.stdout.trim()) return done({ ...parseOutput(r.stdout, "rg", { ignore: p.ignore }), partial: true });
        return { error: firstLine(r.stderr) || (r.code === 2 ? "Search failed" : `rg exited with code ${r.code}`) };
      }
      this.rgMissing = true;
    }
    let g = null;
    try {
      g = await exec.user("git", gitGrepArgs(base), opts);
    } catch (e) {
      if (!isMissing(e)) throw e;
    }
    if (!g || g.code === 127) return { error: INSTALL_RG };
    if (g.code === 0 || g.code === 1) return done(g.code === 1 ? { matches: [], capped: false } : parseOutput(g.stdout, "git", { ignore: p.ignore }));
    if (/not a git repository/i.test(g.stderr)) return { error: INSTALL_RG };
    return { error: firstLine(g.stderr) || `git grep exited with code ${g.code}` };
  }

  // The match rows whose file is not folded, in order.
  visibleMatches() {
    const s = this.search;
    return (s.results?.matchRows ?? []).filter((i) => !s.folded.has(s.results.rows[i].g.path));
  }

  moveSearch(d) {
    const s = this.search, vis = this.visibleMatches();
    if (!vis.length) return;
    const at = vis.indexOf(s.cursor);
    s.cursor = vis[at < 0 ? (d > 0 ? 0 : vis.length - 1) : (at + d + vis.length) % vis.length];
    s.reveal = true;
  }

  toggleSearch(which, cx) {
    const s = this.search;
    if (which === "c") s.matchCase = !s.matchCase;
    else if (which === "r") s.regex = !s.regex;
    else s.word = !s.word;
    this.scheduleSearch(cx);
    this.focusSearch();
    cx.notify();
  }

  focusSearch() {
    this.searchFocused = true;
    this.searchInput.focus();
  }

  foldSearch(path, version) {
    const s = this.search, cx = this.acx;
    if (!cx || s.results?.version !== version) return;
    if (!s.folded.delete(path)) s.folded.add(path);
    s.rev++;
    if (s.cursor >= 0 && s.folded.has(s.results.rows[s.cursor]?.g.path)) s.cursor = this.visibleMatches()[0] ?? -1;
    cx.notify();
  }

  // Opens row `i` of the results (a file row opens its first match) at its line; `pin` keeps the tab.
  chooseSearch(i, pin, version = this.search.results?.version) {
    const res = this.search.results;
    if (!res || res.version !== version) return;
    const row = res.rows[i];
    if (!row) return;
    const m = row.kind === "match" ? row.m : row.g.matches[0];
    if (!m) return;
    const p = res.params;
    // The literal text of the row's first hit: dg-file-view's find is a case-insensitive literal search.
    const hits = highlightRanges({ text: m.text, query: p.query, matchCase: p.matchCase, regex: p.regex, word: p.word, col: m.col });
    const query = hits.length ? m.text.slice(hits[0][0], hits[0][1]) : p.regex ? "" : p.query;
    let root = res.root, path = m.path;
    // The Files tree keys files by the space's folder, not the git toplevel the search runs from;
    // re-root so the same file is recognised (and reuses its tab) whichever way it is opened.
    const cwd = res.cwd?.replace(/[\\/]+$/, "");
    if (cwd && root !== cwd) {
      const full = joinPath(root, path);
      if (full.startsWith(cwd + "/")) { root = cwd; path = full.slice(cwd.length + 1); }
    }
    this.openTab({ spaceId: res.space ?? spaces().find((x) => x.active)?.id, kind: "file", path, root, on: res.on, name: path.split("/").pop() || path, pin, line: m.line, query });
  }

  // Esc in Search: clears the query; with none, gives the keyboard back to the pane that was asked from (nothing after a chip click).
  escapeSearch(cx) {
    if (this.searchInput.value()) {
      this.searchInput.set_value("");
      this.search.query = "";
      this.scheduleSearch(cx);
      cx.notify();
      return;
    }
    if (this.askPane) {
      run("pane.focus", { pane: this.askPane });
      this.searchFocused = false;
      this.searchInput.blur();
    }
  }

  // The repo History shows. When the chosen one is gone, the focused repo (else the first), with a fresh state.
  historyRepo() {
    const r = this.repos.find((x) => x.root === this.historyRoot) ?? this.repos[0];
    if (r && r.root !== this.historyRoot) {
      this.historyRoot = r.root;
      if (this.history.root !== r.root) this.history = newHistory();
    }
    return r ?? null;
  }

  pickHistoryRepo(root, cx) {
    if (root === this.historyRoot) return;
    this.historyRoot = root;
    this.history = newHistory();
    this.syncHistory(cx);
    cx.notify();
  }

  historyGit(root, on) {
    return (args) => exec("git", args, { cwd: root, on, timeout: 30000 });
  }

  // Reads what moved for the History repo (history.js sync). One at a time; a call made meanwhile runs after it.
  syncHistory(cx) {
    if (this.mode !== "history") return;
    if (this.historySyncing) { this.historyAgain = true; return; }
    const r = this.historyRepo();
    if (!r || r.error) return;
    const h = this.history, root = r.root, on = this.on ?? null;
    const args = { root, on, head: r.head, branch: r.branch, dirty: new Set(r.files.map((f) => f.path)).size };
    this.historySyncing = true;
    cx.spawn(async (cx) => {
      let changed = false;
      try { changed = await sync(h, this.historyGit(root, on), args); }
      finally {
        this.historySyncing = false;
        if (changed && h === this.history) cx.notify();
        if (this.historyAgain) { this.historyAgain = false; this.syncHistory(cx); }
      }
    });
  }

  // on_item_click of the history list (history-view.js); `h` and `version` are what was drawn.
  historyClick(key, h, version) {
    const cx = this.acx;
    if (!cx || h !== this.history || h.version !== version) return;
    if (key === "work") return this.setMode("changes", cx);
    if (key === "more") {
      if (loadMore(h)) this.syncHistory(cx);
      return;
    }
    if (key.startsWith("m:") || key.startsWith("x:")) return;
    if (key.startsWith("f:")) {
      const target = resolve(h, key);
      if (!target) return;
      const now = Date.now(), pin = lastFileClick.key === key && now - lastFileClick.at <= 400;
      lastFileClick = { key, at: now };
      this.openTab({
        spaceId: this.spaceId ?? spaces().find((s) => s.active)?.id,
        kind: "diff",
        stage: "commit",
        commit: { sha: target.sha, from: target.from, title: target.title },
        path: target.path,
        root: h.root,
        on: h.on,
        name: `${target.path.split("/").pop() || target.path} @ ${target.sha.slice(0, 7)}`,
        pin,
      });
      cx.notify();
      return;
    }
    if (!h.index.has(key)) return;
    h.open = h.open === key ? null : key;
    if (h.open) {
      const git = this.historyGit(h.root, h.on);
      cx.spawn(async (cx) => {
        await detail(h, git, key);
        if (h === this.history) cx.notify();
      });
    }
    cx.notify();
  }

  // The file item of the open commit whose diff is the active tab, or null.
  historyActiveKey(spaceId) {
    const h = this.history, active = h.open ? activeOpenDiff(spaceId, h.root, h.on) : null;
    if (active?.stage !== "commit" || active.sha !== h.open) return null;
    const n = h.details.get(h.open)?.files?.findIndex((f) => f.path === active.path) ?? -1;
    return n >= 0 && n < FILES ? `f:${h.open}:${n}` : null;
  }

  syncGit(r, action, cx) {
    if (this.busy || this.loading || this.context !== key()) return;
    const { root, branch } = r, on = this.on, context = this.context;
    this.busy = true;
    this.syncAction = { root, action };
    this.note = null;
    const args =
      action === "fetch"
        ? ["fetch", "--prune"]
        : action === "pull"
          ? ["pull"]
          : !r.hasUpstream && branch && branch !== "HEAD"
            ? ["push", "-u", "origin", branch]
            : ["push"];
    cx.spawn(async (cx) => {
      try {
        const res = await exec.user("git", args, { cwd: root, on, timeout: 120000 });
        if (res.code !== 0) throw new Error((res.stderr || res.stdout || "").trim() || `git ${action} failed`);
        if (action !== "fetch") {
          notify({
            title: action === "pull" ? "Git pull complete" : "Git push complete",
            body: [r.name, branch].filter(Boolean).join(" · ") || undefined,
            level: "success",
            timeout: 3000,
          });
        }
      } catch (e) {
        if (key() === context) this.note = `${r.name}: ${action[0].toUpperCase() + action.slice(1)} failed: ${e}`;
      } finally {
        this.busy = false;
        this.syncAction = null;
        this.refresh(cx, true);
        cx.notify();
      }
    });
    cx.notify();
  }

  gitOp(r, args, cx, failLabel) {
    if (this.busy || this.loading || this.context !== key()) return;
    const root = r.root, on = this.on, context = this.context;
    this.busy = true;
    this.note = null;
    this.pendingDiscard = null;
    cx.spawn(async (cx) => {
      try {
        for (const cmd of Array.isArray(args[0]) ? args : [args]) {
          // --literal-pathspecs: a file named `a*b.txt` or `build[1].log` is that file, not a glob that also stages, unstages or deletes its neighbours.
          const res = await exec.user("git", ["--literal-pathspecs", ...cmd], { cwd: root, on });
          if (res.code !== 0) throw new Error((res.stderr || res.stdout).trim());
        }
      } catch (e) { if (key() === context) this.note = `${r.name}: ${failLabel} failed: ${e}`; }
      finally { this.busy = false; this.refresh(cx, true); cx.notify(); }
    });
    cx.notify();
  }

  stage(r, path, cx) { this.gitOp(r, path ? ["add", "--", path] : ["add", "-A"], cx, "Stage"); }

  unstage(r, path, cx) {
    const args = r.hasHead ? ["restore", "--staged", "--"] : ["rm", "--cached", "-r", "-q", "--"];
    this.gitOp(r, path ? [...args, path] : [...args, "."], cx, "Unstage");
  }

  // Destructive: first click arms (button turns "✓"), second click on the same target runs.
  // The armed id carries the repo root, so arming in one repo never confirms a discard in another.
  discard(r, f, cx) {
    const id = `${r.root}\0${f ? f.path : "*"}`;
    if (this.pendingDiscard !== id) { this.pendingDiscard = id; cx.notify(); return; }
    if (f) {
      this.gitOp(r, f.fresh ? ["clean", "-fdq", "--", f.path] : ["restore", "--", f.path], cx, "Discard");
    } else {
      this.gitOp(r, [["restore", "--", "."], ["clean", "-fdq"]], cx, "Discard");
    }
  }

  commit(r, cx) {
    const message = this.message(r);
    if (!message || !r.files.some((f) => f.section === "staged") || this.busy || this.loading || this.context !== key()) return;
    const root = r.root, on = this.on, context = this.context;
    this.busy = true;
    this.syncAction = { root, action: "commit" };
    this.note = null;
    cx.spawn(async (cx) => {
      try {
        const res = await exec.user("git", ["commit", "-m", message], { cwd: root, on });
        if (res.code !== 0) throw new Error((res.stderr || res.stdout).trim());
        if (key() === context) this.inputFor(root).set_value("");
      } catch (e) { if (key() === context) this.note = `${r.name}: Commit failed: ${e}`; }
      finally { this.busy = false; this.syncAction = null; this.refresh(cx, true); cx.notify(); }
    });
    cx.notify();
  }

  render(cx) {
    const t = theme();
    if (this.branchMenu) {
      const { root, on, current, branches, overlay, repoName: rname } = this.branchMenu;
      const list = branches.filter((b) => !this.query || b.name.toLowerCase().includes(this.query));
      // The popup stays open until git answers: on failure the error shows inside it (a toast
      // fired from an already-closed popup was never seen), on success it closes.
      const switchTo = (b, cx) => {
        if (this.switching) return;
        this.switching = b.name;
        this.switchError = null;
        cx.notify();
        const args = b.remote ? ["switch", "--track", `origin/${b.name}`] : ["switch", b.name];
        cx.spawn(async (cx) => {
          try {
            const r = await exec.user("git", args, { cwd: root, on, timeout: 60000 });
            if (r.code !== 0) this.switchError = (r.stderr || r.stdout || "git switch failed").trim().slice(0, 300);
            else {
              notify({ title: `${rname}: on ${b.name}`, level: "success", timeout: 2500 });
              closeOverlay(overlay);
            }
          } catch (e) {
            this.switchError = String(e).slice(0, 300);
          } finally {
            this.switching = null;
            cx.notify();
          }
        });
      };
      return v_flex()
        .id("changes-branch-menu")
        .size_full()
        .p(6)
        .gap(4)
        .bg(t.popover)
        .text_color(t.foreground)
        .text_size(12.5)
        .child(
          div()
            .h(32)
            .flex_none()
            .px(10)
            .flex()
            .items_center()
            .rounded(7)
            .border_1()
            .border_color(t.border)
            .child(Input.new(this.filterInput).w_full().text_size(12).text_color(t.foreground)),
        )
        .child(
          v_flex()
            .id("changes-branch-list")
            .flex_1()
            .min_h(0)
            .overflow_y_scroll()
            .children(
              list.length
                ? list.map((b) =>
                    h_flex()
                      .id(`branch-${b.remote ? "r" : "l"}-${b.name}`)
                      .h(28)
                      .flex_none()
                      .px(10)
                      .gap(6)
                      .items_center()
                      .rounded(6)
                      .cursor_pointer()
                      .hover((s) => s.bg(t.hover))
                      .on_click((_e, cx) => (b.name === current && !b.remote ? closeOverlay(overlay) : switchTo(b, cx)))
                      .child(div().w(10).text_size(11).text_color(t.accent).child(b.name === current && !b.remote ? "✓" : ""))
                      .child(div().flex_1().min_w(0).truncate().child(b.name))
                      .when(b.remote, (e) => e.child(div().text_size(10).text_color(t.dim).child("origin"))),
                  )
                : [div().p(8).text_color(t.dim).child("No matching branches")],
            ),
        )
        .when(this.switching, (e) => e.child(div().flex_none().px(10).py(4).text_size(11).text_color(t.dim).child(`Switching to ${this.switching}…`)))
        .when(this.switchError, (e) => e.child(div().flex_none().px(10).py(4).text_size(11).text_color(t.ansi1).child(this.switchError)));
    }
    if (this.contextMenu) {
      const { path, fullPath, overlay, spaceId, root, on, name, isDir } = this.contextMenu;
      const canOpenWith = !isDir && !on && Boolean(spaceId && root && path);
      const item = (id, label, value) =>
        div()
          .id(id)
          .h(30)
          .px(10)
          .flex()
          .items_center()
          .rounded(6)
          .cursor_pointer()
          .hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => {
            cx.write_to_clipboard(value);
            closeOverlay(overlay);
          })
          .child(label);
      return v_flex()
        .id("changes-context-menu")
        .size_full()
        .p(6)
        .gap(2)
        .bg(t.popover)
        .text_color(t.foreground)
        .text_size(12.5)
        .when(canOpenWith, (el) =>
          el.child(
            div()
              .id("changes-ctx-open-with")
              .h(30)
              .px(10)
              .flex()
              .items_center()
              .rounded(6)
              .cursor_pointer()
              .hover((s) => s.bg(t.hover))
              .on_click(() => {
                closeOverlay(overlay);
                openFileTab({ spaceId, kind: "open-with", path, root, on, name, pin: false });
              })
              .child("Open with…"),
          ),
        )
        .child(item("changes-ctx-rel", "Copy relative path", path))
        .child(item("changes-ctx-abs", "Copy full path", fullPath));
    }
    if (key() !== this.context) this.refresh(cx);
    else this.refreshIfDue(cx);
    const loc = location();
    // The rail's Files or Changes picks the mode (and its chips); a dg-changes.ask or a reveal below still wins for its own mode.
    const navSide = shared("nav.view")?.side ?? null;
    if (navSide !== this.navSide) {
      this.navSide = navSide;
      const next = modeForSide(navSide, this.mode);
      if (next !== this.mode) {
        this.mode = next;
        if (next !== "search") { try { localStorage.setItem(MODE_KEY, next); } catch {} }
        this.syncHistory(cx);
      }
    }
    // A files-tabs.reveal for this space and folder (a Quick Open Shift+Enter) switches to Files, in this same render
    // (no notify from render); the tree applies it in body() below, after any re-root.
    const reveal = revealTarget(shared("files-tabs.reveal"), {
      spaceId: loc.space ?? spaces().find((s) => s.active)?.id,
      root: loc.cwd,
      lastSeq: this.revealApplied,
      since: this.revealSince,
    });
    if (reveal) {
      this.revealApplied = reveal.seq;
      if (this.mode !== "files") {
        this.mode = "files";
        try { localStorage.setItem(MODE_KEY, "files"); } catch {}
      }
      this.tree.applyReveal(reveal, loc.cwd);
    }
    // A dg-changes.ask {mode, at, find?} (Ctrl+Shift+F and Ctrl+P through dg-tabs) shows Search, or Files (find: Quick Open), and puts the keyboard
    // in that field, in this same render. The mode is set in memory only: the stored mode stays the last of files/changes/history. The panel may
    // not be drawn yet, so the focus is retried.
    const ask = takeAsk(shared("dg-changes.ask"), { lastAt: this.askAt });
    if (ask) {
      this.askAt = ask.at;
      this.askPane = focused()?.pane ?? null;
      this.mode = ask.mode;
      if (ask.mode !== "files") this.quick.close();
      if (ask.mode === "search") {
        this.enterSearch(cx);
        cx.timer.after(150, () => this.focusSearch());
        cx.timer.after(450, () => this.focusSearch());
      }
      if (ask.find) {
        this.quick.start(loc, cx);
        cx.timer.after(150, () => this.quick.focusField());
        cx.timer.after(450, () => this.quick.focusField());
      }
    }
    const repos = this.repos, multi = repos.length > 1;
    const allFiles = repos.flatMap((r) => r.files);
    const add = allFiles.reduce((n, f) => n + f.add, 0);
    const del = allFiles.reduce((n, f) => n + f.del, 0);
    const fileCount = repos.reduce((n, r) => n + new Set(r.files.map((f) => f.path)).size, 0);
    const spaceId = this.spaceId ?? spaces().find((s) => s.active)?.id;
    const canSync = !this.busy && !this.loading;
    const canAct = canSync;
    const limited = repos.some((r) => r.limited);

    const branchBar = (r) => {
      const syncing = this.syncAction?.root === r.root ? this.syncAction.action : null;
      const branchPr = r.repoSlug && r.branch ? shared("forge.state")?.byBranch?.[`${r.repoSlug}::${r.branch}`] ?? null : null;
      const branchPrColor = branchPr
        ? (branchPr.ciState === "failure" || branchPr.conflicts || branchPr.reviewState === "changes_requested"
            ? t.ansi1
            : branchPr.ciState === "success" && branchPr.reviewState === "approved"
              ? t.ansi2
              : branchPr.ciState === "pending"
                ? t.working
                : t.muted)
        : t.dim;
      return h_flex()
        .h(34)
        .flex_none()
        .px(14)
        .gap(6)
        .items_center()
        .border_b(1)
        .border_color(t.border)
        .child(svg("mods/workspace-chrome/branch.svg").size(12).flex_none().text_color(t.dim))
        .child(
          h_flex()
            .id(`changes-branch-${r.root}`)
            .flex_1()
            .min_w(0)
            .h(22)
            .px(4)
            .gap(4)
            .items_center()
            .rounded(5)
            .when(canSync, (b) => b.cursor_pointer().hover((s) => s.bg(t.hover)))
            .tooltip("Switch branch")
            .on_click((_e, cx) => this.openBranchMenu(r, cx))
            .child(div().min_w(0).truncate().text_size(12).font_medium().text_color(t.foreground).child(r.branch || "HEAD"))
            .child(div().flex_none().text_size(9).text_color(t.dim).child("▾")),
        )
        .when(Boolean(branchPr), (e2) =>
          e2.child(
            div()
              .id(`changes-branch-pr-${r.root}`)
              .px(6)
              .py(2)
              .rounded(6)
              .border_1()
              .border_color(branchPrColor + "66")
              .bg(branchPrColor + "1a")
              .text_size(10.5)
              .font_medium()
              .text_color(branchPrColor)
              .cursor_pointer()
              .tooltip(`${branchPr.title} — click to open in the PRs view`)
              .hover((s) => s.opacity(0.85))
              .on_click(() => {
                setShared("forge.focusPrKey", { key: branchPr.key, seq: Date.now() });
                run("dg-nav.view:prs");
              })
              .child(`PR #${branchPr.number}${branchPr.ciState === "failure" ? " ✕" : branchPr.ciState === "success" ? " ✓" : ""}`),
          ),
        )
        // Icon-only so the branch name and the PR pill keep the room; a count rides along when there is one.
        .child(button(t, `git-fetch-${r.root}`, syncing === "fetch" ? "…" : "↻", (cx) => this.syncGit(r, "fetch", cx), { h: 24, kind: "plain", tip: "Fetch", off: !canSync }))
        .child(button(t, `git-pull-${r.root}`, syncing === "pull" ? "…" : r.behind > 0 ? `↓${r.behind}` : "↓", (cx) => this.syncGit(r, "pull", cx), { h: 24, kind: r.behind > 0 ? "accent" : "plain", tip: r.behind > 0 ? `Pull ${r.behind} commit(s)` : "Pull", off: !canSync }))
        .child(button(t, `git-push-${r.root}`, syncing === "push" ? "…" : r.ahead > 0 ? `↑${r.ahead}` : "↑", (cx) => this.syncGit(r, "push", cx), { h: 24, kind: r.ahead > 0 || !r.hasUpstream ? "accent" : "plain", tip: r.ahead > 0 ? `Push ${r.ahead} commit(s)` : !r.hasUpstream ? "Push (publish branch)" : "Push", off: !canSync }));
    };

    const sections = (r) => {
      const activePath = activeOpenDiff(spaceId, r.root, this.on);
      const staged = r.files.filter((f) => f.section === "staged"), changes = r.files.filter((f) => f.section === "changes");
      const armed = (path) => this.pendingDiscard === `${r.root}\0${path}`;
      return [["staged", "Staged", staged], ["changes", "Changes", changes]].flatMap(([section, title, list]) => {
        if (!list.length) return [];
        const head = caption(t, title.toUpperCase(), list.length, {
          id: `section-${section}-${r.root}`,
          px: 8,
          right: [
            section === "changes"
              ? iconButton(t, `discard-all-${r.root}`, armed("*") ? WC + "check.svg" : "↩", armed("*") ? `Click again to discard ALL changes in ${r.name}` : `Discard all changes in ${r.name}`, (cx) => this.discard(r, null, cx), { disabled: !canAct, size: 22, color: armed("*") ? t.ansi1 : null })
              : null,
            section === "staged"
              ? iconButton(t, `unstage-all-${r.root}`, WC + "minus.svg", "Unstage all", (cx) => this.unstage(r, null, cx), { disabled: !canAct, size: 22 })
              : iconButton(t, `stage-all-${r.root}`, WC + "plus.svg", "Stage all", (cx) => this.stage(r, null, cx), { disabled: !canAct, size: 22 }),
          ],
        });
        const rows = list.map((f) => {
          const parts = f.path.split("/"), name = parts.pop();
          return h_flex()
            .id(`change-${section}-${r.root}-${f.path}`)
            .h(28)
            .flex_none()
            .px(8)
            .gap(8)
            .items_center()
            .rounded(6)
            .cursor_pointer()
            .when(activePath?.path === f.path && (activePath.stage ?? section) === section, (e) => e.bg(t.selected))
            .hover((s) => s.bg(t.hover))
            .on_click((e) => this.pick(r, f.path, e.click_count >= 2, section))
            .on_mouse_down("right", (_e, cx) => {
              cx.stop_propagation();
              openOverlay({
                mod: "dg-changes",
                kind: "popup",
                width: 190,
                height: !this.on ? 108 : 76,
                props: {
                  contextMenu: {
                    path: f.path,
                    fullPath: joinPath(r.root, f.path),
                    spaceId,
                    root: r.root,
                    on: this.on,
                    name,
                  },
                },
              });
            })
            .child(statusLetter(t, f.status, f.status === "A" ? t.ansi2 : f.status === "D" || f.status === "U" ? t.ansi1 : t.blocked))
            .child(h_flex().flex_1().min_w(0).child(div().text_color(t.dim).truncate().child(parts.length ? parts.join("/") + "/" : "")).child(div().max_w(260).min_w(0).truncate().child(name)))
            .when(f.add > 0, (e) => e.child(div().text_size(11).text_color(t.ansi2).child(`+${f.add}`)))
            .when(f.del > 0, (e) => e.child(div().text_size(11).text_color(t.ansi1).child(`−${f.del}`)))
            .when(section === "changes" && f.status !== "U", (e) =>
              e.child(iconButton(t, `discard-${r.root}-${f.path}`, armed(f.path) ? WC + "check.svg" : "↩", armed(f.path) ? "Click again to discard" : "Discard changes", (cx) => this.discard(r, f, cx), { disabled: !canAct, size: 22, color: armed(f.path) ? t.ansi1 : null })))
            .child(section === "staged"
              ? iconButton(t, `unstage-${r.root}-${f.path}`, WC + "minus.svg", "Unstage", (cx) => this.unstage(r, f.path, cx), { disabled: !canAct, size: 22 })
              : iconButton(t, `stage-${r.root}-${f.path}`, WC + "plus.svg", "Stage", (cx) => this.stage(r, f.path, cx), { disabled: !canAct, size: 22 }));
        });
        return [head, ...rows];
      });
    };

    const commitBox = (r) => {
      const input = this.inputs.get(r.root);
      const enabled = Boolean(this.message(r) && r.files.some((f) => f.section === "staged") && !this.busy && !this.loading);
      return h_flex()
        .flex_none()
        .p(10)
        .gap(8)
        .border_t(1)
        .border_color(t.border)
        .child(
          div()
            .id(`commit-message-${r.root}`)
            .flex_1()
            .min_w(0)
            .h(32)
            .px(10)
            .flex()
            .items_center()
            .rounded(7)
            .border_1()
            .border_color(this.typing === r.root ? t.accent : t.input)
            .bg(t.background)
            .cursor_text()
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .when(Boolean(input), (e) => e.child(Input.new(input).h_full().text_size(12).text_color(t.foreground))),
        )
        .child(button(t, `commit-${r.root}`, this.syncAction?.root === r.root && this.syncAction.action === "commit" ? "Committing…" : "Commit", (cx) => this.commit(r, cx), { h: 32, kind: enabled ? "primary" : "plain", off: !enabled }));
    };

    const isCollapsed = (r) => this.collapsed[r.root] ?? !r.files.length;
    const allCollapsed = multi && repos.every(isCollapsed);

    // Multirepo block: collapsible header, then the same bar / sections / commit box a single repo gets.
    const repoBlock = (r) => {
      const count = new Set(r.files.map((f) => f.path)).size;
      const collapsed = isCollapsed(r);
      const rAdd = r.files.reduce((n, f) => n + f.add, 0), rDel = r.files.reduce((n, f) => n + f.del, 0);
      return v_flex()
        .id(`repo-${r.root}`)
        .flex_none()
        .rounded(9)
        .border_1()
        .border_color(t.border)
        .overflow_hidden()
        .child(
          h_flex()
            .id(`repo-head-${r.root}`)
            .h(30)
            .flex_none()
            .px(10)
            .gap(8)
            .items_center()
            .bg(t.chrome)
            .cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { this.collapsed[r.root] = !collapsed; cx.notify(); })
            .on_hover((hovered, cx) => {
              if (hovered ? this.hoverRoot === r.root : this.hoverRoot !== r.root) return;
              this.hoverRoot = hovered ? r.root : null;
              cx.notify();
            })
            .child(svg(WC + (collapsed ? "chevron-right.svg" : "chevron-down.svg")).size(12).flex_none().text_color(t.dim))
            .child(div().min_w(0).truncate().font_semibold().text_size(12).child(r.name))
            .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(r.branch || ""))
            .when(!r.error && r.behind > 0, (e) => e.child(div().text_size(11).text_color(t.ansi3).tooltip(`${r.behind} commit(s) to pull`).child(`↓${r.behind}`)))
            .when(!r.error && r.ahead > 0, (e) => e.child(div().text_size(11).text_color(t.ansi2).tooltip(`${r.ahead} commit(s) to push`).child(`↑${r.ahead}`)))
            .when(rAdd > 0, (e) => e.child(div().text_size(11).text_color(t.ansi2).child(`+${rAdd}`)))
            .when(rDel > 0, (e) => e.child(div().text_size(11).text_color(t.ansi1).child(`−${rDel}`)))
            .when(this.hoverRoot === r.root && !r.error && collapsed, (e) => {
              // One contextual action: Pull when behind, Push when ahead (or no upstream), Fetch when in sync.
              const [action, label] = r.behind > 0 ? ["pull", "Pull"] : r.ahead > 0 || !r.hasUpstream ? ["push", "Push"] : ["fetch", "Fetch"];
              return e.child(button(t, `repo-quick-${r.root}`, this.syncAction?.root === r.root ? "…" : label, (cx) => this.syncGit(r, action, cx), { h: 22, off: !canSync }));
            })
            .child(div().tooltip(`${count} changed file${count === 1 ? "" : "s"}`).child(meta(t, null, String(count)))),
        )
        .when(!collapsed && Boolean(r.error), (e) => e.child(div().p(8).text_size(11).text_color(t.ansi1).child(r.error)))
        .when(!collapsed && !r.error, (e) =>
          e
            .child(branchBar(r))
            .child(v_flex().p(6).children(r.files.length ? sections(r) : [div().p(8).text_color(t.dim).child(r.busy ? "Busy, trying again…" : "No uncommitted changes")]))
            .child(commitBox(r)),
        );
    };

    const single = !multi ? repos[0] : null;
    const emptyPane = () => this.error
      ? emptyState(t, { icon: WC + "folder.svg", color: t.ansi1, title: this.error, hint: this.error === "Not a git repository" ? "Open a folder inside a git repository to see its changes." : "" })
      : this.waiting
        ? div().p(14).text_size(12).text_color(t.dim).child("Busy, trying again…")
      : this.loading
        ? div().p(14).text_size(12).text_color(t.dim).child("Loading changes…")
        : emptyState(t, { icon: WC + "folder.svg", title: "No folder", hint: "Focus a pane in a folder to see its files and changes." });
    const changesMode = this.mode === "changes", historyMode = this.mode === "history", filesMode = this.mode === "files", searchMode = this.mode === "search";
    // Files mode: the branch bar of the repo holding the focused folder (none when no single repo holds it).
    const fileRepo = filesMode ? repoFor(repos, loc.cwd) : null;


    // History mode: repo chips (2+ repos), then the commit list of one repo.
    const historyPane = () => {
      const hr = this.historyRepo(), h = this.history, version = h.version;
      return v_flex()
        .flex_1()
        .min_h(0)
        .when(multi, (e) =>
          e.child(
            h_flex()
              .flex_none()
              .flex_wrap()
              .gap(4)
              .px(14)
              .py(6)
              .border_b(1)
              .border_color(t.border)
              .children(repos.map((r) => pill(t, `history-repo-${r.root}`, r.name, r.root === hr?.root, (cx) => this.pickHistoryRepo(r.root, cx)))),
          ),
        )
        .child(
          !hr
            ? emptyPane()
            : hr.error
              ? div().p(14).text_color(t.ansi1).child(hr.error)
              : historyBody({ h, t, scroll: this.historyScroll, activeKey: this.historyActiveKey(spaceId), onClick: (key) => this.historyClick(key, h, version) }),
        );
    };

    // Git (rail side "changes"): the Changes · History · PRs chip row is the first row and replaces the changes-mode row.
    const gitChips = this.navSide === "changes";

    return panel(t, { id: "changes-tabs" })
      .text_color(t.foreground)
      .text_size(13)
      .track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "escape" && this.typing) { this.typing = null; this.handle.focus(); cx.stop_propagation(); cx.notify(); return; }
        if (filesMode && this.quick.open) {
          if (this.quick.key(e, cx)) { cx.stop_propagation(); cx.notify(); }
          return;
        }
        if (!searchMode) return;
        const k = e.key;
        if (k === "escape") this.escapeSearch(cx);
        else if (e.modifiers?.alt && (k === "c" || k === "r" || k === "w")) this.toggleSearch(k, cx);
        else if (k === "down" || (k === "n" && e.modifiers?.control)) { this.moveSearch(1); cx.notify(); }
        else if (k === "up" || (k === "p" && e.modifiers?.control)) { this.moveSearch(-1); cx.notify(); }
        else if (k === "enter" && !this.searchFocused) { this.chooseSearch(this.search.cursor, Boolean(e.modifiers?.shift || e.modifiers?.control || e.modifiers?.platform)); return; }
        else return;
        cx.stop_propagation();
      })
      .when(gitChips, (el) => el.child(
        h_flex().flex_none().flex_wrap().px(14).pt(10).pb(10).child(
          segmented(t, "git-chips", gitChipOptions({ changes: fileCount, prs: shared("prs.count")?.total ?? 0 }), this.mode, (v, cx) => this.pickGitChip(v, cx)),
        ),
      ))
      .child(header(t, {
        icon: "mods/dg-changes/changes.svg",
        title: "Explorer",
        subtitle: `${this.on ?? "This computer"} · ${folderName(loc.cwd)}`,
        border: gitChips,
        right: [
          multi && changesMode
            ? iconButton(t, "changes-toggle-all", WC + (allCollapsed ? "chevron-right.svg" : "chevron-down.svg"), allCollapsed ? "Expand all repos" : "Collapse all repos", (cx) => {
                for (const r of repos) this.collapsed[r.root] = !allCollapsed;
                cx.notify();
              })
            : null,
          filesMode
            ? (() => {
                const shown = shared("files-tabs.settings")?.showIgnored === true;
                return iconButton(t, "files-toggle-ignored", `mods/dg-changes/${shown ? "eye" : "eye-off"}.svg`, shown ? "Hide ignored files" : "Show ignored files (dimmed)", (cx) => this.toggleShowIgnored(cx), { color: shown ? t.foreground : t.muted });
              })()
            : null,
          meta(t, null, multi ? `${fileCount} files · ${repos.length} repos` : `${fileCount} files`),
          div().text_size(11).text_color(t.ansi2).child(`+${add}`),
          div().text_size(11).text_color(t.ansi1).child(`−${del}`),
        ],
      }))
      .when(!gitChips, (el) => el.child(
        h_flex().flex_none().flex_wrap().px(14).pb(10).border_b(1).border_color(t.border).child(
          segmented(t, "changes-mode", [
            { value: "files", label: "Files", id: "changes-mode-files" },
            { value: "changes", label: "Changes", id: "changes-mode-changes", count: fileCount },
            { value: "history", label: "History", id: "changes-mode-history" },
            { value: "search", label: "Search", id: "changes-mode-search" },
          ].filter((o) => chipsForSide(this.navSide).includes(o.value)), this.mode, (v, cx) => this.setMode(v, cx)),
        ),
      ))
      .when(changesMode && Boolean(single) && !single.error, (el) => el.child(branchBar(single)))
      .when(filesMode && Boolean(fileRepo) && !fileRepo?.error, (el) => el.child(branchBar(fileRepo)))
      .when(filesMode, (el) => el.child(this.quick.field(t)).child(this.quick.open ? this.quick.body(t, cx) : this.tree.body(t, cx)))
      .when(historyMode, (el) => el.child(historyPane()))
      .when(searchMode, (el) => el.child(searchBody({
        s: this.search,
        t,
        input: this.searchInput,
        onPick: (i, version, pin) => this.chooseSearch(i, pin, version),
        onToggle: (which) => this.toggleSearch(which, this.acx),
        onFold: (path, version) => this.foldSearch(path, version),
      })))
      .when(changesMode, (el) => el.child(
        div()
          .flex_1()
          .min_h(0)
          .relative()
          .child(
            v_flex()
              .id("changes-list")
              .absolute()
              .inset_0()
              .overflow_y_scroll()
              .p(6)
              .when(multi, (e) => e.gap(6))
              .when(Boolean(single), (e) =>
                e.children(single.error ? [div().p(8).text_color(t.ansi1).child(single.error)] : single.busy && !single.files.length ? [div().p(8).text_color(t.dim).child("Busy, trying again…")] : single.files.length ? sections(single) : [emptyState(t, { icon: WC + "circle-check.svg", color: t.ansi2, title: "No uncommitted changes", hint: `Working tree clean on ${single.branch || "HEAD"}.` })]),
              )
              .when(multi, (e) => e.children(repos.map(repoBlock)))
              .when(!repos.length, (e) => e.child(emptyPane())),
          )
          .child(Scrollbar.vertical("changes-list").absolute().inset_0()),
      ))
      .when(changesMode && limited, (el) => el.child(div().px(12).py(4).text_size(11).text_color(t.dim).child("Showing the first 1,000 changed files per repo")))
      .when(Boolean(this.note), (e) =>
        e.child(
          h_flex()
            .px(10)
            .pb(8)
            .gap(6)
            .items_start()
            .text_size(11)
            .text_color(t.ansi1)
            .child(div().flex_1().min_w(0).child(this.note))
            .child(iconButton(t, "changes-note-dismiss", WC + "x.svg", "Dismiss", (cx) => { this.note = null; cx.notify(); })),
        ),
      )
      .when(changesMode && Boolean(single) && !single.error, (el) => el.child(commitBox(single)));
  }
}
