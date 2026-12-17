import { View, div, svg, image } from "gpui-kit";
import { h_flex, ScrollHandle } from "gpui-base";
import { iconFor, iconPath } from "./icon-for.js";
import { spaces, agents, panes, run, openOverlay, theme, window, shared, setShared, layout, settings, props as blockProps, nextCommand, checking, exec, hc, notify, home } from "herdr";
import { randomBytes } from "crypto";
import { dropPlace, mergeTab, terminalsOf, findTab } from "./move.js";
import { pageTabs, pageShown, pageClickAction, closeAction, tabDrawnActive, newMenuSpec } from "./pages.js";
import { classifyAgent, kindOfTerminal, opencodeSessionOf, parseOpencodeSessions, matchOpencode, agyRunningTasks, agyConversationFromLsof, busyStatus } from "./shells.js";

const AGY_LSOF_SH =
  'b=""; for p in /usr/sbin/lsof /usr/bin/lsof; do [ -x "$p" ] && b="$p" && break; done; ' +
  '[ -n "$b" ] || b=$(command -v lsof 2>/dev/null) || true; ' +
  'if [ -n "$b" ]; then "$b" -p "$1" -Fn 2>/dev/null; exit 0; fi; ' +
  'printf \'p%s\\n\' "$1"; ' +
  'for f in /proc/"$1"/fd/*; do t=$(readlink "$f" 2>/dev/null) || continue; printf \'n%s\\n\' "$t"; done';
const OPENCODE_SHELLS_SQL =
  "select s.id as id, s.title as title, s.directory as directory, s.time_updated as updated, count(j.id) as shells " +
  "from job j join session_v2 s on s.id = j.session_id where j.kind = 'shell' and j.status = 'running' group by s.id";

// One request to the core over `hc connect` (as herdr-chat's hostpane.js): its
// result, or a thrown error with the core's `kind` ("conflict" on a stale doc.set).
const HELLO = '{"jsonrpc":"2.0","id":1,"method":"hello","params":{"generation":1}}';
const q = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
async function rpc(method, params) {
  const req = JSON.stringify({ jsonrpc: "2.0", id: 2, method, params });
  const r = await exec("/bin/sh", ["-c", `{ printf '%s\\n' ${q(HELLO)}; printf '%s\\n' ${q(req)}; } | hc connect`]);
  if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim() || `hc connect: exit ${r.code}`);
  const res = r.stdout.trim().split("\n").filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((x) => x?.id === 2);
  if (!res) throw new Error(`${method}: no answer`);
  if (res.error) throw Object.assign(new Error(res.error.message ?? `${method} failed`), { kind: res.error.data?.kind ?? null });
  return res.result;
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

// Same as the agents mod: drops a status glyph, keeps a leading bracket or quote.
const clean = (s) => (s ?? "").replace(/^[^\p{L}\p{N}\p{Ps}\p{Pi}]+/u, "").replace(/^\[ [!.] \] /, "").trim();

// A tab Herdr named (unnamed, or after its program) follows its agent's live
// title, as the agents list does; a name the person gave stays.
function label(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = clean(lead.title);
  // clean() would strip a path's leading ~ or /: test the title with only its status glyph gone.
  const path = /^[~/]|^[A-Za-z]:\\/.test((lead.title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const telling = live && live !== lead.terminal && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== lead.program.key;
  return (tab.name === prog || !tab.named) && telling ? live : base;
}

export default class TabsFolders extends View {
  init(_props, cx) {
    this.winControls = (blockProps() ?? _props ?? {}).window !== false; // the right-panel layout draws them in its own block (dg-nav part "window")
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.swipe = { acc: 0, at: 0 };
    this.w = []; this.barW = 0; this.off = 0;
    this.busyShells = {};
    this.busyJson = null;
    this.polling = false;
    this.agyCache = {};
    if (!checking()) {
      cx.timer.every(2000, (cx) => { this.pollShells(cx); });
      cx.spawn(async (cx) => { await this.pollShells(cx); });
      cx.spawn(async (cx) => {
        for (;;) {
          const cmd = String(await nextCommand()).split(".").pop();
          if (cmd === "next" || cmd === "prev") this.step(cmd === "next" ? 1 : -1);
          if (cmd === "search") { setShared("dg-changes.ask", { mode: "search", at: Date.now() }); run("dg-nav.view:files"); }
          if (cmd === "quickopen") { setShared("dg-changes.ask", { mode: "files", find: true, at: Date.now() }); run("dg-nav.view:files"); }
          cx.notify();
        }
      });
    }
  }

  // Background shells of OpenCode/AGY keep their terminal looking busy after the agent
  // itself reports idle/done: OpenCode's jobs table (running shell jobs matched to the
  // terminal's session) and AGY's transcript for the open conversation (running background
  // run_command tasks). Published as shared("tabs.busyShells") = {address: count}.
  async pollShells(cx) {
    if (this.polling) return;
    this.polling = true;
    try {
      const hints = new Map();
      for (const a of agents()) {
        if (!a?.address || a.address.includes("/")) continue;
        const k = classifyAgent(a.program?.key ?? "", a.app ?? "");
        if (k) hints.set(a.address, k);
      }
      for (const p of panes()) {
        if (!p?.terminal || p.terminal.includes("/")) continue;
        const k = classifyAgent(p.program?.key ?? "", p.app ?? "");
        if (k) hints.set(p.terminal, k);
      }
      if (!hints.size) { this.setBusyShells(cx, {}); this.agyCache = {}; return; }
      const infos = await Promise.all([...hints.entries()].map(async ([address, hint]) => {
        try {
          const r = await hc(["get", address, "--json"]);
          if (r.code !== 0 || !r.stdout) return null;
          const info = JSON.parse(r.stdout);
          return { address, info, kind: kindOfTerminal(info, hint) };
        } catch { return null; }
      }));
      const cands = [];
      for (const x of infos) {
        if (!x?.kind) continue;
        const fg = x.info.foreground ?? {};
        cands.push({
          address: x.address,
          kind: x.kind,
          status: x.info.status?.state ?? null,
          title: x.info.title ?? "",
          cwd: fg.cwd ?? x.info.cwd ?? "",
          pid: Number.isInteger(fg.pid) ? fg.pid : null,
          sessionId: x.kind === "opencode" ? opencodeSessionOf(x.info) : null,
        });
      }
      const busy = {};
      const isIdle = (c) => c.status === "idle" || c.status === "done" || !c.status;

      const oc = cands.filter((c) => c.kind === "opencode" && isIdle(c));
      if (oc.length) {
        try {
          const db = `${home()}/.local/share/opencode/opencode.db`;
          const r = await exec("sqlite3", ["-json", db, OPENCODE_SHELLS_SQL], { timeout: 5000 });
          if (r.code === 0) {
            const sessions = parseOpencodeSessions(r.stdout);
            if (sessions) Object.assign(busy, matchOpencode(oc, sessions));
          }
        } catch {}
      }

      const agy = cands.filter((c) => c.kind === "agy" && isIdle(c) && c.pid);
      if (agy.length) {
        const byConv = new Map();
        const nextCache = {};
        for (const c of agy) {
          let conv = null;
          try {
            const r = await exec("sh", ["-c", AGY_LSOF_SH, "sh", String(c.pid)], { timeout: 4000 });
            conv = agyConversationFromLsof(r.stdout);
          } catch {}
          if (!conv) continue;
          if (!byConv.has(conv)) byConv.set(conv, []);
          byConv.get(conv).push(c.address);
        }
        for (const [conv, addresses] of byConv) {
          const path = `${home()}/.gemini/antigravity-cli/brain/${conv}/.system_generated/logs/transcript.jsonl`;
          try {
            const sizeR = await exec("sh", ["-c", 'wc -c < "$1" 2>/dev/null', "sh", path], { timeout: 3000 });
            const size = Number(String(sizeR.stdout ?? "").trim()) || 0;
            if (size <= 0) continue;
            const hit = this.agyCache?.[conv];
            let count = 0;
            if (hit && hit.size === size) count = hit.count;
            else {
              // exec's 8 MiB stdout cap; the newest 4 MiB keeps the parser bounded on long transcripts.
              const tr = await exec("tail", ["-c", "4000000", path], { timeout: 6000 });
              count = agyRunningTasks(tr.stdout ?? "").length;
            }
            nextCache[conv] = { size, count };
            if (count > 0) for (const address of addresses) busy[address] = (busy[address] ?? 0) + count;
          } catch {}
        }
        this.agyCache = nextCache;
      } else this.agyCache = {};
      this.setBusyShells(cx, busy);
    } finally {
      this.polling = false;
    }
  }

  setBusyShells(cx, busy) {
    const map = {};
    for (const k of Object.keys(busy).sort()) if (busy[k] > 0) map[k] = busy[k];
    const json = JSON.stringify(map);
    if (json === this.busyJson) return;
    this.busyJson = json;
    this.busyShells = map;
    setShared("tabs.busyShells", map);
    cx.notify();
  }

  // A tab dropped on the content: all its panes join tab `to` as a split
  // (docs/tasks/plan-tab-drag-split.md). The layout document is rewritten;
  // the moved terminals are labeled for their new tab first, or a chat would
  // restart a host it finds labeled for another tab.
  async moveTabToSplit(from, to, place) {
    if (this.moving) return;
    this.moving = true;
    const labeled = [];
    const label = async (list, tab) => {
      const rs = await Promise.all(list.map((t) => hc(["label", t, `herdr.tab=${tab}`])));
      const bad = rs.find((r) => r && r.code !== 0);
      if (bad) throw new Error((bad.stderr || bad.stdout || "hc label failed").trim());
    };
    try {
      for (let tries = 0; ; tries++) {
        const r = await rpc("doc.get", { name: "herdr-app" });
        const next = mergeTab(r?.value, from, to, place, () => `s${randomBytes(16).toString("hex")}`);
        if (!next) throw new Error("these tabs can't be joined (another space, or a layout this mod doesn't know)");
        if (!labeled.length) { labeled.push(...terminalsOf(findTab(r.value, from).tab)); await label(labeled, to); }
        try { await rpc("doc.set", { name: "herdr-app", value: next, version: r.version ?? 0 }); break; }
        catch (e) { if (e.kind !== "conflict" || tries >= 2) throw e; }
      }
      // A file tab's slot names its tab: point it at the new one, pinned (a preview closes its whole tab).
      const slots = shared("file-view.slots") ?? {};
      if (Object.values(slots).some((sl) => sl?.tabId === from)) {
        setShared("file-view.slots", Object.fromEntries(Object.entries(slots).map(([k, sl]) => [k, sl?.tabId === from ? { ...sl, tabId: to, preview: false } : sl])));
      }
    } catch (e) {
      if (labeled.length) await label(labeled, from).catch(() => {});
      notify({ title: "Tab not moved", body: String(e?.message ?? e), level: "warning" });
    } finally {
      this.moving = false;
    }
  }

  computeShown() {
    const allSpaces = spaces();
    const activeSpace = allSpaces.find((p) => p.active);
    if (!activeSpace) return { activeSpace: null, allSpaces, ps: [], groupSpaces: [], shown: [] };
    const ps = panes();
    const entries = (sps) => sps.flatMap((sp) => (sp.tabs ?? []).map((tab, indexInSpace) => ({ space: sp, tab, indexInSpace })));
    let groupSpaces = [activeSpace];
    let shown = entries(groupSpaces);
    // Spaces mod: which sidebar group (a space, or a worktree listed by its tabs' cwd) each tab sits in.
    // The bar then shows only the active tab's group, wherever its tabs' spaces are.
    const groups = shared("space-folders.tabGroups");
    const here = shown.find((e) => e.space.active && e.tab.active);
    const group = here && groups?.[here.tab.id];
    if (group) {
      shown = entries(allSpaces).filter((e) => (groups[e.tab.id] ?? e.space.id) === group);
      groupSpaces = allSpaces.filter((sp) => shown.some((e) => e.space.id === sp.id));
    }
    return { activeSpace, allSpaces, ps, groupSpaces, shown };
  }

  step(dir) {
    const { activeSpace, shown } = this.computeShown();
    if (!activeSpace || shown.length <= 1) return;
    const at = shown.findIndex((e) => e.space.active && e.tab.active);
    const from = at >= 0 ? at : dir > 0 ? -1 : shown.length;
    for (let n = 1; n <= shown.length; n++) {
      const next = shown[(((from + dir * n) % shown.length) + shown.length) % shown.length];
      if (!next.tab.settled) {
        if (next.space.id !== activeSpace.id) run("space.select", { id: next.space.id });
        if (!next.tab.active) run("tab.select", { id: next.tab.id });
        return;
      }
    }
  }

  // The wheel only pans the tab bar, one tab per notch (or per 40 px of
  // touchpad swipe); it never selects a tab.
  wheel(e) {
    const { shown } = this.computeShown();
    if (shown.length < 2) return;
    let d = e.delta_lines ? (e.delta_lines.y || e.delta_lines.x) : (e.delta.y || e.delta.x);
    if (!d) return;
    if (!e.delta_lines) {
      const s = this.swipe;
      if (e.touch_phase === "started" || Date.now() - s.at > 250) s.acc = 0;
      s.at = Date.now(); s.acc += d;
      if (Math.abs(s.acc) < 40) return;
      d = s.acc; s.acc = 0;
    }
    // scroll_to_item leaves visible items alone, so track the pixel offset
    // ourselves and reveal the first hidden tab on the wanted side.
    const gap = 3, w = (i) => this.w[i] ?? 100;
    const left = (i) => { let x = 0; for (let k = 0; k < i; k++) x += w(k) + gap; return x; };
    const off = this.off, end = off + this.barW;
    let target;
    if (d < 0) { // right
      target = shown.findIndex((_, i) => left(i) + w(i) > end + 1);
      if (target < 0) return;
      this.off = left(target) + w(target) - this.barW;
    } else {
      target = -1;
      for (let i = 0; i < shown.length; i++) if (left(i) < off - 1) target = i;
      if (target < 0) return;
      this.off = left(target);
    }
    this.scroll.scroll_to_item(target);
  }

  // Mirror scroll_to_item's smallest-scroll rule for the tracked offset.
  reveal(i) {
    let x = 0; for (let k = 0; k < i; k++) x += (this.w[k] ?? 100) + 3;
    const r = x + (this.w[i] ?? 100);
    if (x < this.off) this.off = x; else if (r > this.off + this.barW) this.off = r - this.barW;
  }

  render() {
    const t = theme();
    const { activeSpace: space, allSpaces, ps, groupSpaces, shown } = this.computeShown();
    // A preview file tab (italic, unpinned) is temporary: close it as soon as another tab becomes active
    // in its space. Editing pins a tab, so a preview never holds unsaved changes.
    this.lastActiveBySpace ??= new Map();
    for (const k of this.lastActiveBySpace.keys()) if (!allSpaces.some((sp) => sp.id === k)) this.lastActiveBySpace.delete(k); // closed spaces
    for (const sp of allSpaces) {
      const cur = sp.tabs?.find((tb) => tb.active)?.id;
      const was = this.lastActiveBySpace.get(sp.id);
      if (cur) this.lastActiveBySpace.set(sp.id, cur);
      if (shared("files-tabs.settings")?.closePreview === false || !was || !cur || was === cur || !sp.tabs?.some((tb) => tb.id === was)) continue;
      if (Object.values(shared("file-view.slots") ?? {}).some((sl) => sl?.tabId === was && sl.preview)) run("tab.close", { id: was, confirmed: true });
    }
    const active = shown.findIndex((e) => e.space.active && e.tab.active);
    const selected = shown[active]?.tab?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const fileSlots = Object.entries(shared("file-view.slots") ?? {});
    const navView = shared("nav.view");
    const pageIsShown = pageShown(navView);
    const blockedByTab = new Map();
    const doneByTab = new Map();
    const shellsBusy = shared("tabs.busyShells") ?? this.busyShells ?? {};
    for (const a of agents()) {
      const st = busyStatus(a.status, shellsBusy[a.address] ?? 0);
      if (st === "blocked") blockedByTab.set(a.tab, (blockedByTab.get(a.tab) ?? 0) + 1);
      else if (st === "done") doneByTab.set(a.tab, (doneByTab.get(a.tab) ?? 0) + 1);
    }
    const item = (entry, i) => {
      const { space: sp, tab: c, indexInSpace } = entry;
      const isActive = tabDrawnActive(sp.active && c.active, pageIsShown);
      const tabShells = ps.some((p) => p.tab === c.id && p.terminal && (shellsBusy[p.terminal] ?? 0) > 0);
      const blockedCount = blockedByTab.get(c.id) ?? (c.status === "blocked" ? 1 : 0);
      const doneCount = doneByTab.get(c.id) ?? (c.status === "done" && !tabShells ? 1 : 0);
      const lead = ps.find(p => p.tab === c.id && p.program?.agent) ?? ps.find(p => p.tab === c.id);
      const program = lead?.program;
      const fileEntry = lead?.mod === "dg-file-view" ? fileSlots.find(([, s]) => s?.tabId === c.id) : null;
      const fileSlot = fileEntry?.[1] ?? null;
      const isFileTab = lead?.mod === "dg-file-view";
      const isPreview = Boolean(isFileTab && fileSlot?.preview);
      const baseName = label(c, lead);
      const name = groupSpaces.length > 1 && sp.named && !c.named && sp.tabs.length === 1 ? sp.name : baseName;
      const borderColor = isActive
        ? t.border
        : blockedCount > 0
          ? t.ansi1 + "B3"
          : doneCount > 0
            ? t.done + "73"
            : t.chrome;
      const working = blockedCount === 0 && doneCount === 0 && (c.status === "working" || tabShells);
      const stColor = blockedCount > 0 ? t.ansi1 : doneCount > 0 ? t.done : working ? t.working : null;
      const iconEl = isFileTab
        ? (fileSlot?.kind === "file" && fileSlot?.path && shared("files-tabs.settings")?.materialIcons !== false
            ? image(iconPath(iconFor(fileSlot.path.split("/").pop(), false, false))).size(14).flex_none().opacity(isPreview ? 0.65 : 1)
            : svg(fileSlot?.kind === "diff" ? "mods/changes/changes.svg" : "mods/files/file.svg").size(13).flex_none().text_color(isPreview ? t.dim : t.muted))
        : program?.icon ? (program.tint ? svg(program.icon).size(14).text_color(t.muted) : image(program.icon).size(14)) : null;
      // Status is a dot on the icon corner (blocked, done or working) instead of a separate badge.
      const iconBox = div().relative().flex_none().when(Boolean(iconEl), el => el.child(iconEl))
        .when(Boolean(stColor) && !working, el => el.child(div().absolute().right(-2).bottom(-2).size(7).rounded(4).bg(stColor).border(1).border_color(isActive ? t.raised : t.chrome)))
        .when(working, el => el.child(div().absolute().right(-4).bottom(-4).child(svg("mods/workspace-chrome/spinner.svg").size(10).flex_none().text_color(t.working).spin(900))));
      return h_flex().id(`tab-${c.id}`).h(29).px(10).gap(7).rounded(7).items_center().flex_none().text_size(12.8)
        // A rename or status dot on this or an earlier tab can push the active one out.
        .on_size_change((size, cx) => { this.w[i] = size.width; if (i <= active) { this.scroll.scroll_to_item(active); this.reveal(active); cx.notify(); } })
        .border(1).border_color(this.dragOut && this.pressed === i ? t.accent ?? t.foreground : borderColor).bg(isActive ? t.raised : t.chrome).text_color(isPreview ? (isActive ? t.muted : t.dim) : (isActive ? t.foreground : t.muted))
        .hover(s => s.bg(t.hover))
        .on_mouse_down("left", (e, cx) => {
          cx.stop_propagation();
          this.pressed = i;
          this.pressedId = c.id; // the tab list can change before the release: the id says which tab was pressed
          if (e.click_count === 2) {
            if (isPreview && fileEntry) {
              const all = shared("file-view.slots") ?? {};
              if (all[fileEntry[0]]) setShared("file-view.slots", { ...all, [fileEntry[0]]: { ...all[fileEntry[0]], preview: false } });
              return;
            }
            if (space && sp.id !== space.id) run("space.select", { id: sp.id });
            run("tab.rename", { id: c.id });
          }
        })
        .on_mouse_up("left", (e, cx) => {
          const from = this.pressed; this.pressed = null;
          const pressedId = this.pressedId; this.pressedId = null;
          if (from !== null && from !== i) {
            const src = shown[from];
            if (!src || src.tab.id !== pressedId) return; // the tabs changed during the drag: nothing is moved
            // Dropped on the middle half of another tab: join it as a split (Shift: under it). Its edges reorder.
            const x = e.local_position?.x, w = e.bounds?.width;
            if (src.space.id === sp.id && w > 0 && x > w * 0.25 && x < w * 0.75) {
              const place = e.modifiers?.shift ? "down" : "right";
              cx.spawn(async (cx) => { await this.moveTabToSplit(src.tab.id, c.id, place); if (!c.active) run("tab.select", { id: c.id }); cx.notify(); });
              return;
            }
            if (src.space.id === sp.id) run("tab.move", { id: src.tab.id, index: indexInSpace + 1 });
            else run("space.move", { id: src.space.id, index: allSpaces.findIndex(x => x.id === sp.id) + 1 });
          } else {
            if (space && sp.id !== space.id) run("space.select", { id: sp.id });
            if (!c.active) run("tab.select", { id: c.id });
            if (pageClickAction({ kind: isFileTab ? "file" : "terminal", id: c.id, active: c.active }, pageIsShown) === "terminals") run("dg-nav.view:terminals");
          }
        })
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          const target = { id: c.id, space: sp.id };
          if (fileSlot?.path && fileSlot?.root) {
            const sep = fileSlot.root.endsWith("/") ? "" : "/";
            openOverlay({ mod: "dg-files", kind: "popup", width: 190, height: 112, props: { contextMenu: {
              path: fileSlot.path, fullPath: fileSlot.root + sep + fileSlot.path, tabTarget: target,
            } } });
            return;
          }
          openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target } });
        })
        .child(iconBox)
        .child(div().max_w(Number(shared("files-tabs.settings")?.tabMaxWidth) || 170).truncate().when(isPreview, el => el.italic()).child(c.zoomed ? `${name} Z` : name))
        // Every tab has its ✕, so switching tabs doesn't change their widths.
        .child(div().id(`close-${c.id}`).size(12).flex_none().rounded(3).text_color(t.dim).hover(s => s.text_color(t.foreground))
          .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); if (closeAction({ kind: isFileTab ? "file" : "terminal", id: c.id }) === "tab.close") run("tab.close", { id: c.id, confirmed: true }); })
          .child(svg("mods/pane/close.svg").size(12)));
    };
    // Page tabs (Usage, Skills, ...) from dg-nav: same look as a file tab; no drag, rename or menu.
    const pageItem = (pt) => {
      const tab = { kind: "page", id: pt.id, active: pt.active };
      return h_flex().id(`page-${pt.id}`).h(29).px(10).gap(7).rounded(7).items_center().flex_none().text_size(12.8)
        .border(1).border_color(pt.active ? t.border : t.chrome).bg(pt.active ? t.raised : t.chrome).text_color(pt.preview ? (pt.active ? t.muted : t.dim) : (pt.active ? t.foreground : t.muted))
        .hover(s => s.bg(t.hover))
        // A preview page (italic) is replaced by the next page; a double click pins it.
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); if (e.click_count === 2 && pt.preview) run(`dg-nav.pin-page:${pt.id}`); })
        .on_mouse_up("left", () => { if (pageClickAction(tab, pageIsShown) === "focus-page") run(`dg-nav.view:${pt.id}`); })
        .when(Boolean(pt.icon), el => el.child(svg(pt.icon).size(13).flex_none().text_color(pt.active ? t.foreground : t.muted)))
        .child(div().max_w(Number(shared("files-tabs.settings")?.tabMaxWidth) || 170).truncate().when(Boolean(pt.preview), el => el.italic()).child(pt.label))
        .child(div().id(`close-page-${pt.id}`).size(12).flex_none().rounded(3).text_color(t.dim).hover(s => s.text_color(t.foreground))
          .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); if (closeAction(tab) === "close-page") run(`dg-nav.close-page:${pt.id}`); })
          .child(svg("mods/pane/close.svg").size(12)));
    };
    const root = layout(), sidebar = find(root, "sidebar"), w = window();
    // Old saved rails and a dragged-narrow sidebar can be smaller than the window buttons.
    const lightsPadding = w?.platform === "macos" && w.titlebar === "none" && !w.fullscreen && root?.traffic_lights
      ? Math.max(10, (root.traffic_lights[0] + 64) / settings().zoom - (sidebar?.hidden ? 0 : sidebar?.size?.px ?? 0))
      : 10;
    return h_flex().size_full().min_w(0).px(10).pl(lightsPadding).gap(3).items_center().bg(t.chrome).border_b(1).border_color(t.border)
      .on_mouse_up("left", () => { this.pressed = null; this.dragOut = false; })
      // A pressed tab released below the bar joins the active tab as a split: right, or down
      // (Shift held, or dropped near the window's bottom, known from the lowest the pointer has been).
      .on_window_mouse_move((e, cx) => {
        if (e.position.y > (this.maxY ?? 0)) this.maxY = e.position.y;
        if (this.pressed === null) return;
        const out = e.pressed_button === "left" && e.local_position.y > e.bounds.height;
        if (out !== Boolean(this.dragOut)) { this.dragOut = out; cx.notify(); }
      })
      .on_window_mouse_up("left", (e, cx) => {
        const from = this.pressed !== null ? shown[this.pressed] : null;
        const was = this.dragOut;
        this.dragOut = false;
        if (!from || !e.bounds || e.position.x < e.bounds.x) return; // (left of the bar: the sidebar)
        const barBottom = e.bounds.y + e.bounds.height;
        const where = dropPlace(e.position, barBottom, Math.max(this.maxY ?? 0, e.position.y));
        if (!where) { if (was) cx.notify(); return; } // in the bar: the tab's own mouse up reorders or selects
        this.pressed = null;
        cx.notify();
        const to = shown[active]?.tab;
        if (!to || to.id === from.tab.id) return void notify({ title: "Tab not moved", body: "Drop another tab here to split it with this one.", level: "info" });
        const place = e.modifiers?.shift ? "down" : where;
        cx.spawn(async (cx) => { await this.moveTabToSplit(from.tab.id, to.id, place); cx.notify(); });
      })
      .on_scroll_wheel((e, cx) => { this.wheel(e); cx?.notify?.(); })
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_center().gap(3).overflow_x_scrollbar().track_scroll(this.scroll)
        .on_size_change((size, cx) => { this.barW = size.width; if (active >= 0) { this.scroll.scroll_to_item(active); this.reveal(active); cx.notify(); } })
        .children([...shown.map(item), ...pageTabs(navView).map(pageItem), button("tab-new", "+", () => { const m = newMenuSpec(blockProps()); if (m.run) run(m.run); else openOverlay(m); })]))
      .when(w?.buttons && this.winControls, el => el.child(button("minimize", w.platform === "windows" ? svg("mods/dg-tabs/win-min.svg").size(16) : "−", () => run("window.minimize")))
        .child(button("maximize", w.platform === "windows" ? svg(`mods/dg-tabs/${w.maximized ? "win-restore" : "win-max"}.svg`).size(16) : "□", () => run("window.maximize")))
        .child(button("close-window", w.platform === "windows" ? svg("mods/dg-tabs/win-close.svg").size(16) : svg("mods/pane/close.svg").size(13), () => run("window.close"))));
  }
}
