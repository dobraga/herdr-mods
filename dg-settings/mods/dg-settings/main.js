// Settings for this repo's mods (one page per mod); Herdr's own settings open from "Native settings" (app.settings).

import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex, Scrollbar, InputState, Input } from "gpui-base";
import * as fs from "fs/promises";
import {
  run,
  theme,
  updates,
  shared,
  setShared,
  appHome,
  readTextFile,
  writeTextFile,
  props,
  closeOverlay,
  notify,
  layout,
  checking,
  exec,
} from "herdr";
import { normalizeSegments, segmentDefaults, applySaved, stepValue, formatValue } from "./segment-rows.js";
import { ProfilesDialogController } from "./profiles-dialog.js";
import { onOf, readOn, writeOn } from "./machine-io.js";
import { profilesOn, machineLabel } from "./machine.js";
import { WC, tint, tile, header, segmented, pill, caption, cardRow, button, styleOf } from "./look.js";
import { normalize, optionsOf, layoutText, LAYOUT_NAME } from "./compose.js";
import { cleanStyle, STYLE_KEYS, isHex, parseSettingsText, withAccent, THEMES, themeOf } from "./style.js";
import { STATIC_MODELS, listsModels, shape, baseOf, pickModel as pickModelFor, pickEffort as pickEffortFor, effortOf, levelsOf } from "./agent-models.js";
import { NAV_GROUPS, sectionOf, profilesTabFor } from "./sections.js";

const SECTIONS = [
  { id: "git", title: "Profiles & Accounts", icon: "mods/dg-prs/pull-request.svg", about: "Profiles, their GitHub and Bitbucket accounts, sync and alerts" },
  { id: "style", title: "Layout & Style", icon: "frame/settings/palette.svg", about: "Window layout, and the corners, density, header and accent of every panel" },
  { id: "spaces", title: "Spaces", icon: WC + "sidebar.svg", about: "How the space sidebar is listed" },
  { id: "chat", title: "Herdr Chat", icon: "frame/welcome/messages.svg", about: "Native chat for AI agents and the Ctrl+T key" },
  { id: "files", title: "Files & Explorer", icon: WC + "files.svg", about: "Folder tree, file tabs, the Diff view and ignored names" },
  { id: "tasks", title: "Tasks", icon: "mods/dg-tasks/tasks.svg", about: "Time limit, catch-up and notifications of runs" },
  { id: "inbox", title: "Inbox", icon: "mods/dg-inbox/inbox.svg", about: "Asks, the detection model and what the Inbox lists" },
  { id: "notes", title: "Notes", icon: "mods/dg-notes/notes.svg", about: "Folder where per-space Markdown notes are saved" },
  { id: "sessions", title: "Sessions", icon: WC + "terminal.svg", about: "Resume and hibernate Claude sessions" },
  { id: "usage", title: "Status bar", icon: WC + "panel-bottom.svg", about: "What the bottom bar shows, how often it samples, and live ports" },
];

// Rows of one card, a 1 px divider between them (none after the last).
const divided = (t, items) => items.flatMap((x, i) => (i ? [div().w_full().h(1).bg(t.border), x] : [x]));

const QUICK_OPEN_IGNORE = ["*.pyc", "__pycache__", ".venv", "venv", "node_modules", ".git", ".DS_Store", ".mypy_cache", ".pytest_cache", ".ruff_cache"];

// Non-pluggable status bar keys. The pluggable ones (segment toggles and their settings) come from the
// `status.segments` metadata that dg-status-bar publishes; see segment-rows.js.
const USAGE_DEFAULTS = { showComputer: true, showBranch: true, showAgents: true, showPrs: true, showSystem: true, showHerdr: true, showDisk: true, showNet: true, showMedia: true, showProcs: true, showSpark: true, sysInterval: 3, diskInterval: 10, diskTop: 3 };
const BAR_ITEMS = ["showComputer", "showBranch", "showAgents", "showPrs", "showSystem", "showHerdr", "showDisk", "showNet", "showMedia", "showProcs", "showSpark"];

/** Writes a settings file, but never over one that exists and is not a valid JSON object: the form was showing defaults, and saving them would erase what the user (or another tool) wrote. */
async function writeJsonGuarded(file, value, merge) {
  const existing = await readTextFile(file);
  let disk = null;
  if (existing && existing.trim()) {
    try { const j = JSON.parse(existing); if (j && typeof j === "object" && !Array.isArray(j)) disk = j; } catch {}
    if (!disk) throw new Error(`${file.split("/").pop()} is not a valid JSON object; fix or delete it first (nothing was saved)`);
  }
  // `merge(disk)` lets a caller keep what another writer changed since the form loaded.
  await writeTextFile(file, JSON.stringify(disk && merge ? merge(disk) : value, null, 2) + "\n", existing);
}

export default class SettingsCustom extends View {
  init(_props, cx) {
    const p = props() ?? {};
    this.section = sectionOf(p.section);
    this.ignoreInput = InputState.new({ placeholder: "Add a name or glob and press Enter: node_modules, *.pyc" });
    this.ignoreInput.on("change", (_e, cx) => {
      if (this.ignoreInput.value().includes(",")) this.addIgnored(cx);
    });
    this.ignoreInput.on("submit", (_e, cx) => this.addIgnored(cx));
    this.portsIgnoreInput = InputState.new({ placeholder: "Process name to hide, then Enter: ArmouryCrate, Riot" });
    this.portsIgnoreInput.on("change", (_e, cx) => {
      if (this.portsIgnoreInput.value().includes(",")) this.addPortsIgnored(cx);
    });
    this.portsIgnoreInput.on("submit", (_e, cx) => this.addPortsIgnored(cx));

    this.accentInput = InputState.new({ placeholder: "#rrggbb, then Enter" });
    this.accentInput.on("submit", (_e, cx) => this.submitAccent(cx));
    this.accent = null;
    this.accentCustom = false;
    this.styleError = null;

    this.notesDirInput = InputState.new({ placeholder: "~/.config/herdr-app/data/notes/spaces" });
    this.notesDirInput.on("submit", (_e, cx) => this.saveNotesDir(cx));
    this.notesSettings = { dir: "" };
    this.notesError = null;

    this.chatState = { enabled: true, cliIntercept: true };
    this.chatBusy = false;
    this.chatStatus = null;
    this.chatError = null;

    this.profilesCtrl = new ProfilesDialogController(cx, {
      embedded: true,
      selectProfile: p.selectProfile,
      tab: profilesTabFor(p.section),
      deferLoad: this.section !== "git",
    });

    this.handle = cx.focus_handle();
    if (checking()) return;
    this.handle.focus();

    this.openSection(this.section, cx);
  }

  // Runs the loader of one page; serves the first page (init) and the nav click.
  openSection(id, cx) {
    this.section = id;
    this.handle.focus();
    if (id === "git") this.profilesCtrl.ensureLoaded(cx);
    if (id === "inbox") { this.ensureInboxInputs(); cx.spawn(async (cx) => { await this.loadInboxSettings(); cx.notify(); }); }
    if (id === "notes") cx.spawn(async (cx) => { await this.loadNotesSettings(); cx.notify(); });
    if (id === "sessions") cx.spawn(async (cx) => { await this.loadSessionsSettings(); cx.notify(); });
    if (id === "tasks") cx.spawn(async (cx) => { await this.loadTasksSettings(); cx.notify(); });
    if (id === "usage") cx.spawn(async (cx) => { await this.loadUsageSettings(); await this.loadPortsSettings(); cx.notify(); });
    if (id === "files") cx.spawn(async (cx) => { await this.loadFilesSettings(); cx.notify(); });
    if (id === "chat") cx.spawn(async (cx) => { await this.loadChatState(); cx.notify(); });
    if (id === "spaces") cx.spawn(async (cx) => { await this.loadSpacesSettings(); cx.notify(); });
    if (id === "style") cx.spawn(async (cx) => { await this.loadStyleSettings(); await this.loadLayout(); cx.notify(); });
    cx.notify();
  }

  // The sidebar style is read live from this shared value, which only Spaces.init fills; seed it from the file when still unset.
  async loadSpacesSettings() {
    if (shared("space-folders.settings") !== undefined) return;
    try {
      setShared("space-folders.settings", JSON.parse((await readTextFile(`${appHome()}/data/space-folders/settings.json`)) || "{}"));
    } catch {}
  }

  keysFile() {
    return `${appHome()}/keys.json`;
  }

  chatStateFile() {
    return `${appHome()}/data/herdr-chat/state.json`;
  }

  usageSettingsFile() {
    return `${appHome()}/data/workspace-status-usage/settings.json`;
  }

  segments() {
    return normalizeSegments(shared("status.segments"));
  }

  usageDefaults() {
    return { ...USAGE_DEFAULTS, ...segmentDefaults(this.segments()) };
  }

  async loadUsageSettings() {
    const segs = this.segments();
    let next = this.usageDefaults();
    let extra = {};
    try {
      const p = JSON.parse((await readTextFile(this.usageSettingsFile())) || "{}");
      ({ next, extra } = applySaved(p, segs, next));
      for (const k of BAR_ITEMS) if (p?.[k] === false) next[k] = false;
      if ([2, 3, 5, 10].includes(Number(p?.sysInterval))) next.sysInterval = Number(p.sysInterval);
      if ([5, 10, 30, 60].includes(Number(p?.diskInterval))) next.diskInterval = Number(p.diskInterval);
      if ([3, 5, 10].includes(Number(p?.diskTop))) next.diskTop = Number(p.diskTop);
    } catch {}
    this.usageSettings = next;
    this.usageExtra = extra;
  }

  updateUsageSettings(patch, cx) {
    const cur = this.usageSettings ?? this.usageDefaults();
    const next = { ...cur, ...patch };
    if (Number.isFinite(next.warn) && Number.isFinite(next.critical)) next.warn = Math.max(0, Math.min(next.warn, next.critical - 5));
    if (Number.isFinite(next.ctxWarn) && Number.isFinite(next.ctxCritical)) next.ctxWarn = Math.max(0, Math.min(next.ctxWarn, next.ctxCritical - 5));
    this.usageSettings = next;
    const out = { ...(this.usageExtra ?? {}), ...next };
    setShared("usage.settings", out);
    this.usageError = null;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await fs.mkdir(`${appHome()}/data/workspace-status-usage`, { recursive: true });
        const file = this.usageSettingsFile();
        await writeJsonGuarded(file, out);
      } catch (e) {
        this.usageError = String(e?.message ?? e);
        notify({ title: "Failed to save Usage settings", body: this.usageError, level: "error" });
      } finally {
        cx.notify();
      }
    });
  }

  usageTab(t) {
    const st = this.usageSettings ?? this.usageDefaults();
    const segs = this.segments();
    const set = (patch) => (_e, cx) => this.updateUsageSettings(patch, cx);
    const tg = (id, key, title, about) => this.row(t, title, about, this.toggle(t, id, st[key], set({ [key]: !st[key] })));
    const dimmed = (on, ...rows) => v_flex().w_full().opacity(on ? 1 : 0.45).children(divided(t, rows));
    // Two toggles per line: short metric switches read better as a grid than a long list.
    const grid2 = (...cells) => v_flex().w_full().children(Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) =>
      h_flex().w_full().gap(24).children(cells.slice(i * 2, i * 2 + 2).map((c) => div().flex_1().min_w(0).child(c)))));
    const notRunning = () => div().py(8).text_size(12.5).text_color(t.dim).child("Status bar mod not running");
    const segToggle = (id, seg) => tg(id, seg.key, seg.title, seg.about);
    // One row per descriptor published by the segment: toggle, choice (segmented) or stepper.
    const settingRow = (seg, d) => {
      const id = `st-${seg.id}-${d.key}`;
      if (d.kind === "toggle") return tg(id, d.key, d.title, d.about);
      if (d.kind === "choice") {
        return this.row(t, d.title, d.about, segmented(t, id, d.options ?? [], st[d.key], (v, cx) => this.updateUsageSettings({ [d.key]: v }, cx)));
      }
      const cur = Number.isFinite(Number(st[d.key])) ? Number(st[d.key]) : d.default;
      return this.row(t, d.title, d.about, this.stepper(t, id, formatValue(d, cur), set({ [d.key]: stepValue(d, st, -1) }), set({ [d.key]: stepValue(d, st, 1) })));
    };
    const itemSegs = (segs ?? []).filter((s) => s.group === "item");
    const systemSegs = (segs ?? []).filter((s) => s.group === "system");
    // Inline (not pluggable) system items keep fixed slots between the generated segments; orders match dg-status-bar.
    const sysCells = [
      { order: 30, cell: tg("st-sys-herdr", "showHerdr", "Herdr", "Memory used by Herdr and what it runs, in GB.") },
      { order: 40, cell: tg("st-sys-disk", "showDisk", "Disk", "Root disk used %.") },
      { order: 70, cell: tg("st-sys-net", "showNet", "Network", "Download / upload per second.") },
      ...systemSegs.map((seg) => ({ order: seg.order, cell: segToggle(`st-sys-${seg.id}`, seg) })),
    ].sort((a, b) => a.order - b.order).map((c) => c.cell);
    const intervals = segmented(t, "st-sys-int", [2, 3, 5, 10].map((n) => ({ value: n, label: `${n}s` })), st.sysInterval, (v, cx) => this.updateUsageSettings({ sysInterval: v }, cx));
    const diskIntervals = segmented(t, "st-disk-int", [5, 10, 30, 60].map((n) => ({ value: n, label: `${n}m` })), st.diskInterval, (v, cx) => this.updateUsageSettings({ diskInterval: v }, cx));
    const diskTops = segmented(t, "st-disk-top", [3, 5, 10].map((n) => ({ value: n, label: String(n) })), st.diskTop, (v, cx) => this.updateUsageSettings({ diskTop: v }, cx));
    const gauges = [
      ...itemSegs.filter((seg) => seg.settings.length).map((seg) => dimmed(st[seg.key] !== false, ...seg.settings.map((d) => settingRow(seg, d)))),
      ...(segs ? [] : [notRunning()]),
    ];
    return this.page(t, "usage", [
      this.group(t, "st-bar-items", "Items", [
        tg("st-bar-computer", "showComputer", "Computer name", "The “This computer” / machine label."),
        tg("st-bar-branch", "showBranch", "Branch & PR", "Current git branch and its PR/CI chip."),
        tg("st-bar-agents", "showAgents", "Agents", "The “N agents” counter."),
        ...itemSegs.map((seg) => segToggle(`st-bar-${seg.id}`, seg)),
        tg("st-bar-prs", "showPrs", "Pull requests", "The PRs button that toggles the Pull Requests panel."),
        tg("st-bar-system", "showSystem", "System monitor", "CPU, memory, disk and network throughput (macOS and Linux)."),
        tg("st-bar-media", "showMedia", "Media player", "The now-playing pill, when a player is active."),
      ]),
      ...(gauges.length ? [this.group(t, "st-bar-gauges", "Usage gauges", gauges)] : []),
      this.group(t, "st-bar-sysmon", "System monitor", [
        dimmed(st.showSystem,
          grid2(...sysCells),
          ...(segs ? [] : [notRunning()]),
          this.row(t, "Refresh every", "How often the bar samples the system while the popup is closed (the popup samples faster while open).", intervals),
          tg("st-sys-procs", "showProcs", "Top processes in popup", "List the top 5 processes by CPU and memory. Runs ps only while the popup is open."),
          tg("st-sys-spark", "showSpark", "Sparklines in popup", "Short history graphs for CPU and network."),
          this.row(t, "Folders listed", "How many of the biggest folders the Disk card shows.", diskTops),
          this.row(t, "Folder scan every", "How often the Disk card re-measures the biggest folders in your home (slow du, about 40s). Runs only while the popup is open, independent of the refresh above.", diskIntervals),
        ),
      ]),
          this.portsGroup(t),
    ], { error: this.usageError ?? this.portsError, footer: `Settings files: ${this.usageSettingsFile()} (applied on the next usage refresh) · Ports: ${this.portsSettingsFile()}` });
  }

  filesSettingsFile() {
    return `${appHome()}/data/files-tabs/settings.json`;
  }

  tasksSettingsFile() {
    return `${appHome()}/data/tasks/settings.json`;
  }

  // The same file on a machine, relative to its home (the herdr-tasks there reads it).
  tasksSettingsRel() {
    return ".config/herdr-app/data/tasks/settings.json";
  }

  // The daemon (herdr-tasks) reads this file when a run starts; a task's own limit wins over it.
  async loadTasksSettings() {
    let minutes = 60, catchUp = 120, notify = "failures";
    const on = onOf(shared("space-folders.machine"));
    this.tasksOn = on;
    this.tasksReadFailed = false;
    try {
      const j = JSON.parse((on ? await readOn(exec, on, this.tasksSettingsRel()) : await readTextFile(this.tasksSettingsFile())) || "{}");
      const m = Number(j?.timeoutMinutes);
      if (Number.isFinite(m) && m > 0) minutes = m;
      const c = Number(j?.catchUpMinutes);
      if (Number.isFinite(c) && c !== 0) catchUp = c;
      if (["failures", "late", "all", "off"].includes(j?.notify)) notify = j.notify;
      if (on) this.tasksError = null;
    } catch (e) {
      if (on) { this.tasksError = String(e?.message ?? e); this.tasksReadFailed = true; }
    }
    if (this.tasksOn !== on) return;
    this.tasksSettings = { timeoutMinutes: minutes, catchUpMinutes: catchUp, notify };
  }

  updateTasksSettings(patch, cx) {
    // The remote file could not be read: the form shows defaults, and saving them would overwrite the real values.
    if (this.tasksOn && this.tasksReadFailed) { this.tasksError = `Not saved: ${this.tasksError ?? "the settings on that machine could not be read"}`; cx.notify(); return; }
    const next = { ...(this.tasksSettings ?? { timeoutMinutes: 60, catchUpMinutes: 120, notify: "failures" }), ...patch };
    this.tasksSettings = next;
    this.tasksError = null;
    cx.notify();
    const m = this.tasksOn ?? null;
    cx.spawn(async (cx) => {
      try {
        if (m) {
          await writeOn(exec, m, this.tasksSettingsRel(), JSON.stringify(next, null, 2) + "\n");
          return;
        }
        await fs.mkdir(`${appHome()}/data/tasks`, { recursive: true });
        const file = this.tasksSettingsFile();
        await writeJsonGuarded(file, next);
      } catch (e) {
        this.tasksError = String(e?.message ?? e);
        notify({ title: "Failed to save Tasks settings", body: this.tasksError, level: "error" });
      } finally {
        cx.notify();
      }
    });
  }

  // Inbox ----------------------------------------------------------------
  // data/inbox/settings.json: read by the Inbox panel every 15 s. The raw object is kept so keys we do not show survive a save.

  inboxSettingsFile() {
    return `${appHome()}/data/inbox/settings.json`;
  }

  async loadInboxSettings() {
    try { this.inboxRaw = JSON.parse((await readTextFile(this.inboxSettingsFile())) || "{}") ?? {}; } catch { this.inboxRaw = {}; }
    // Only agents with a headless mode (herdr-tasks ask) that are really installed.
    if (!this.inboxAgents) {
      const found = await Promise.all(["claude", "agy"].map(async (a) => {
        try { return (await exec("sh", ["-c", 'command -v "$1" >/dev/null 2>&1', "chk", a])).code === 0 ? a : null; } catch { return null; }
      }));
      this.inboxAgents = found.filter(Boolean);
    }
    // Models and effort levels per agent, discovered like the Tasks form does (one --help, plus `models` where it exists).
    this.inboxProbe ??= {};
    await Promise.all((this.inboxAgents ?? []).filter((a) => !this.inboxProbe[a]).map(async (a) => {
      let help = "", list = null;
      try { const r = await exec(a, ["--help"], { timeout: 10000 }); help = `${r.stdout}\n${r.stderr}`; } catch {}
      if (!STATIC_MODELS[a] && listsModels(help)) { try { list = (await exec(a, ["models"], { timeout: 20000 })).stdout; } catch {} }
      this.inboxProbe[a] = shape(a, help, list);
    }));
    for (const [id, input] of Object.entries(this.inboxInputs ?? {})) {
      const c = id === "" ? this.inboxRaw.classifier : this.inboxRaw.profiles?.[id];
      input.set_value(c?.model ?? "");
    }
  }

  // InputState.new cannot run in render: made here, from the click that opens the tab (one per target, kept on the view).
  ensureInboxInputs() {
    this.inboxInputs ??= {};
    const profiles = profilesOn(shared("space-folders"), onOf(shared("space-folders.machine")), []);
    for (const id of ["", ...profiles.map((p) => p.id)]) {
      if (this.inboxInputs[id]) continue;
      const input = InputState.new({ placeholder: "or a model id" });
      input.on("change", (_e, cx) => {
        const path = id === "" ? "classifier" : `profiles.${id}`;
        const cur = (id === "" ? this.inboxRaw?.classifier : this.inboxRaw?.profiles?.[id]) ?? {};
        const v = input.value().trim();
        if (v !== (cur.model ?? "")) this.updateInbox((o) => { const c = id === "" ? (o.classifier ??= {}) : ((o.profiles ??= {})[id] ??= {}); c.model = v; }, cx);
      });
      this.inboxInputs[id] = input;
    }
  }

  updateInbox(mutate, cx) {
    const next = JSON.parse(JSON.stringify(this.inboxRaw ?? {}));
    mutate(next);
    this.inboxRaw = next;
    this.inboxError = null;
    cx.notify();
    this.inboxTask?.cancel();
    this.inboxTask = cx.timer.after(400, async (cx) => {
      try {
        await fs.mkdir(`${appHome()}/data/inbox`, { recursive: true });
        const file = this.inboxSettingsFile();
        await writeJsonGuarded(file, this.inboxRaw);
      } catch (e) {
        this.inboxError = String(e?.message ?? e);
        notify({ title: "Failed to save Inbox settings", body: this.inboxError, level: "error" });
      } finally { cx.notify(); }
    });
  }

  // The Tasks form's dropdown and stepped range, drawn the same way (the toolkit's Select does not open from a plain click).
  inboxDropdown(id, options, value, t, pick) {
    const open = this.inboxOpen === id;
    const current = options.find(([v]) => v === value);
    const trigger = h_flex().id(`${id}-trigger`).w(300).h(30).px(9).gap(6).items_center().rounded(6).bg(t.raised).border_1()
      .border_color(open ? t.accent : t.border).cursor_pointer().hover((x) => x.bg(t.hover))
      .on_click((_e, cx) => { this.inboxOpen = open ? null : id; cx.notify(); })
      .child(div().flex_1().min_w(0).truncate().text_size(12.5).child(current ? current[1] : value || "Agent default"))
      .child(div().text_size(10).text_color(t.dim).child(open ? "▴" : "▾"));
    const list = v_flex().id(`${id}-list`).w(300).max_h(240).overflow_y_scrollbar().p(4).gap(1).rounded(8).bg(t.popover).border_1().border_color(t.border)
      .children(options.map(([v, label]) => h_flex().id(`${id}-opt-${v || "d"}`).h(26).px(8).items_center().rounded(5).text_size(12).cursor_pointer().gap(8)
        .bg(v === value ? t.selected : t.popover).text_color(v === value ? t.foreground : t.muted).hover((x) => x.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => { this.inboxOpen = null; pick(v, cx); })
        .child(div().flex_1().min_w(0).truncate().child(label))
        .child(div().flex_none().text_size(10).text_color(t.dim).child(v))));
    return v_flex().gap(4).child(trigger).when(open, (el) => el.child(list));
  }

  // "Default" then each level as a segment, filled up to the chosen one; clicking the chosen one again goes back to Default.
  inboxRange(id, levels, value, t, pick) {
    const at = levels.indexOf(value);
    return v_flex().gap(4).w(300)
      .child(h_flex().gap(3).children(levels.map((lv, i) => div().id(`${id}-${lv}`).flex_1().h(8).rounded(4).cursor_pointer()
        .bg(i <= at ? t.accent : t.raised).hover((x) => x.opacity(0.8)).on_click((_e, cx) => pick(i === at ? "" : lv, cx)))))
      .child(h_flex().children(levels.map((lv, i) => div().flex_1().text_size(10.5).text_color(i === at ? t.foreground : t.dim).child(lv))))
      .child(div().text_size(11).text_color(t.dim).child(at < 0 ? "Effort: the agent decides" : `Effort: ${value}`));
  }

  inboxTab(t) {
    const raw = this.inboxRaw ?? {};
    const get = (path, d) => path.split(".").reduce((o, k) => o?.[k], raw) ?? d;
    const set = (o, path, v) => { const ks = path.split("."); let c = o; for (const k of ks.slice(0, -1)) c = c[k] = c[k] && typeof c[k] === "object" ? c[k] : {}; c[ks.at(-1)] = v; };
    const pills = (list) => h_flex().gap(6).flex_wrap().children(list);
    // The switch writes the inverse of the value drawn in this render (`on` is read once here), never a fresh read.
    const sw = (id, path, d) => { const on = get(path, d); return this.toggle(t, id, on, (_e, cx) => this.updateInbox((o) => set(o, path, !on), cx)); };
    const agents = this.inboxAgents ?? [];
    // One chooser per target: the default, and each space profile (personal, work...) that may override it.
    const profiles = profilesOn(shared("space-folders"), onOf(shared("space-folders.machine")), []);
    const targets = [{ id: "", name: "Default", path: "classifier" }, ...profiles.map((p) => ({ id: p.id, name: p.name ?? p.id, path: `profiles.${p.id}` }))];
    const chooser = (tg) => {
      const cur = get(tg.path, null);
      const isDefault = tg.id === "";
      const agent = cur?.agent || (isDefault ? "claude" : "");
      const col = v_flex().gap(6);
      col.child(pills([
        ...(isDefault ? [] : [pill(t, `st-inbox-${tg.id}-inherit`, "Use default", !agent, (cx) => this.updateInbox((o) => { if (o.profiles) delete o.profiles[tg.id]; }, cx))]),
        ...agents.map((a) => pill(t, `st-inbox-${tg.id}-ag-${a}`, a === "agy" ? "Antigravity" : "Claude Code", agent === a, (cx) => { this.updateInbox((o) => { set(o, `${tg.path}.agent`, a); set(o, `${tg.path}.model`, ""); set(o, `${tg.path}.effort`, ""); }, cx); this.inboxInputs?.[tg.id]?.set_value(""); })),
      ]));
      if (agent) {
        const pr = this.inboxProbe?.[agent];
        const models = pr?.models ?? [];
        const modelNow = cur?.model ?? "";
        const baseNow = baseOf(pr?.variants, modelNow);
        const apply = (r, cx) => { this.updateInbox((o) => { set(o, `${tg.path}.model`, r.model); set(o, `${tg.path}.effort`, r.effort ?? ""); }, cx); this.inboxInputs?.[tg.id]?.set_value(r.model); };
        const levels = levelsOf(pr?.variants, modelNow, pr?.efforts);
        col.child(models.length
          ? this.inboxDropdown(`st-inbox-${tg.id}-model`, [["", "Agent default"], ...models], baseNow, t, (v, cx) => apply(pickModelFor(pr.variants, v, cur?.effort ?? ""), cx))
          : (this.inboxInputs?.[tg.id] ? div().w(260).h(28).px(8).rounded(6).border_1().border_color(t.border).bg(t.background).child(Input.new(this.inboxInputs[tg.id]).w_full().h_full().text_size(12.5).text_color(t.foreground)) : div()));
        if (levels.length > 1) col.child(this.inboxRange(`st-inbox-${tg.id}-effort`, levels, effortOf(pr?.variants, modelNow, cur?.effort ?? ""), t, (lv, cx) => apply(pickEffortFor(pr?.variants, modelNow, lv), cx)));
      }
      return this.row(t, tg.name, isDefault ? "Used for every space without its own choice." : `Used for the spaces of the ${tg.name} profile.`, col);
    };
    const SOURCES = [["agents", "Agents"], ["asks", "Asks"], ["prs", "PR alerts"], ["tasks", "Task runs"]];
    return this.page(t, "inbox", [
      this.group(t, "st-inbox-asks-g", "Asks", [
        this.row(t, "Ask cards", "Show what blocked agents are asking, and answer from the card.", sw("st-inbox-asks", "asks.enabled", true)),
        this.row(t, "Detect plain-text questions", "When an agent ends a turn asking you something in prose, a model reads that message to decide. It spends a small call per finished turn (at most 6 a minute) and is off by default. Dialogs and errors never need it.", sw("st-inbox-plain", "asks.plainText", false)),
      ]),
      this.group(t, "st-inbox-model-g", "Agent and model for detection",
        agents.length ? targets.map(chooser) : [div().py(8).text_size(12.5).text_color(t.dim).child("No supported agent (claude, agy) found on the PATH.")]),
      this.group(t, "st-inbox-shows-g", "What the Inbox shows", [
        ...SOURCES.map(([k, l]) => this.row(t, l, null, sw(`st-inbox-src-${k}`, `sources.${k}`, true))),
        this.row(t, "Toasts", "Which new items show a toast while Herdr is open: only for the selected space profile.", segmented(t, "st-inbox-notify", [{ value: "asks", label: "Asks" }, { value: "all", label: "Everything" }, { value: "off", label: "Off" }], get("notify", "asks"), (v, cx) => this.updateInbox((o) => set(o, "notify", v), cx))),
        this.row(t, "Mark info as seen", "Notices that do not need you (info alerts, successful runs) are marked seen a few seconds after you open the Inbox (finished agents too while the Agents tab is open). Asks, failures and reviews stay until you handle them.", sw("st-inbox-autoseen", "autoSeen", true)),
        this.row(t, "Seen after", "How long the Inbox stays open before those notices are marked seen.", segmented(t, "st-inbox-autoseen-s", [3, 5, 10, 20].map((n) => ({ value: n, label: `${n} s` })), get("autoSeenSeconds", 5), (v, cx) => this.updateInbox((o) => set(o, "autoSeenSeconds", v), cx))),
        this.row(t, "Decisions log", "Append every answer to data/inbox/decisions/<space>.md.", sw("st-inbox-log", "asks.decisionsLog", true)),
        this.row(t, "Keep seen and dismissed", "How long the Inbox remembers what you handled.", segmented(t, "st-inbox-ret", [7, 14, 30, 90].map((d) => ({ value: d, label: `${d} days` })), get("retentionDays", 14), (v, cx) => this.updateInbox((o) => set(o, "retentionDays", v), cx))),
      ]),
    ], { error: this.inboxError, footer: `Settings file: ${this.inboxSettingsFile()}` });
  }

  // Notes ----------------------------------------------------------------

  notesSettingsFile() {
    return `${appHome()}/data/notes/settings.json`;
  }

  async loadNotesSettings() {
    this.notesError = null;
    try {
      const raw = JSON.parse((await readTextFile(this.notesSettingsFile())) || "{}") ?? {};
      const dir = typeof raw?.dir === "string" ? raw.dir.trim() : "";
      this.notesSettings = { dir };
      this.notesDirInput.set_value(dir);
      setShared("notes.settings", this.notesSettings);
    } catch (e) {
      this.notesSettings = { dir: "" };
      this.notesDirInput.set_value("");
      this.notesError = String(e?.message ?? e);
    }
  }

  saveNotesDir(cx) {
    const dir = String(this.notesDirInput.value() ?? "").trim();
    const next = { dir };
    this.notesSettings = next;
    this.notesError = null;
    setShared("notes.settings", next);
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await fs.mkdir(`${appHome()}/data/notes`, { recursive: true });
        await writeJsonGuarded(this.notesSettingsFile(), next);
        notify({ title: "Notes folder saved", body: dir || "Default (~/.config/herdr-app/data/notes/spaces)", level: "info" });
      } catch (e) {
        this.notesError = String(e?.message ?? e);
        notify({ title: "Failed to save Notes settings", body: this.notesError, level: "error" });
      } finally {
        cx.notify();
      }
    });
  }

  resetNotesDir(cx) {
    this.notesDirInput.set_value("");
    this.saveNotesDir(cx);
  }

  notesTab(t) {
    const hasCustom = Boolean(this.notesSettings?.dir);
    return this.page(t, "notes", [
      this.group(t, "st-notes-storage", "Storage", [
        this.row(
          t,
          "Notes folder",
          "Where per-space .md notes are saved. Leave empty for ~/.config/herdr-app/data/notes/spaces.",
          h_flex()
            .gap(8)
            .items_center()
            .child(
              div()
                .flex_none()
                .w(260)
                .h(28)
                .px(8)
                .rounded(7)
                .border_1()
                .border_color(t.border)
                .bg(t.background)
                .child(Input.new(this.notesDirInput).w_full().h_full().text_size(12.5).text_color(t.foreground)),
            )
            .child(button(t, "st-notes-save", "Save", (cx) => this.saveNotesDir(cx), { kind: "accent" }))
            .when(hasCustom, (el) => el.child(button(t, "st-notes-reset", "Reset", (cx) => this.resetNotesDir(cx)))),
        ),
      ]),
    ], { error: this.notesError, footer: `Settings file: ${this.notesSettingsFile()}` });
  }

  // Sessions -------------------------------------------------------------
  // data/dg-session-restore/settings.json: read by dg-session-restore. The raw object is kept so keys we do not show survive a save.

  sessionsSettingsFile() {
    return `${appHome()}/data/dg-session-restore/settings.json`;
  }

  async loadSessionsSettings() {
    try { this.sessionsRaw = JSON.parse((await readTextFile(this.sessionsSettingsFile())) || "{}") ?? {}; } catch { this.sessionsRaw = {}; }
  }

  updateSessions(mutate, cx) {
    const next = JSON.parse(JSON.stringify(this.sessionsRaw ?? {}));
    mutate(next);
    this.sessionsRaw = next;
    this.sessionsError = null;
    cx.notify();
    this.sessionsTask?.cancel();
    this.sessionsTask = cx.timer.after(400, async (cx) => {
      try {
        await fs.mkdir(`${appHome()}/data/dg-session-restore`, { recursive: true });
        const file = this.sessionsSettingsFile();
        await writeJsonGuarded(file, this.sessionsRaw);
      } catch (e) {
        this.sessionsError = String(e?.message ?? e);
        notify({ title: "Failed to save Sessions settings", body: this.sessionsError, level: "error" });
      } finally { cx.notify(); }
    });
  }

  sessionsTab(t) {
    const hib = this.sessionsRaw?.hibernate;
    const on = hib?.enabled === true;
    const idle = [10, 20, 30, 60].includes(hib?.idleMinutes) ? hib.idleMinutes : 30;
    const set = (fn, cx) => this.updateSessions((o) => { if (!o.hibernate || typeof o.hibernate !== "object") o.hibernate = {}; fn(o.hibernate); }, cx);
    const autoOn = this.sessionsRaw?.autoResume !== false;
    return this.page(t, "sessions", [
      this.group(t, "st-sess-resume", "Resume", [
        this.row(t, "Resume sessions after restart", "Types claude --resume into each terminal whose Claude session a Herdr restart stopped. Off: nothing is resumed on its own and the Resume all card stays available.", this.toggle(t, "st-sess-auto", autoOn, (_e, cx) => this.updateSessions((o) => { o.autoResume = !autoOn; }, cx))),
      ]),
      this.group(t, "st-sess-hibernate", "Hibernate", [
        this.row(t, "Hibernate idle sessions", "Stops an idle Claude session whose tab you have not looked at for a while and resumes it when you return to the tab. Sessions with a running command, monitor or subagent, or a result you have not seen, are never stopped.", this.toggle(t, "st-sess-hib", on, (_e, cx) => set((h) => { h.enabled = !on; }, cx))),
        div().w_full().opacity(on ? 1 : 0.55).child(this.row(t, "Idle for", "How long the tab stays unvisited and the session idle before it is stopped.", segmented(t, "st-sess-idle", [10, 20, 30, 60].map((n) => ({ value: n, label: `${n} min` })), idle, (v, cx) => set((h) => { h.idleMinutes = v; }, cx)))),
      ]),
    ], { error: this.sessionsError, footer: `Settings file: ${this.sessionsSettingsFile()}` });
  }

  // Ports -----------------------------------------------------------------
  // data/dg-ports/settings.json: read by dg-ports. The raw object is kept so keys we do not show survive a save.

  portsSettingsFile() {
    return `${appHome()}/data/dg-ports/settings.json`;
  }

  async loadPortsSettings() {
    try { this.portsRaw = JSON.parse((await readTextFile(this.portsSettingsFile())) || "{}") ?? {}; } catch { this.portsRaw = {}; }
  }

  updatePorts(mutate, cx) {
    const next = JSON.parse(JSON.stringify(this.portsRaw ?? {}));
    mutate(next);
    this.portsRaw = next;
    setShared("ports.settings", next);
    this.portsError = null;
    cx.notify();
    this.portsTask?.cancel();
    this.portsTask = cx.timer.after(400, async (cx) => {
      try {
        await fs.mkdir(`${appHome()}/data/dg-ports`, { recursive: true });
        await writeJsonGuarded(this.portsSettingsFile(), this.portsRaw);
      } catch (e) {
        this.portsError = String(e?.message ?? e);
        notify({ title: "Failed to save Ports settings", body: this.portsError, level: "error" });
      } finally { cx.notify(); }
    });
  }

  // Process names the Ports popup hides (a substring, any case).
  addPortsIgnored(cx) {
    const add = this.portsIgnoreInput.value().split(",").map((v) => v.trim()).filter(Boolean);
    this.portsIgnoreInput.set_value("");
    if (!add.length) return;
    this.updatePorts((o) => { o.ignore = [...new Set([...(Array.isArray(o.ignore) ? o.ignore : []), ...add])]; }, cx);
  }

  portsIgnoredNames(t, list) {
    const chip = (name) => h_flex().id(`st-ports-ignore-${name}`)
      .gap(6).pl(8).pr(4).py(3).items_center().rounded(6).border_1().text_size(12.5)
      .border_color(t.accent).bg(t.selected).text_color(t.foreground)
      .child(name)
      .child(div().id(`st-ports-ignore-rm-${name}`).px(4).rounded(4).cursor_pointer().text_color(t.dim)
        .hover((x) => x.bg(t.hover).text_color(t.foreground))
        .on_click((_e, cx) => this.updatePorts((o) => { o.ignore = list.filter((x) => x !== name); }, cx))
        .child("×"));
    return v_flex().w_full().py(11).gap(8)
      .child(div().text_size(13.5).font_medium().text_color(t.foreground).child("Hidden processes"))
      .child(div().text_size(12).line_height("17px").text_color(t.dim).child("A port is hidden when its process name contains one of these words, in any letter case. On this computer only loopback listeners are shown, and an ssh port that a machine also holds is shown once, under that machine."))
      .when(list.length > 0, (el) => el.child(h_flex().w_full().gap(6).flex_wrap().children(list.map(chip))))
      .child(div().w_full().h(28).px(8).rounded(6).border_1().border_color(t.border).bg(t.background).child(Input.new(this.portsIgnoreInput).w_full().h_full().text_size(12.5).text_color(t.foreground)));
  }

  portsGroup(t) {
    const on = this.portsRaw?.enabled !== false;
    const every = [2, 4, 10].includes(this.portsRaw?.interval) ? this.portsRaw.interval : 4;
    const ignore = Array.isArray(this.portsRaw?.ignore) ? this.portsRaw.ignore.map(String) : [];
    return this.group(t, "st-ports", "Ports", [
      this.row(t, "Show live ports", "A plug button at the right end of the status bar counts the TCP ports listening in your spaces; click it for the list, Open in browser and Stop. Off: no scanning and no button.", this.toggle(t, "st-ports-on", on, (_e, cx) => this.updatePorts((o) => { o.enabled = !on; }, cx))),
      div().w_full().opacity(on ? 1 : 0.55).child(this.row(t, "Scan every", "How often the ports are listed while the window is active.", segmented(t, "st-ports-interval", [2, 4, 10].map((n) => ({ value: n, label: `${n} s` })), every, (v, cx) => this.updatePorts((o) => { o.interval = v; }, cx)))),
      div().w_full().opacity(on ? 1 : 0.55).child(this.portsIgnoredNames(t, ignore)),
    ]);
  }

  // Ignored names: chips + add input. Matching is per path segment, so an entry with "/" can never match.
  addIgnored(cx) {
    const raw = this.ignoreInput.value();
    if (!raw.trim()) return;
    const list = [...(this.filesSettings?.quickOpenIgnore ?? QUICK_OPEN_IGNORE)];
    const bad = [];
    for (const x of raw.split(",").map((v) => v.trim().replace(/\/+$/, "")).filter(Boolean)) {
      if (x.includes("/")) bad.push(x);
      else if (!list.includes(x)) list.push(x);
    }
    this.ignoreWarn = bad.length ? `Not added: ${bad.join(", ")}. A name matches one folder or file name, not a path (use "dist", not "src/dist").` : null;
    this.ignoreInput.set_value("");
    this.updateFilesSettings({ quickOpenIgnore: list }, cx);
  }

  removeIgnored(name, cx) {
    this.ignoreWarn = null;
    this.updateFilesSettings({ quickOpenIgnore: (this.filesSettings?.quickOpenIgnore ?? []).filter((x) => x !== name) }, cx);
  }

  resetIgnored(cx) {
    this.ignoreWarn = null;
    this.updateFilesSettings({ quickOpenIgnore: [...QUICK_OPEN_IGNORE] }, cx);
  }

  ignoredNames(t, list) {
    const chip = (name) => {
      const custom = !QUICK_OPEN_IGNORE.includes(name);
      return h_flex()
        .id(`st-ignore-${name}`)
        .gap(6).pl(8).pr(4).py(3).items_center().rounded(6).border_1().text_size(12.5)
        .border_color(custom ? t.accent : t.border)
        .bg(custom ? t.selected : t.raised)
        .text_color(custom ? t.foreground : t.muted)
        .child(name)
        .child(
          div().id(`st-ignore-rm-${name}`).px(4).rounded(4).cursor_pointer().text_color(t.dim)
            .hover((x) => x.bg(t.hover).text_color(t.foreground))
            .on_click((_e, cx) => this.removeIgnored(name, cx))
            .child("×"),
        );
    };
    const isDefault = JSON.stringify(list) === JSON.stringify(QUICK_OPEN_IGNORE);
    return v_flex()
      .w_full().py(11).gap(8)
      .child(div().text_size(13.5).font_medium().text_color(t.foreground).child("Ignored names"))
      .child(div().text_size(12).line_height("17px").text_color(t.dim).child("Hidden from Quick Open, Search in Project and the Files panel, on top of .gitignore. A name matches any folder or file with it; *.ext matches file names. Highlighted chips are yours."))
      .child(h_flex().w_full().gap(6).flex_wrap().children(list.map(chip)))
      .child(
        h_flex().w_full().gap(8).items_center()
          .child(div().flex_1().min_w(0).h(28).px(8).rounded(6).border_1().border_color(t.border).bg(t.background).child(Input.new(this.ignoreInput).w_full().h_full().text_size(12.5).text_color(t.foreground)))
          .when(!isDefault, (el) => el.child(button(t, "st-ignore-reset", "Reset to defaults", (cx) => this.resetIgnored(cx)))),
      )
      .when(Boolean(this.ignoreWarn), (el) => el.child(div().text_size(12.5).line_height("18px").text_color(t.ansi3).child(this.ignoreWarn)));
  }

  async loadFilesSettings() {
    const next = { accordion: true, followActive: true, materialIcons: true, closePreview: true, diffTint: 10, tabMaxWidth: 170, diffLayout: "auto" };
    try {
      const parsed = JSON.parse((await readTextFile(this.filesSettingsFile())) || "{}");
      if (typeof parsed?.accordion === "boolean") next.accordion = parsed.accordion;
      if (typeof parsed?.followActive === "boolean") next.followActive = parsed.followActive;
      if (typeof parsed?.materialIcons === "boolean") next.materialIcons = parsed.materialIcons;
      if (typeof parsed?.closePreview === "boolean") next.closePreview = parsed.closePreview;
      const tint = Number(parsed?.diffTint);
      if (Number.isFinite(tint) && tint >= 0 && tint <= 30) next.diffTint = tint;
      if (["auto", "unified", "split"].includes(parsed?.diffLayout)) next.diffLayout = parsed.diffLayout;
      const tw = Number(parsed?.tabMaxWidth);
      if (Number.isFinite(tw) && tw >= 80 && tw <= 400) next.tabMaxWidth = tw;
      if (Array.isArray(parsed?.quickOpenIgnore)) next.quickOpenIgnore = parsed.quickOpenIgnore.map(String);
      if (typeof parsed?.ignoreEverywhere === "boolean") next.ignoreEverywhere = parsed.ignoreEverywhere;
      if (typeof parsed?.showIgnored === "boolean") next.showIgnored = parsed.showIgnored;
    } catch {}
    next.quickOpenIgnore ??= [...QUICK_OPEN_IGNORE];
    this.filesSettings = next;
    setShared("files-tabs.settings", next);
  }

  updateFilesSettings(patch, cx) {
    const next = { ...(this.filesSettings ?? { accordion: true, followActive: true, materialIcons: true, closePreview: true, diffTint: 10, tabMaxWidth: 170, diffLayout: "auto" }), ...patch };
    this.filesSettings = next;
    this.filesError = null;
    setShared("files-tabs.settings", next);
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await fs.mkdir(`${appHome()}/data/files-tabs`, { recursive: true });
        const file = this.filesSettingsFile();
        // Keys the user did not touch now come from the file: the Files header eye writes showIgnored there too, and unknown keys stay.
        await writeJsonGuarded(file, next, (disk) => { const o = { ...next }; for (const k of Object.keys(disk)) if (!(k in patch)) o[k] = disk[k]; return o; });
      } catch (e) {
        this.filesError = String(e?.message ?? e);
        notify({ title: "Failed to save Files settings", body: this.filesError, level: "error" });
      } finally {
        cx.notify();
      }
    });
  }

  async resolveRealPath(p) {
    try {
      const res = await exec("readlink", ["-f", p]);
      if (res?.code === 0 && res.stdout?.trim()) return res.stdout.trim();
    } catch {}
    return p;
  }

  async loadChatState() {
    let next = { enabled: true, cliIntercept: true };
    try {
      const raw = await readTextFile(this.chatStateFile());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          if (typeof parsed.enabled === "boolean") next.enabled = parsed.enabled;
          if (typeof parsed.cliIntercept === "boolean") next.cliIntercept = parsed.cliIntercept;
        }
      }
    } catch {}
    this.chatState = next;
  }

  updateChatState(patch, cx) {
    if (this.chatBusy) return;
    this.chatBusy = true;
    this.chatError = null;
    this.chatStatus = null;
    cx.notify();

    const next = { ...this.chatState, ...patch };
    const desiredCtrlT = next.enabled ? "mod.open:new-chat" : "mod.open:dg-new-tab";

    cx.spawn(async (cx) => {
      try {
        const realKeys = await this.resolveRealPath(this.keysFile());
        let keysObj = { global: {} };
        const keysRaw = await readTextFile(realKeys);
        // A keys.json that does not parse is the user's hand-edited file: never overwrite it with a bare {global:{...}}.
        try {
          if (keysRaw && keysRaw.trim()) keysObj = JSON.parse(keysRaw);
        } catch (e) { throw new Error(`keys.json is not valid JSON (${String(e?.message ?? e).slice(0, 80)}); fix it first, nothing was changed`); }
        if (!keysObj || typeof keysObj !== "object" || Array.isArray(keysObj)) throw new Error("keys.json is not a JSON object; fix it first, nothing was changed");

        const dir = `${appHome()}/data/herdr-chat`;
        await fs.mkdir(dir, { recursive: true });
        const stateFile = this.chatStateFile();
        await writeTextFile(stateFile, JSON.stringify(next, null, 2) + "\n", await readTextFile(stateFile));
        if (!keysObj.global || typeof keysObj.global !== "object") keysObj.global = {};

        if (keysObj.global["ctrl-t"] !== desiredCtrlT) {
          keysObj.global["ctrl-t"] = desiredCtrlT;
          await writeTextFile(realKeys, JSON.stringify(keysObj, null, 2) + "\n", keysRaw);
        }

        this.chatState = next;
        this.chatStatus = next.enabled
          ? `Applied live — Ctrl+T: ${desiredCtrlT}, terminal commands: ${next.cliIntercept ? "native chat" : "terminal TUI"}.`
          : "Herdr Chat disabled — Ctrl+T opens the New tab dialog (dg-new-tab) and agy/claude/codex launch their TUIs.";
      } catch (e) {
        this.chatError = String(e?.message ?? e);
        notify({ title: "Failed to update Herdr Chat setting", body: this.chatError, level: "error" });
      } finally {
        this.chatBusy = false;
        cx.notify();
      }
    });
  }

  close() {
    if (props()?.overlay) closeOverlay(props().overlay);
  }

  // Pieces ---------------------------------------------------------------

  // One page in the Tasks look: header (the nav icon, a subtitle), an error banner, the groups, the settings-file line.
  page(t, id, groups, { error = null, footer = "", subtitle = null } = {}) {
    const s = SECTIONS.find((x) => x.id === id);
    return v_flex()
      .w_full()
      .child(header(t, { icon: s.icon, title: s.title, subtitle: subtitle ?? s.about, border: false }))
      .child(
        v_flex().w_full().px(14).pb(14)
          .when(Boolean(error), (el) => el.child(div().pt(8).child(div().px(12).py(8).rounded(7).bg(tint(t.ansi1, "1a")).text_size(12.5).text_color(t.ansi1).child(error))))
          .children(groups)
          .when(Boolean(footer), (el) => el.child(div().pt(14).px(2).text_size(12).text_color(t.dim).child(footer))),
      );
  }

  // A caption and one card holding the rows, a 1 px divider between rows.
  group(t, id, label, rows) {
    return v_flex()
      .w_full()
      .child(caption(t, label, 0, { px: 2 }))
      .child(cardRow(t, `${id}-card`, { col: true, hover: false }).mx(0).px(14).py(2).gap(0).children(divided(t, rows)));
  }

  row(t, title, about, control) {
    return h_flex()
      .w_full()
      .gap(16)
      .py(11)
      .items_center()
      .child(
        v_flex()
          .flex_1()
          .min_w(0)
          .gap(2)
          .child(div().text_size(13.5).font_medium().text_color(t.foreground).child(title))
          .when(Boolean(about), (el) => el.child(div().text_size(12).line_height("17px").text_color(t.dim).child(about))),
      )
      .child(div().flex_none().child(control));
  }

  stepper(t, id, value, onMinus, onPlus) {
    const b = (k, label, f) =>
      div()
        .id(`${id}-${k}`)
        .w(28)
        .h(28)
        .flex()
        .items_center()
        .justify_center()
        .cursor_pointer()
        .text_size(15)
        .text_color(t.muted)
        .hover((s) => s.bg(t.hover).text_color(t.foreground))
        .on_click(f)
        .child(label);
    return h_flex()
      .items_center()
      .rounded(7)
      .border_1()
      .border_color(t.border)
      .bg(t.raised)
      .overflow_hidden()
      .child(b("minus", "\u2212", onMinus))
      .child(div().w(54).text_size(13).text_color(t.foreground).flex().justify_center().child(value))
      .child(b("plus", "+", onPlus));
  }

  toggle(t, id, on, onClick) {
    return div()
      .id(id)
      .w(36)
      .h(20)
      .rounded(10)
      .p(2)
      .cursor_pointer()
      .bg(on ? t.accent : t.hover)
      .flex()
      .when(on, (el) => el.justify_end())
      .on_click(onClick)
      .child(div().w(16).h(16).rounded(8).bg(on ? t.accent_foreground : t.muted));
  }

  // Herdr Chat -----------------------------------------------------------

  herdrChat(t) {
    const st = this.chatState;
    const ctrlTEffective = st.enabled;
    const cliEffective = st.enabled && st.cliIntercept;

    return this.page(t, "chat", [
      this.group(t, "st-chat", "Herdr Chat", [
        this.row(
          t,
          "Enable Herdr Chat",
          "Use the native Herdr Chat interface for AI agents (Antigravity, Claude Code, Codex). Turn off to fall back to regular terminals and agent TUIs.",
          this.toggle(t, "st-chat-enabled", st.enabled, (_e, cx) =>
            this.updateChatState({ enabled: !st.enabled }, cx),
          ),
        ),
        this.row(
          t,
          "Open chat from terminal commands",
          "When on, typing bare agy, claude, or codex in a Herdr terminal opens a native chat tab. When off, runs their terminal TUI directly (or pass --tui anytime).",
          this.toggle(t, "st-chat-cli", cliEffective, (_e, cx) =>
            this.updateChatState(
              st.enabled ? { cliIntercept: !st.cliIntercept } : { enabled: true, cliIntercept: true },
              cx,
            ),
          ),
        ).when(!st.enabled, (el) => el.opacity(0.55)),
        this.row(
          t,
          "Chat launcher",
          "Open the Antigravity / Claude / Codex / Terminal launcher right now.",
          button(t, "st-chat-open-launcher", "Open Chat Launcher", () => {
            this.close();
            run("mod.open", { name: "new-chat" });
          }),
        ),
      ]),
      ...(this.chatStatus ? [div().pt(12).px(2).text_size(12.5).text_color(t.ansi2).child(this.chatStatus)] : []),
    ], {
      error: this.chatError,
      footer: `Active Ctrl+T: ${ctrlTEffective ? "mod.open:new-chat" : "mod.open:dg-new-tab"} · State file: ${this.chatStateFile()}`,
    });
  }

  // Files ----------------------------------------------------------------

  filesTab(t) {
    const st = this.filesSettings ?? { accordion: true, followActive: true, materialIcons: true, closePreview: true, diffTint: 10, tabMaxWidth: 170, diffLayout: "auto" };
    const tint = st.diffTint ?? 10;
    const tabW = st.tabMaxWidth ?? 170;
    return this.page(t, "files", [
      this.group(t, "st-files-tree", "Tree", [
        this.row(
          t,
          "Close other folders when opening one",
          "Accordion: opening a folder in the Files tab closes the open folders that are not on its path.",
          this.toggle(t, "st-files-accordion", st.accordion, (_e, cx) =>
            this.updateFilesSettings({ accordion: !st.accordion }, cx),
          ),
        ),
        this.row(
          t,
          "Follow the active file tab",
          "Switching to a file tab expands its folders in the Files tab, highlights the file and scrolls to it.",
          this.toggle(t, "st-files-follow", st.followActive, (_e, cx) =>
            this.updateFilesSettings({ followActive: !st.followActive }, cx),
          ),
        ),
        this.row(
          t,
          "Material file icons",
          "Coloured file and folder icons from Material Icon Theme in the Files tab. Off uses the plain monochrome icons.",
          this.toggle(t, "st-files-icons", st.materialIcons, (_e, cx) =>
            this.updateFilesSettings({ materialIcons: !st.materialIcons }, cx),
          ),
        ),
      ]),
      this.group(t, "st-files-tabs", "Tabs", [
        this.row(
          t,
          "Close preview tabs when switching",
          "A file opened with a single click (preview) closes as soon as you switch to another tab. Turn off to keep previews open until you close them.",
          this.toggle(t, "st-files-close-preview", st.closePreview, (_e, cx) =>
            this.updateFilesSettings({ closePreview: !st.closePreview }, cx),
          ),
        ),
        this.row(
          t,
          "Tab title max width",
          "Longest a tab title can be in the top bar, in pixels. Longer titles are cut with an ellipsis.",
          this.stepper(
            t,
            "st-files-tab-width",
            `${tabW}px`,
            (_e, cx) => this.updateFilesSettings({ tabMaxWidth: Math.max(80, tabW - 10) }, cx),
            (_e, cx) => this.updateFilesSettings({ tabMaxWidth: Math.min(400, tabW + 10) }, cx),
          ),
        ),
      ]),
      this.group(t, "st-files-diff", "Diff", [
        this.row(
          t,
          "Diff highlight opacity",
          "Background tint of added and removed lines in the Diff view. 0% turns it off; lower is more transparent.",
          this.stepper(
            t,
            "st-files-diff-tint",
            `${tint}%`,
            (_e, cx) => this.updateFilesSettings({ diffTint: Math.max(0, tint - 1) }, cx),
            (_e, cx) => this.updateFilesSettings({ diffTint: Math.min(30, tint + 1) }, cx),
          ),
        ),
        this.row(
          t,
          "Diff layout",
          "Default layout of the Diff view. Auto picks Split when the pane is wide enough. Clicking Unified or Split in a diff overrides it until you change this or restart Herdr.",
          segmented(t, "st-files-diff-layout", [{ value: "auto", label: "Auto" }, { value: "unified", label: "Unified" }, { value: "split", label: "Split" }], st.diffLayout ?? "auto", (v, cx) => this.updateFilesSettings({ diffLayout: v }, cx)),
        ),
      ]),
      this.group(t, "st-files-ignore", "Ignored names", [
        this.row(
          t,
          "Use the ignore list in Search and Files",
          "Also hide these names in Search in Project (Ctrl+Shift+F) and the Files panel. Quick Open always uses them.",
          this.toggle(t, "st-files-ignore-everywhere", st.ignoreEverywhere !== false, (_e, cx) =>
            this.updateFilesSettings({ ignoreEverywhere: st.ignoreEverywhere === false }, cx),
          ),
        ),
        this.ignoredNames(t, st.quickOpenIgnore ?? QUICK_OPEN_IGNORE),
      ]),
    ], { error: this.filesError, footer: `Settings file: ${this.filesSettingsFile()}` });
  }

  // Tasks ----------------------------------------------------------------

  tasksTab(t) {
    const st = this.tasksSettings ?? { timeoutMinutes: 60, catchUpMinutes: 120, notify: "failures" };
    const label = (m) => (m % 60 === 0 ? `${m / 60} h` : `${m} min`);
    const options = [...new Set([15, 30, 60, 120, 240, st.timeoutMinutes])].sort((a, b) => a - b);
    const CATCH = [[-1, "Off"], [30, "30 min"], [120, "2 h"], [360, "6 h"], [720, "12 h"], [1440, "24 h"]];
    const NOTIFY = [["failures", "Failures"], ["late", "Failures and late runs"], ["all", "Every run"], ["off", "Off"]];
    const timeoutPick = segmented(t, "st-tasks-timeout", options.map((m) => ({ value: m, label: label(m) })), st.timeoutMinutes, (v, cx) => this.updateTasksSettings({ timeoutMinutes: v }, cx));
    const catchPick = segmented(t, "st-tasks-catch", CATCH.map(([m, l]) => ({ value: m, label: l })), st.catchUpMinutes, (v, cx) => this.updateTasksSettings({ catchUpMinutes: v }, cx));
    const notifyPick = segmented(t, "st-tasks-notify", NOTIFY.map(([v, l]) => ({ value: v, label: l })), st.notify, (v, cx) => this.updateTasksSettings({ notify: v }, cx));
    return this.page(t, "tasks", [
      this.group(t, "st-tasks-runs", "Runs", [
        this.row(
          t,
          "Time limit per run",
          "A run that is still going after this long is stopped and recorded as failed. Applies to prompt tasks, commands and sets, unless the task has its own limit.",
          timeoutPick,
        ),
        this.row(
          t,
          "Catch-up window",
          "If the computer was asleep or off at the scheduled time, a task still runs when it comes back, as long as it is back within this window; later than that it is recorded as missed. Off means only on time. A task can set its own window.",
          catchPick,
        ),
        this.row(t, "Notifications", "Which runs show a toast while Herdr is open. Every run is always kept in the Inbox.", notifyPick),
      ]),
    ], {
      error: this.tasksError,
      subtitle: this.tasksOn ? `${SECTIONS.find((s) => s.id === "tasks").about} · ${machineLabel(this.tasksOn)}` : null,
      footer: `Settings file: ${this.tasksOn ? `~/${this.tasksSettingsRel()} on ${this.tasksOn}` : this.tasksSettingsFile()}`,
    });
  }

  // Spaces settings are read live by space-folders from this shared value; the file seeds it after a restart.
  updateSpacesSettings(patch, cx) {
    const next = { ...(shared("space-folders.settings") ?? {}), ...patch };
    setShared("space-folders.settings", next);
    cx.notify();
    cx.spawn(async () => {
      try {
        await fs.mkdir(`${appHome()}/data/space-folders`, { recursive: true });
        const file = `${appHome()}/data/space-folders/settings.json`;
        await writeJsonGuarded(file, next);
      } catch (e) {
        notify({ title: "Failed to save Spaces settings", body: String(e?.message ?? e), level: "error" });
      }
    });
  }

  sidebarStylePicker(t) {
    const cur = shared("space-folders.settings")?.style ?? "tree";
    return segmented(t, "st-sidebar", [{ value: "tree", label: "Tree" }, { value: "compact", label: "Compact" }], cur, (v, cx) => this.updateSpacesSettings({ style: v }, cx));
  }

  // How the Spaces header switches machines (dg-spaces machines.js machineSwitch).
  machineSwitchPicker(t) {
    const cur = shared("space-folders.settings")?.machineSwitch ?? "auto";
    return segmented(t, "st-machine-switch", [{ value: "auto", label: "Auto" }, { value: "chips", label: "Chips" }, { value: "dropdown", label: "Dropdown" }], cur, (v, cx) => this.updateSpacesSettings({ machineSwitch: v }, cx));
  }

  // How folders fold (dg-spaces foldedView): manual keeps each folder's stored state; accordion shows only the active space's folder open.
  folderFoldPicker(t) {
    const cur = shared("space-folders.settings")?.folderFold ?? "manual";
    return segmented(t, "st-folder-fold", [{ value: "manual", label: "Manual" }, { value: "accordion", label: "Accordion" }], cur, (v, cx) => this.updateSpacesSettings({ folderFold: v }, cx));
  }

  spacesTab(t) {
    return this.page(t, "spaces", [
      this.group(t, "st-sidebar", "Sidebar", [
        this.row(t, "Spaces list style", "Tree: a header per worktree, a split tab one pane per line. Compact: one line per tab, a split tab's panes as icons, a worktree's branch on the right.", this.sidebarStylePicker(t)),
        this.row(t, "Machine switcher", "With a machine besides this computer. Auto: one chip per machine with 2 machines, a dropdown with 3 or more. Chips: always chips, one click each; many scroll sideways. Dropdown: a button and a list.", this.machineSwitchPicker(t)),
        this.row(t, "Folders", "Manual: each folder keeps its own open or folded state. Accordion: only the folder with the shown space is open; clicking another folder selects its first space. Your folded states are kept.", this.folderFoldPicker(t)),
      ]),
    ]);
  }

  styleFile() {
    return `${appHome()}/data/style/settings.json`;
  }

  herdrSettingsFile() {
    return `${appHome()}/settings.json`;
  }

  // Reads the style file (published as style.settings) and the accent override of Herdr's own settings file.
  async loadStyleSettings() {
    let next = {};
    try {
      next = cleanStyle(JSON.parse((await readTextFile(this.styleFile())) || "{}"));
    } catch {}
    this.styleSettings = next;
    setShared("style.settings", next);
    const parsed = parseSettingsText(await readTextFile(this.herdrSettingsFile()).catch(() => ""));
    const accent = parsed.ok ? parsed.value?.colors?.accent : null;
    this.accent = isHex(accent) ? accent : null;
    this.accentCustom = this.accent !== null;
  }

  updateStyleSettings(patch, cx) {
    const next = { ...(this.styleSettings ?? cleanStyle(shared("style.settings"))), ...patch };
    this.styleSettings = next;
    this.styleError = null;
    setShared("style.settings", next);
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await fs.mkdir(`${appHome()}/data/style`, { recursive: true });
        const file = this.styleFile();
        // Keys this form does not own (a newer version, another tool) stay in the file.
        await writeJsonGuarded(file, next, (disk) => { const keep = {}; for (const k of Object.keys(disk)) if (!STYLE_KEYS.includes(k)) keep[k] = disk[k]; return { ...keep, ...next }; });
      } catch (e) {
        this.styleError = String(e?.message ?? e);
        notify({ title: "Failed to save the style", body: this.styleError, level: "error" });
      } finally {
        cx.notify();
      }
    });
  }

  // Sets (hex) or removes (null) colors.accent in Herdr's settings file; the file's other keys stay.
  setAccent(hex, cx) {
    cx.spawn(async (cx) => {
      try {
        const file = this.herdrSettingsFile();
        const text = (await readTextFile(file).catch(() => "")) ?? "";
        const parsed = parseSettingsText(text);
        if (!parsed.ok) {
          this.styleError = "Herdr's settings.json is not valid JSON; fix it first";
        } else {
          await writeTextFile(file, JSON.stringify(withAccent(parsed.value, hex), null, 2) + "\n", text);
          this.accent = hex;
          this.styleError = null;
        }
      } catch (e) {
        this.styleError = String(e?.message ?? e);
      } finally {
        cx.notify();
      }
    });
  }

  submitAccent(cx) {
    const v = this.accentInput.value().trim();
    if (isHex(v)) this.setAccent(v, cx);
    else {
      this.styleError = "Use #rrggbb, for example #ff8800";
      cx.notify();
    }
  }

  layoutFile() {
    return `${appHome()}/layouts/${LAYOUT_NAME}.json`;
  }

  // The placements the layout file holds (null when it is not a dg-workbench-layout tree); read when the page opens and after each write.
  async loadLayout() {
    this.layoutLoaded = true;
    try {
      this.layoutCur = optionsOf(JSON.parse((await readTextFile(this.layoutFile())) || "null"));
    } catch {
      this.layoutCur = null;
    }
  }

  // Rewrites the layout file from the patched placements; Herdr reloads it live (and keeps what it rejects in layout.error).
  applyLayout(patch, cx) {
    const cur = this.layoutCur;
    if (!cur) return;
    const next = normalize({ ...cur, ...patch, place: { ...cur.place, ...(patch.place ?? {}) } });
    this.layoutCur = next;
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        const errFile = `${appHome()}/layout.error`;
        const before = (await readTextFile(errFile).catch(() => "")) ?? "";
        const file = this.layoutFile();
        const existing = await readTextFile(file);
        const text = layoutText(next);
        if (existing !== text) await writeTextFile(file, text, existing);
        if (shared("layout") !== LAYOUT_NAME) run("layout.switch", { name: LAYOUT_NAME });
        await cx.sleep(700);
        const after = ((await readTextFile(errFile).catch(() => "")) ?? "").trim();
        if (after && after !== before.trim()) notify({ title: "Herdr rejected the layout", body: after.split("\n")[0], level: "error" });
        await this.loadLayout();
      } catch (e) {
        notify({ title: "Failed to save the layout", body: String(e?.message ?? e), level: "error" });
      } finally {
        cx.notify();
      }
    });
  }

  layoutGroup(t) {
    const own = shared("layout") === LAYOUT_NAME;
    const cur = this.layoutCur;
    if (own && !this.layoutLoaded) return [];
    if (!own || !cur) {
      return [
        this.group(t, "st-layout", "Layout", [
          this.row(t, "Only in the dg-workbench-layout layout", "Your current layout is left as it is.", button(t, "st-layout-use", "Use dg-workbench-layout", () => {
            try { run("layout.switch", { name: LAYOUT_NAME }); } catch { notify({ title: "Switch failed: use Herdr's layout picker", level: "error" }); }
          })),
        ]),
      ];
    }
    const patch = (key) => (v, cx) => this.applyLayout({ [key]: v }, cx);
    const placeRow = (id, label, opts) =>
      this.row(t, label, "", segmented(t, `st-layout-place-${id}`, opts.map(([value, l]) => ({ value, label: l })), cur.place[id], (v, cx) => this.applyLayout({ place: { [id]: v } }, cx)));
    const LR = [["left", "Left"], ["right", "Right"], ["off", "Off"]];
    return [
      this.group(t, "st-layout", "Layout", [
        this.row(t, "Where the panel icons sit", "No icons: open panels with Ctrl+Space 1-9", segmented(t, "st-layout-icons", [{ value: "rail", label: "Left column" }, { value: "railR", label: "Right column" }, { value: "top", label: "Tab bar" }, { value: "off", label: "No icons" }], cur.nav, patch("nav"))),
        this.row(t, "Home list", "Spaces and Agents, or the Chat list.", segmented(t, "st-layout-list", [{ value: "spaces", label: "Spaces" }, { value: "chat", label: "Chat" }], cur.list, patch("list"))),
        this.row(t, "List header", "The brand block above the home list.", segmented(t, "st-layout-header", [{ value: true, label: "Shown" }, { value: false, label: "Hidden" }], cur.header, patch("header"))),
        this.row(t, "Where the server picker sits", "Local or a server.", segmented(t, "st-layout-server", [{ value: "top", label: "Top of the side bar" }, { value: "foot", label: "Foot of the side bar" }, { value: "rail", label: "Bottom of the icon column" }], cur.server, patch("server"))),
        this.row(t, "Where the profile picker sits", "Personal or Work.", segmented(t, "st-layout-profile", [{ value: "top", label: "Top of the side bar" }, { value: "foot", label: "Foot of the side bar" }, { value: "rail", label: "Bottom of the icon column" }], cur.profile, patch("profile"))),
        this.row(t, "Where Settings and Add machine sit", "The gear and the + button.", segmented(t, "st-layout-buttons", [{ value: "foot", label: "Foot of the side bar" }, { value: "rail", label: "Bottom of the icon column" }], cur.buttons, patch("buttons"))),
        this.row(t, "Left side bar at start", "", segmented(t, "st-layout-leftstart", [{ value: "show", label: "Shown" }, { value: "hide", label: "Hidden" }], cur.leftStart, patch("leftStart"))),
        this.row(t, "List side (Spaces/Chat)", "", segmented(t, "st-layout-home", [{ value: "left", label: "Left" }, { value: "right", label: "Right" }], cur.place.home, (v, cx) => this.applyLayout({ place: { home: v } }, cx))),
        placeRow("git", "Files and Git", LR),
        placeRow("tasks", "Tasks", LR),
        placeRow("inbox", "Inbox", LR),
        placeRow("notes", "Notes", LR),
        placeRow("skills", "Skills", [["left", "Left"], ["right", "Right"], ["main", "Centre"], ["off", "Off"]]),
        placeRow("usage", "Usage", [["main", "Centre"], ["off", "Off"]]),
        placeRow("dashboard", "Dashboard", [["main", "Centre"], ["off", "Off"]]),
      ]),
    ];
  }

  styleTab(t) {
    const cur = styleOf(shared("style.settings"));
    const pick = (key) => (v, cx) => this.updateStyleSettings({ [key]: v }, cx);
    const custom = this.accentCustom;
    return this.page(t, "style", [
      ...this.layoutGroup(t),
      this.group(t, "st-style-panels", "Panels", [
        this.row(t, "Look", "Workbench: tile headers, cards with a line, roomy rows. Herdr: title-only headers, flat panels on the chrome colour, compact rows, like Herdr's own. Sets the five rows below; neither is lit once you change one of them.", segmented(t, "st-style-theme", [{ value: "workbench", label: "Workbench" }, { value: "herdr", label: "Herdr" }], themeOf(cur), (v, cx) => this.updateStyleSettings(THEMES[v], cx))),
        this.row(t, "Corners", "How round the buttons, fields and cards of every panel are.", segmented(t, "st-style-corners", [{ value: "square", label: "Square" }, { value: "soft", label: "Soft" }, { value: "round", label: "Round" }], cur.corners, pick("corners"))),
        this.row(t, "Density", "The height of panel headers, fields and buttons.", segmented(t, "st-style-density", [{ value: "compact", label: "Compact" }, { value: "default", label: "Default" }, { value: "comfortable", label: "Comfortable" }], cur.density, pick("density"))),
        this.row(t, "Header", "Tile and subtitle, or the title alone.", segmented(t, "st-style-header", [{ value: "tile", label: "Tile and subtitle" }, { value: "plain", label: "Title only" }], cur.header, pick("header"))),
        this.row(t, "Frame", "Card draws a line and rounded corners around every panel; Flat fills it edge to edge.", segmented(t, "st-style-frame", [{ value: "card", label: "Card" }, { value: "flat", label: "Flat" }], cur.frame, pick("frame"))),
        this.row(t, "Surface", "The theme colour every panel is filled with; it changes with the theme.", segmented(t, "st-style-surface", [{ value: "background", label: "Background", dot: t.background }, { value: "chrome", label: "Chrome", dot: t.chrome }, { value: "surface", label: "Surface", dot: t.surface }, { value: "raised", label: "Raised", dot: t.raised }], cur.surface, pick("surface"))),
      ]),
      this.group(t, "st-style-accent-group", "Accent", [
        this.row(
          t,
          "Accent colour",
          "Theme keeps the colour of the theme. Custom takes #rrggbb and recolours the whole app, terminals included.",
          h_flex().gap(10).items_center()
            .when(custom, (el) =>
              el
                .child(div().flex_none().w(16).h(16).rounded(4).bg(t.accent))
                .child(div().flex_none().w(120).h(28).px(8).rounded(7).border_1().border_color(t.border).bg(t.background).child(Input.new(this.accentInput).w_full().h_full().text_size(12.5).text_color(t.foreground))),
            )
            .child(
              segmented(t, "st-style-accent", [{ value: "theme", label: "Theme" }, { value: "custom", label: "Custom" }], custom ? "custom" : "theme", (v, cx) => {
                if (v === "theme") {
                  this.accentCustom = false;
                  this.accentInput.set_value("");
                  this.styleError = null;
                  this.setAccent(null, cx);
                } else {
                  this.accentCustom = true;
                }
                cx.notify();
              }),
            ),
        ),
      ]),
    ], { error: this.styleError, footer: "Saved in data/style/settings.json. The accent is Herdr's own colour override (colors.accent in settings.json)." });
  }

  // ----------------------------------------------------------------------

  render(cx) {
    const t = theme();
    const u = updates();
    const machine = onOf(shared("space-folders.machine"));
    if (machine !== this.profilesCtrl.machine) {
      this.profilesCtrl.switchMachine(machine, cx);
      if (this.inboxInputs) cx.spawn(async (cx) => { this.ensureInboxInputs(); cx.notify(); });
    }
    if (this.section === "tasks" && this.tasksOn !== undefined && machine !== this.tasksOn) {
      this.tasksOn = machine;
      cx.spawn(async (cx) => { await this.loadTasksSettings(); cx.notify(); });
    }
    const waiting = Boolean(u.app.ready || (u.core.ready && !u.core.managed));
    const navRow = (row, icon, label, onClick, extra, on = false) => row
      .h(32)
      .gap(10)
      .px(10)
      .items_center()
      .rounded(7)
      .cursor_pointer()
      .bg(on ? t.selected : "#00000000")
      .hover((st) => st.bg(t.hover))
      .on_click(onClick)
      .child(svg(icon).size(15).text_color(on ? t.accent : t.dim))
      .child(div().flex_1().text_size(13).text_color(on ? t.foreground : t.muted).child(label))
      .when(Boolean(extra), (el) => el.child(extra));
    const nav = v_flex()
      .flex_none()
      .w(212)
      .p(10)
      .gap(2)
      .border_r(1)
      .border_color(t.border)
      .bg(t.chrome ?? t.background)
      .child(
        h_flex().px(4).pt(4).pb(4).gap(10).items_center()
          .child(tile(t, WC + "settings.svg", t.accent, 26, 14))
          .child(
            v_flex()
              .child(div().text_size(14).font_semibold().text_color(t.foreground).child("Settings"))
              .child(div().text_size(11).text_color(t.dim).child("Your mods")),
          ),
      )
      .children(
        NAV_GROUPS.flatMap((g, i) => [
          caption(t, g.label, 0, { px: 10, id: `st-g-${i}` }),
          ...g.ids.map((id) => SECTIONS.find((s) => s.id === id)).map((s) => navRow(h_flex().id(`st-s-${s.id}`), s.icon, s.title, (_e, cx) => this.openSection(s.id, cx), null, s.id === this.section)),
        ]),
      );

    return h_flex()
      .id("settings")
      .track_focus(this.handle)
      .w_full()
      .h(640)
      .min_h(0)
      .items_start()
      .on_key_down((e) => {
        if (e.key === "escape") this.close();
      })
      .child(
        nav
          .h_full()
          .child(div().flex_1())
          .child(div().mx(10).my(6).h(1).bg(t.border))
          .child(
            navRow(h_flex().id("st-native-settings"), WC + "settings.svg", "Native settings", () => {
              this.close();
              run("app.settings");
            }, h_flex().gap(8).items_center()
              .when(waiting, (el) => el.child(div().id("st-native-dot").w(7).h(7).rounded(4).bg(t.accent)))
              .child(div().text_size(12).text_color(t.dim).child("\u2197")))
              .tooltip("Herdr's own settings: Look, Keyboard, Machines, Alerts, Updates, Privacy"),
          )
          .child(
            navRow(h_flex().id("st-feedback"), WC + "square-pen.svg", "Send feedback", () => {
              this.close();
              run("app.feedback");
            }),
          ),
      )
      .when(this.section === "git", (el) =>
        el.child(div().flex_1().min_w(0).h_full().child(this.profilesCtrl.render(cx))),
      )
      .when(this.section !== "git", (el) =>
        el.child(
          div()
            .relative()
            .flex_1()
            .min_w(0)
            .h_full()
            .child(
              div()
                .id("st-body")
                .size_full()
                .overflow_y_scroll()
                .child(
                  div()
                    .px(28)
                    .py(22)
                    .child(
                      this.section === "chat"
                        ? this.herdrChat(t)
                        : this.section === "files"
                          ? this.filesTab(t)
                          : this.section === "usage"
                            ? this.usageTab(t)
                            : this.section === "tasks"
                              ? this.tasksTab(t)
                              : this.section === "inbox"
                                ? this.inboxTab(t)
                                : this.section === "notes"
                                  ? this.notesTab(t)
                                  : this.section === "spaces"
                                  ? this.spacesTab(t)
                                  : this.section === "style"
                                    ? this.styleTab(t)
                                    : this.sessionsTab(t),
                    ),
                ),
            )
            .child(Scrollbar.vertical("st-body").mode("always").absolute().inset_0()),
        ),
      );
  }
}
