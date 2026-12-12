// Tasks: every task is a workflow (a trigger and steps: shell commands, agent prompts, saved tasks, approvals), drawn as a
// canvas; run it now or schedule it, per folder.
//
// - Scripts are detected in the folder (package.json, Makefile, justfile, pyproject.toml); read-only.
// - Workflows are scheduled and run by one daemon, tools/tasks (CLI `herdr-tasks`): catch-up after sleep, overlap guard,
//   history, pause. Prompt steps run headless (claude, agy) with a permission level, optionally in a new git worktree.
// Definitions are kept in ~/.config/herdr-app/data/tasks/tasks.json (store.js); the legacy kinds are converted on read.
// The panel runs only what you click or schedule; it runs nothing on open.

import { View, div, svg, image, PathBuilder } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, TextareaState, Textarea } from "gpui-base";
import * as fs from "fs/promises";
import { exec, home, theme, spaces, panes, focused, run, notify, shared, setShared, watchFolder, knownAgents, appHome, readTextFile, writeTextFile, settings, props } from "herdr";
import { panel } from "./look.js";
import { taskVisible, profileNameFor, TASKS_REL, tasksNote } from "./scope.js";
import { tasksOn, readOn, writeOn } from "./machine-io.js";
import { highlight } from "./highlight.js";
import { assignIds, availableVars, insertionFor, validateWorkflow, soleStep, runsAlone, OPS, FIELD_WORDS, needsValue } from "./workflows.js";
import { canvasModel, centerPct, newDraft, normalizeParallel, keepLayer, insertAt, layerEnd, problemsByNode, dropBranch, pickCheckStep, checkFields } from "./graph.js";
import { DETECT_SCRIPT, parseRecords, detect } from "./detect.js";
import { parseStore, isCorrupt, needsBackup, serializeStore, newId, slug, tasksFor, upsert, remove, scheduled, isPinnedScript, togglePinScript } from "./store.js";

const READ_FAILED = Symbol("read failed"); // a failed read is not an empty store

const PRESETS = [
  ["Hourly", "0 * * * *"],
  ["Every morning", "0 9 * * *"],
  ["Weekdays 9:00", "0 9 * * 1-5"],
  ["Mondays 9:00", "0 9 * * 1"],
  ["Fridays 17:00", "0 17 * * 5"],
];
// Agents the scheduler can run headless (see tools/tasks/src/agents.ts). Only these are offered for prompts.
const HEADLESS_AGENTS = ["claude", "agy"];
const PERMISSIONS = [["read-only", "Read-only"], ["edit", "Can edit files"], ["full", "Full access"]];
const PERMISSION_NOTE = {
  "read-only": "May read and search, not change anything. Agy cannot guarantee this, so it only runs in a new worktree.",
  edit: "May edit files in the worktree or folder; commands that change things are still refused.",
  full: "No safety prompts at all. Unattended runs can change or delete anything the agent can reach.",
};
// Used only if Herdr cannot list its agents.
const FALLBACK_AGENTS = [["claude", "Claude Code"], ["agy", "Antigravity"], ["codex", "Codex"], ["pi", "Pi"], ["copilot", "Copilot"]];
// Models we can name without asking the CLI (aliases the claude CLI documents); others are listed by the CLI itself.
const STATIC_MODELS = {
  claude: [["claude-fable-5-2", "Fable 5.2"], ["claude-opus-5-5", "Opus 5.5"], ["claude-sonnet-5-5", "Sonnet 5.5"], ["claude-haiku-5-5", "Haiku 5.5"]],
};
const EFFORT_ORDER = ["low", "medium", "high", "xhigh", "max"];

// Some agents list one model per reasoning level ("Gemini 4 Neon (High)", id gemini-4-neon-high). Show each model once and let
// the effort range pick the level: returns the base models and, per base id, which full id each level maps to.
function groupVariants(models) {
  const variants = {};
  const bases = [];
  for (const [id, label] of models) {
    const m = /^(.*?)\s*\((low|medium|high|xhigh|max)\)\s*$/i.exec(label);
    const level = m?.[2].toLowerCase();
    if (!m || !id.toLowerCase().endsWith(`-${level}`)) { bases.push([id, label]); variants[id] = {}; continue; }
    const baseId = id.slice(0, -(level.length + 1));
    if (!variants[baseId]) { variants[baseId] = {}; bases.push([baseId, m[1].trim()]); }
    variants[baseId][level] = id;
  }
  return Object.values(variants).some((v) => Object.keys(v).length) ? { bases, variants } : null;
}
// With no level chosen, the model's own default: a middle level if it has one.
const defaultVariant = (v) => v.medium ?? v.high ?? v.low ?? Object.values(v)[0];
// Reasoning effort ("thinking") levels, used when an agent's --help does not spell them out.
const EFFORT_FALLBACK = ["low", "medium", "high", "xhigh", "max"];
const WORKSPACES = [["worktree", "New worktree"], ["root", "Folder root"]];
const CATCHUP = [["", "Use the default from Settings"], ["-1", "Only on time: skip it if missed"], ["30", "Run it if back within 30 min"], ["120", "Run it if back within 2 hours"], ["360", "Run it if back within 6 hours"], ["720", "Run it if back within 12 hours"], ["1440", "Run it if back within 24 hours"]];
const PAGE = 6; // rows per page in the Inbox / Next feed
const FINISHED = new Set(["done", "failed", "cancelled", "waiting"]);
const BACKUP = "tasks.json.pre-workflows";
const WHEN = [["always", "Always run this step"], ["prev_ok", "Only if the previous step succeeded"], ["prev_output", "Only if the previous step succeeded and printed something"]];
const ON_FAIL = [["stop", "Stop the workflow (the remaining steps are skipped)"], ["continue", "Keep going (the workflow still ends as failed)"]];
const CHIPS = [["all", "All"], ["script", "Scripts"], ["workflow", "Workflows"], ["scheduled", "Scheduled"]];
const tint = (c, a) => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? c + a : c);
const WC = "mods/workspace-chrome/";
const KIND_ICON = { script: WC + "file-text.svg", command: WC + "terminal.svg", workflow: "mods/dg-tasks/workflow.svg" };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

// Dashed lines between canvas layers are drawn with window.paint_path (the global `window`) when it is there; else, or if
// building or painting a path throws, each line is a dashed 1px border on an absolutely positioned div (the same guard as
// dg-changes history-view.js). Set FORCE_FALLBACK to true to always use the fallback.
const FORCE_FALLBACK = false;
const edgePaths = new Map();
let paintBroken = false;
const painter = () => (!FORCE_FALLBACK && !paintBroken && typeof window !== "undefined" && typeof window?.paint_path === "function" ? window : null);
// One dashed line from the centre of card i of a (top) to the centre of card j of b (bottom), made once and kept.
function edgePath(i, a, j, b) {
  const key = `${i}/${a}/${j}/${b}`;
  let p = edgePaths.get(key);
  if (!p) {
    p = PathBuilder.stroke(1.2).move_to(`${centerPct(i, a)}%`, 0).line_to(`${centerPct(j, b)}%`, "100%").dash_array([4, 4]).build();
    if (edgePaths.size > 500) edgePaths.clear();
    edgePaths.set(key, p);
  }
  return p;
}

const human = (cron) => PRESETS.find(([, c]) => c === cron)?.[0] ?? cron;
const pad2 = (n) => String(n).padStart(2, "0");
// An ISO time as "YYYY-MM-DD HH:mm" (local time), the form the editor's `at` field takes.
const atText = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };
// "YYYY-MM-DD HH:MM" in local time as an ISO string, or null when it is not a real time in that form.
function parseAt(text) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/.exec(String(text ?? "").trim());
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  return Number.isNaN(d.getTime()) || d.getMonth() !== +m[2] - 1 || d.getHours() !== +m[4] ? null : d.toISOString();
}
// The trigger of a scheduled task in words: the preset name or the cron, or "Once at YYYY-MM-DD HH:mm" (local time).
function scheduleText(r) {
  if (!r.schedule?.at) return human(r.schedule?.cron);
  return `Once at ${atText(r.schedule.at)}`;
}
const tilde = (p) => (p && p.startsWith(home()) ? "~" + p.slice(home().length) : p ?? "");
function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
function until(iso) {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  if (!Number.isFinite(s)) return "—";
  if (s < 3600) return `in ${Math.max(1, Math.round(s / 60))}m`;
  const d = new Date(iso), hm = d.toTimeString().slice(0, 5);
  if (s < 86400 && d.getDate() === new Date().getDate()) return `today ${hm}`;
  return `${DAYS[d.getDay()]} ${hm}`;
}
const duration = (sec) => (!Number.isFinite(sec) ? "—" : sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.round(sec / 60)}m` : `${Math.floor(sec / 3600)}h${String(Math.round((sec % 3600) / 60)).padStart(2, "0")}`);

function location() {
  const space = spaces().find((s) => s.active), live = focused();
  // With no terminal in the shown space, focused() can still report the previous space's pane: ignore it.
  const f = live && space && live.space !== space.id ? null : live;
  const allPanes = panes();
  const pane = f?.pane ? allPanes.find((p) => p.pane === f.pane) : null;
  const spaceTabIds = new Set((space?.tabs ?? []).map((t) => t.id));
  const fallback = allPanes.find((p) => spaceTabIds.has(p.tab) && p.cwd)?.cwd;
  // Same rule as the Skills and Files panels. (`space.folder` is not used first: it can be a group folder
  // shared by several spaces.)
  return { cwd: pane?.cwd || f?.cwd || fallback || space?.folder, space: space?.id, on: space?.machine ?? null };
}

// Same behaviour as the Files tab: reuse a tab already showing the file, else the preview slot, else a new tab.
function openFileTab({ spaceId, path, root, name, on = null }) {
  if (!spaceId || !root || !path) return;
  const slots = { ...(shared("file-view.slots") ?? {}) };
  const spaceTabIds = new Set((spaces().find((s) => s.id === spaceId)?.tabs ?? []).map((t) => t.id));
  const liveFileTabs = new Set(panes().filter((p) => p.mod === "dg-file-view").map((p) => p.tab));
  const now = Date.now();
  const live = (s) => s.spaceId === spaceId && s.tabId && spaceTabIds.has(s.tabId) && liveFileTabs.has(s.tabId);
  const existing = Object.values(slots).find((s) => live(s) && s.root === root && s.path === path && s.kind === "file" && (s.on ?? null) === on);
  if (existing) return void run("tab.select", { id: existing.tabId });
  const previewSlot = Object.values(slots).find((s) => live(s) && s.preview);
  if (previewSlot) {
    Object.assign(previewSlot, { kind: "file", path, root, on, name, preview: true, updatedAt: now });
    setShared("file-view.slots", slots);
    run("tab.rename", { id: previewSlot.tabId, name });
    return void run("tab.select", { id: previewSlot.tabId });
  }
  const slotId = `fv-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const entry = { spaceId, tabId: null, kind: "file", path, root, on, name, preview: true, updatedAt: now };
  slots[slotId] = entry;
  setShared("file-view.slots", slots);
  run("tab.new", { name, space: spaceId, mod: "dg-file-view", props: { slotId, ...entry, beforeTabs: [...spaceTabIds] } });
}

export default class Tasks extends View {
  init(_props, cx) {
    // The editor is this same mod opened as the only pane of its own tab (`edit` passes {editor: {id, folder, on, preset}}).
    // It keeps the folder and machine it was opened for, instead of following the active space.
    const ed = props() ? props().editor : null;
    this.editor = ed && typeof ed === "object" ? ed : null;
    this.list = null; // `herdr-tasks ls`: { scheduler, paused_all, tasks: [{id, next, last, ...}] }
    this.runs = []; // `herdr-tasks history`: newest first
    this.store = parseStore("");
    this.scripts = [];
    this.view = { kind: "list" }; // list | detail {ref:{id}}; the editor is its own tab (renderEditor)
    this.chip = "all";
    this.showRead = false;
    this.feed = "inbox";
    this.page = 0;
    this.error = null;
    this.note = null;
    this.known = null;
    this.knownCmd = null;
    this.deleting = null;
    this.runMenu = null;
    this.folder = null;
    this.spaceId = undefined;
    this.gitRoot = null;
    this.busy = false;
    this.again = false;
    this.cache = new Map(); // folder -> { gitRoot, scripts }
    this.handle = cx.focus_handle();
    this.stateDir = `${home()}/.local/state/herdr/tasks`;
    this.poke = shared("tasks.poke") ?? null; // last poke from the Inbox seen (see init)
    this.cmdFile = `${appHome()}/data/tasks/tasks.json`;
    if (this.editor) { this.folder = this.editor.folder ?? null; this.on = this.editor.on ?? null; }
    cx.spawn(async (cx) => {
      this.bin = await this.locate();
      await this.refresh(cx);
      if (this.editor) { this.openEditor(cx); cx.notify(); } else this.watch(cx);
    });
    // Warm the agent probes in the background (async, never awaited by init) so the first "New task" opens ready.
    cx.spawn(async (cx) => { try { await this.loadAgents(); } catch {} cx.notify(); });
    cx.timer.every(30000, (cx) => this.refresh(cx));
    // Do not wait for the next render to notice a space switch: look every second (cheap, local data only).
    // The same tick picks up a poke from the Inbox (it approved or rejected a run): re-read the history at once.
    if (!this.editor) cx.timer.every(1000, (cx) => {
      const poke = shared("tasks.poke") ?? null;
      const poked = poke !== this.poke;
      this.poke = poke;
      if (this.syncContext()) { cx.notify(); this.refresh(cx); } else if (poked && poke !== null) this.refresh(cx);
    });
  }

  async locate() {
    try { if ((await exec("herdr-tasks", ["version"])).code === 0) return "herdr-tasks"; } catch {}
    return `${home()}/.local/bin/herdr-tasks`;
  }

  async cli(args) {
    const r = this.on ? await tasksOn(exec, this.on, args) : await exec(this.bin, args);
    if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().replace(/^error: /, ""));
    return r.stdout;
  }

  // Called on every render when the space or folder changed: drop what belongs to the old one right away.
  syncContext() {
    if (this.editor) return false; // the editor stays on the folder and machine it was opened for
    const loc = location();
    if (loc.space === this.spaceId && loc.cwd === this.folder && loc.on === this.on) return false;
    this.spaceId = loc.space;
    this.folder = loc.cwd;
    if (this.on !== loc.on) { this.agentList = null; this.agentsAt = 0; this.models = {}; this.efforts = {}; this.variants = {}; this.known = null; /* another machine's runs are not new: seed, do not toast */ }
    this.on = loc.on;
    const cached = this.cache.get(JSON.stringify([loc.on, loc.cwd]));
    this.gitRoot = cached?.gitRoot ?? null;
    this.scripts = cached?.scripts ?? [];
    return true;
  }

  // One refresh at a time; a change of space while one runs queues another instead of being dropped.
  // The work runs inside cx.spawn: the cx handed to a render or timer callback is only valid during that call,
  // not after an await, while the spawn callback's cx stays valid for the whole async body.
  refresh(cx) {
    if (this.busy) { this.again = true; return Promise.resolve(); }
    this.busy = true;
    return new Promise((resolve) => {
      cx.spawn(async (cx) => {
        try {
          do {
            this.again = false;
            await this.load(cx);
            cx.notify();
          } while (this.again);
        } finally {
          this.busy = false;
          cx.notify();
          resolve();
        }
      });
    });
  }

  async load(cx) {
    this.syncContext();
    const folder = this.folder, space = this.spaceId, on = this.on;
    const current = () => this.folder === folder && this.spaceId === space && this.on === on;
    try {
      const [storeText, gitRoot, scripts, settingsText] = await Promise.all([
        on ? readOn(exec, on, `${TASKS_REL}/tasks.json`).catch(() => READ_FAILED) : readTextFile(this.cmdFile).catch(() => ""),
        folder ? exec("git", ["rev-parse", "--show-toplevel"], { cwd: folder, on }).then((r) => (r.code === 0 ? r.stdout.trim() || null : null)).catch(() => null) : null,
        folder ? exec("sh", ["-c", DETECT_SCRIPT, "detect", folder], { on }).then((r) => detect(parseRecords(r.stdout))).catch(() => []) : [],
        on ? readOn(exec, on, `${TASKS_REL}/settings.json`).catch(() => "") : readTextFile(`${appHome()}/data/tasks/settings.json`).catch(() => ""),
      ]);
      try { this.settings = JSON.parse(settingsText || "{}"); } catch { this.settings = {}; }
      const unreadable = storeText === READ_FAILED || isCorrupt(storeText);
      const store = parseStore(unreadable ? "" : storeText ?? "");
      if (!current()) { this.again = true; return; }
      this.store = store;
      this.storeRaw = unreadable ? "" : storeText ?? "";
      // An unreadable or corrupt store is never saved over: storeOn stays unset, so saveStore refuses.
      this.storeOn = unreadable ? undefined : on; // (the local machine is `on === null`, so "unset" must be undefined)
      this.storeProblem = unreadable ? (storeText === READ_FAILED ? "Could not read the tasks file on this machine; nothing will be saved until it can." : "tasks.json is not valid JSON; it was left as it is and nothing will be saved over it. Fix or remove it.") : null;
      this.gitRoot = gitRoot;
      this.scripts = scripts;
      if (folder) this.cache.set(JSON.stringify([on, folder]), { gitRoot, scripts });
      cx.notify(); // scripts and local tasks are ready; the scheduler below can take longer
      // The editor tab needs only the store: no schedule list, no history, so no second set of run toasts.
      if ((on || this.bin) && !this.editor) {
        try {
          const [ls, hist] = await Promise.all([this.cli(["ls"]), this.cli(["history", "--limit", "300"])]);
          if (!current()) { this.again = true; return; }
          this.list = JSON.parse(ls);
          this.runs = JSON.parse(hist);
          this.error = null;
          this.announce();
        } catch (e) {
          if (!current()) { this.again = true; return; }
          this.list = null;
          this.error = tasksNote(on, String(e?.message ?? e));
        }
      }
    } catch (e) { this.error = String(e?.message ?? e); }
  }

  // watchFolder is local only: a remote refreshes on the 30 s timer and after each action. The store folder is watched
  // too, so a workflow saved in the editor tab shows here at once.
  watch(cx) {
    const dirs = [this.stateDir, `${appHome()}/data/tasks`];
    for (const dir of dirs) cx.spawn(async (cx) => {
      for (;;) { try { await watchFolder(dir); } catch { return; } await this.refresh(cx); }
    });
  }

  // Toasts for runs that finished since the panel started, as far as Settings → Tasks → Notifications allows:
  // failures (failed or missed), failures and late catch-up runs, every run, or none. Each alert step a run passed raises
  // its own info or warning toast too, unless notifications are off.
  announce() {
    const mode = this.settings?.notify ?? "failures";
    const ids = new Set(this.runs.map((r) => r.run_id + r.status));
    if (this.known) for (const r of this.runs) {
      if (this.known.has(r.run_id + r.status)) continue;
      // Toasts follow the selected space profile (the Inbox rule); a task whose folder no space uses is never hidden.
      if (!taskVisible(this.info(r.task)?.folder, spaces(), shared("space-folders"), shared("space-folders.profile") ?? null)) continue;
      // Each alert step the run passed raises its own toast, unless notifications are off.
      if (mode !== "off") for (const s of r.steps ?? []) if (s.level && s.status === "done") notify({ title: `${r.name ?? r.task}: ${s.level === "warn" ? "warning" : "info"}`, body: String(s.message ?? "").slice(0, 160), level: s.level === "warn" ? "warning" : "info" });
      // A run waiting for approval always says so: it does not go on until someone approves it.
      if (r.status === "waiting") { notify({ title: `${r.name ?? r.task} is waiting for approval`, body: r.reason ?? "", level: "info" }); continue; }
      if (mode === "off") continue;
      const bad = r.status === "failed" || r.status === "missed";
      const late = r.status === "done" && (r.trigger === "catchup" || r.late_seconds > 0);
      const finished = bad || r.status === "done";
      if (!(bad || (mode === "late" && late) || (mode === "all" && finished))) continue;
      notify({
        title: `${r.name ?? r.task} ${r.status === "failed" ? "failed" : r.status === "missed" ? "missed a run" : late ? "ran late" : "done"}`,
        body: r.error ?? r.reason ?? (late ? "it ran after the computer came back" : ""), level: bad ? (r.status === "failed" ? "error" : "warning") : "info",
      });
    }
    this.known = ids;
  }

  isRunning(id) { return this.runs.some((r) => r.task === id && r.status === "running"); }
  info(id) { return this.list?.tasks?.find((x) => x.id === id) ?? null; }

  findCommand(id) {
    for (const list of Object.values(this.store.folders)) { const t = list.find((x) => x.id === id); if (t) return t; }
    return null;
  }

  // ---- model ----

  // Everything shown for the active folder: saved tasks (with the daemon's next/last run) + detected scripts.
  model() {
    const own = tasksFor(this.store, this.folder).map((t) => ({ ...t, folder: this.folder }));
    // Tasks saved for a space profile (key "@work") show in every folder of that profile.
    const prof = activeProfile();
    if (prof) for (const t of tasksFor(this.store, `@${prof}`)) own.push({ ...t, folder: `@${prof}` });
    for (const t of tasksFor(this.store, "@*")) own.push({ ...t, folder: "@*" }); // global: every folder, every space
    const rows = own.map((t) => ({ ...t, source: "task", info: this.info(t.id) }));
    const scripts = this.scripts.map((s) => ({ ...s, id: `script:${s.source}:${s.name}`, kind: "script" }));
    return { rows, scripts, names: new Set(rows.map((r) => r.name)) };
  }

  isScheduled(r) { return Boolean(r.schedule?.cron || r.schedule?.at) && !r.paused; }

  // The run of a task that stopped at an approval step (its newest run, and none running), else null.
  waitingRun(id) {
    const last = this.runs.find((x) => x.task === id);
    return last?.status === "waiting" ? last : null;
  }

  // ---- actions ----

  act(cx, args, then) {
    this.note = null;
    cx.spawn(async (cx) => {
      try { await this.cli(args); then?.(); } catch (e) { this.note = String(e.message ?? e); }
      await this.refresh(cx);
    });
  }

  // True when the store was written; false when the store loaded is not this machine's (nothing is written then).
  async saveStore() {
    if (this.storeOn !== this.on) return false;
    // Before the first write that converts legacy tasks, the raw file is copied to tasks.json.pre-workflows (once).
    const backup = needsBackup(this.storeRaw ?? "");
    const text = serializeStore(this.store);
    // A remote store is written whole (last write wins; one person edits it).
    if (this.on) {
      if (backup && (await readOn(exec, this.on, `${TASKS_REL}/${BACKUP}`).catch(() => null)) === null) await writeOn(exec, this.on, `${TASKS_REL}/${BACKUP}`, this.storeRaw);
      await writeOn(exec, this.on, `${TASKS_REL}/tasks.json`, text);
    } else {
      await fs.mkdir(`${appHome()}/data/tasks`, { recursive: true });
      const bak = `${appHome()}/data/tasks/${BACKUP}`;
      if (backup && (await readTextFile(bak).catch(() => null)) === null) await writeTextFile(bak, this.storeRaw, null);
      await writeTextFile(this.cmdFile, text, await readTextFile(this.cmdFile));
    }
    this.storeRaw = text;
    return true;
  }

  // The daemon re-reads the store on every tick (30 s), so saving it is all scheduling needs.
  persist(cx, mutate) {
    cx.spawn(async (cx) => {
      try {
        this.store = mutate(this.store);
        if (!(await this.saveStore())) throw new Error(this.storeProblem || "The task list of this machine has not loaded yet; try again.");
        this.note = null;
      } catch (e) { this.note = String(e?.message ?? e); }
      await this.refresh(cx);
    });
  }

  // Run a command/script in a new tab named after it, opened in its folder and placed after the current tab.
  runInTab(name, command, folder, cx) {
    const argv = ["sh", "-c", command];
    const space = spaces().find((s) => s.active);
    if (!space) return;
    const before = space.tabs.findIndex((t) => t.active);
    run("tab.new", { name: name.slice(0, 32), folder, argv, space: space.id });
    cx.timer.after(250, (cx) => {
      const sp = spaces().find((s) => s.id === space.id);
      const fresh = sp?.tabs?.[sp.tabs.length - 1];
      if (fresh && before >= 0 && fresh.index !== before + 1) run("tab.move", { id: fresh.id, index: before + 1 });
    });
  }

  // The project a run belongs to: the git root of the folder, else the folder.
  project() { return this.gitRoot || this.folder; }

  // Prompt runs go to the daemon (`herdr-tasks run`): headless, with the task's permission level and workspace.
  // The answer is saved as a Markdown file per run, which History and the Inbox open in the file viewer.
  runNow(task, cx) {
    if (this.isRunning(task.id)) return;
    this.note = null;
    this.act(cx, ["run", task.id], () => notify({ title: "Started", body: task.name, level: "info" }));
  }

  // Resume a failed workflow at the step that failed, keeping the earlier steps' results (and the same worktree).
  retryFrom(r, run, stepId, cx) {
    if (this.isRunning(r.id)) return;
    this.note = null;
    this.act(cx, ["run", r.id, "--from", stepId, "--retry-of", run.run_id], () => notify({ title: "Retrying", body: `${r.name} from ${stepId}`, level: "info" }));
  }

  // Let a run that waits at an approval step go on: the same run continues (`--approve` is `--from` for an approval step).
  approve(r, run, stepId, cx) {
    if (this.isRunning(r.id)) return;
    this.note = null;
    this.act(cx, ["run", r.id, "--from", stepId, "--retry-of", run.run_id, "--approve"], () => notify({ title: "Approved", body: r.name, level: "info" }));
  }

  // End a run that waits at an approval step (`herdr-tasks reject`): it becomes "cancelled" and the steps after it do not run.
  reject(r, run, stepId, cx) {
    if (this.isRunning(r.id)) return;
    this.note = null;
    this.act(cx, ["reject", run.run_id, "--step", stepId], () => notify({ title: "Rejected", body: r.name, level: "info" }));
  }

  // A detected script runs as a one-off one-step workflow through the daemon, so it follows the machine and shows in History.
  runScript(s, cx) {
    const key = `script:${s.source}:${s.name}`;
    if (this.isRunning(key)) return;
    this.note = null;
    const task = { id: key, name: s.name, folder: s.dir ?? this.folder, steps: [{ id: "s1", kind: "command", command: s.command }] };
    this.act(cx, ["run-inline", JSON.stringify(task)], () => notify({ title: "Started", body: s.name, level: "info" }));
  }

  openRunFile(run, cx) {
    if (!run?.output_file) { this.note = "This run saved no output."; return void cx.notify(); }
    const i = run.output_file.lastIndexOf("/");
    openFileTab({ on: this.on, spaceId: spaces().find((s) => s.active)?.id, root: run.output_file.slice(0, i), path: run.output_file.slice(i + 1), name: run.output_file.slice(i + 1) });
  }

  // The default run goes through the scheduler (Running… and History), like a scheduled occurrence. `inTab` runs a
  // single-command workflow in a terminal tab instead, outside the history.
  runRow(r, cx, inTab = false) {
    const step = soleStep(r);
    if (!inTab || step?.kind !== "command") return this.runNow(r, cx);
    const base = r.folder.startsWith("@") ? (this.folder || home()) : r.folder;
    this.runInTab(r.name, step.command, step.cwd ? `${base}/${step.cwd}` : base, cx);
  }

  open(r, cx) {
    if (!r.seen && FINISHED.has(r.status)) this.act(cx, ["seen", r.run_id]);
    if (r.output_file) this.openRunFile(r, cx);
    else { this.view = { kind: "detail", ref: { id: r.task } }; cx.notify(); }
  }

  // ---- editor (its own tab) ----

  // New and Edit open the editor as a tab of the active space: this same mod, as the only pane of that tab, with the task id,
  // the folder and the machine in its props. `preset` fills a new workflow ({name, steps}) or picks the node to show first
  // ({select: "trigger"}).
  edit(task, cx, preset = null) {
    const space = spaces().find((s) => s.active);
    if (!space) { notify({ title: "No active space", body: "", level: "warning" }); return; }
    run("tab.new", { name: task ? `Edit ${task.name}` : "New workflow", space: space.id, mod: "dg-tasks", props: { editor: { id: task?.id ?? null, folder: this.folder, on: this.on, preset } } });
  }

  // Builds the editor state once the store has loaded: from the saved task, else from a new draft plus the preset.
  openEditor(cx) {
    const ed = this.editor;
    const task = ed.id ? this.taskById(ed.id) : null;
    if (ed.id && !task) { this.editorGone = true; return; }
    const preset = ed.preset ?? {};
    const src = task ?? { ...newDraft(), ...(preset.name ? { name: preset.name } : {}), ...(preset.steps?.length ? { steps: preset.steps } : {}) };
    const field = (value, placeholder, onChange) => {
      const s = InputState.new({ placeholder, value: value ?? "" });
      s.on("change", (_e, cx) => { onChange?.(cx); cx.notify(); });
      return s;
    };
    const steps = (src.steps ?? []).reduce((acc, st) => (acc.push(this.stepEditor(st, acc.map((x) => x.id))), acc), []);
    const trigger = src.schedule?.at ? "at" : src.schedule?.cron ? "cron" : "manual";
    this.form = {
      id: task?.id ?? null, original: task, steps, trigger,
      selected: preset.select === "trigger" ? "trigger" : steps[0]?.id ?? "trigger",
      name: field(src.name, "backup, nightly-tests, issue-triage"),
      cron: field(src.schedule?.cron ?? "0 9 * * 1-5", "0 9 * * 1-5", (cx) => this.preview(cx)),
      at: field(src.schedule?.at ? atText(src.schedule.at) : "", "YYYY-MM-DD HH:MM"),
      catchUp: src.catchUpMinutes ? String(src.catchUpMinutes) : "",
      workspace: src.workspace === "root" ? "root" : "worktree",
      global: task?.folder === "@*", profile: task?.folder?.startsWith("@") && task.folder !== "@*" ? task.folder.slice(1) : null,
      result: null, seq: 0, error: null, openId: null, menu: null, checked: false, saving: false,
    };
    this.preview(cx);
    cx.spawn(async (cx) => { await this.loadAgents(); cx.notify(); });
  }

  // Closes the editor's own tab. Without a tab id for this pane it says so and leaves the tab open.
  closeEditor() {
    const me = panes().find((p) => p.pane === props().pane);
    if (!me?.tab) { notify({ title: "Could not close this tab", body: "Close it by hand.", level: "warning" }); return; }
    run("tab.close", { id: me.tab, confirmed: true });
  }

  // One step of the editor. Every text state is made here, once, so switching the kind never makes state while rendering.
  // Ids are fixed once given (`s1`, `s2`, ...) so references stay valid when steps move. A stored `workflow` step (a nested
  // reference) is edited as a saved-task step.
  stepEditor(st, used = []) {
    let n = 1;
    while (used.includes(`s${n}`)) n++;
    const notify_ = (s) => (s.on("change", (_e, cx) => cx.notify()), s);
    const kind = st.kind === "workflow" ? "task" : ["command", "prompt", "task", "approval", "alert", "condition"].includes(st.kind) ? st.kind : "command";
    const e = {
      id: st.id ?? `s${n}`, kind, ref: st.ref ?? null, parallel: st.parallel === true,
      when: st.when ?? "always", onFailure: st.onFailure ?? "stop",
      agent: st.agent || this.agentList?.[0]?.id || "claude", effort: st.effort ?? "", permission: st.permission ?? "read-only",
      command: notify_(TextareaState.new({ placeholder: "A shell command, e.g. ./scripts/backup.sh --full", value: st.command ?? "" })),
      cwd: notify_(InputState.new({ placeholder: "optional subfolder", value: st.cwd ?? "" })),
      prompt: notify_(TextareaState.new({ placeholder: "What should the agent do each time?", value: st.prompt ?? "" })),
      model: notify_(InputState.new({ placeholder: "agent default", value: st.model ?? "" })),
      input: notify_(TextareaState.new({ placeholder: "Optional extra context for this prompt. Use the chips to pass an earlier result.", value: st.input ?? "" })),
      message: notify_(InputState.new({ placeholder: kind === "alert" ? "What to say, e.g. Backup failed: {{steps.s1.stderr}}" : "Continue?", value: st.message ?? "" })),
      level: st.level === "warn" ? "warn" : "info",
      check: { step: st.check?.step ?? null, field: st.check?.field ?? "exit_code", op: st.check?.op ?? "equals", value: notify_(InputState.new({ placeholder: "a value, e.g. 0", value: st.check?.value ?? "0" })) },
      branch: st.branch ? { of: st.branch.of, on: st.branch.on } : null,
    };
    e.command.set_auto_grow(3, 8);
    e.prompt.set_auto_grow(4, 12);
    e.input.set_auto_grow(2, 8);
    return e;
  }

  // The steps as stored: only the fields of each step's kind.
  stepsOut(f) {
    return f.steps.map((e) => {
      const common = { id: e.id, ...(e.when !== "always" ? { when: e.when } : {}), ...(!["approval", "alert", "condition"].includes(e.kind) ? { onFailure: e.onFailure } : {}), ...(e.parallel ? { parallel: true } : {}),
        ...(e.branch ? { branch: { of: e.branch.of, on: e.branch.on } } : {}) };
      if (e.kind === "alert") return { ...common, kind: "alert", level: e.level, message: e.message.value().trim() };
      if (e.kind === "condition") return { ...common, kind: "condition", check: { step: e.check.step, field: e.check.field, op: e.check.op, ...(needsValue(e.check.op) ? { value: e.check.value.value().trim() } : {}) } };
      if (e.kind === "approval") return { ...common, kind: "approval", ...(e.message.value().trim() ? { message: e.message.value().trim() } : {}) };
      if (e.kind === "task") return { ...common, kind: "task", ref: e.ref, ...(e.input.value().trim() ? { input: e.input.value() } : {}) };
      if (e.kind === "prompt") {
        const model = e.model.value().trim();
        return { ...common, kind: "prompt", prompt: e.prompt.value(), agent: e.agent, ...(model ? { model } : {}), ...(e.effort ? { effort: e.effort } : {}), permission: e.permission };
      }
      const cwd = e.cwd.value().trim().replace(/^\/+|\/+$/g, "");
      return { ...common, kind: "command", command: e.command.value(), ...(cwd ? { cwd } : {}) };
    });
  }

  taskById(id) {
    for (const [folder, list] of Object.entries(this.store.folders)) { const t = list.find((x) => x.id === id); if (t) return { ...t, folder }; }
    return null;
  }

  // What a step produces, for the variable chips: a saved task is what its one step is (command or prompt), else a workflow.
  stepKind(e) {
    if (e.kind !== "task") return e.kind;
    const t = e.ref ? this.taskById(e.ref) : null;
    return !t ? null : soleStep(t)?.kind ?? "workflow";
  }

  // True when `workflowId` is reachable from task `id` through workflow references (adding it would loop).
  reaches(id, workflowId, seen = new Set()) {
    if (id === workflowId) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    const t = this.taskById(id);
    return t?.kind === "workflow" && (t.steps ?? []).some((st) => st.ref && this.reaches(st.ref, workflowId, seen));
  }

  // A detected script as a command step: its command, run in its subfolder of the active folder.
  scriptStep(sc) {
    const dir = sc.dir && this.folder && sc.dir.startsWith(this.folder + "/") ? sc.dir.slice(this.folder.length + 1) : "";
    return { id: "s1", kind: "command", command: sc.command, ...(dir ? { cwd: dir } : {}) };
  }

  // A detected script is not a saved task and is not saved as one: the new step carries a copy of its command.
  pickScript(f, sc, cx) {
    const { id: _id, ...step } = this.scriptStep(sc);
    this.addStep(f, step, cx);
  }

  // Adds a step where the open "+" menu points (a new layer, alongside a layer, or at the end of a condition's Yes or No
  // lane), else at the end, and selects it. A new condition checks the step above it (exit code is 0 when it has one).
  addStep(f, step, cx) {
    const at = f.menu ?? { index: f.steps.length, parallel: false };
    const e = this.stepEditor(step, f.steps.map((x) => x.id));
    if (at.branch) e.branch = { ...at.branch };
    if (e.kind === "condition" && !e.check.step) {
      e.check.step = f.steps[at.index - 1]?.id ?? null;
      const fields = e.check.step ? checkFields(this.earlierVars(f, at.index), e.check.step) : [];
      if (fields.length && !fields.includes(e.check.field)) e.check.field = fields[0];
    }
    f.steps = insertAt(f.steps, at.index, e, at.parallel && !runsAlone(e));
    f.selected = e.id;
    f.menu = null;
    cx.notify();
  }

  // The steps before step index `i` that a later step can use, with their fields (a saved task as the kind it runs as).
  earlierVars(f, i) {
    return availableVars(this.stepsOut(f).map((x, j) => ({ ...x, kind: this.stepKind(f.steps[j]) ?? "command" })), i);
  }

  pickable(f) {
    return tasksFor(this.store, this.folder).filter((t) => t.id !== f.id && !(t.kind === "workflow" && f.id && this.reaches(t.id, f.id)));
  }

  // Auto-discovery. Herdr's table of runnable agents (`knownAgents`, including ones added in programs.json) is the
  // candidate list, but it counts shell functions as installed (the herdr-chat `claude`/`agy`/`codex` wrappers), so each
  // candidate is kept only if its real executable is on the PATH. Models are discovered per agent, see probe.
  // One run at a time: the background warm-up and the form share the same in-flight promise.
  loadAgents() {
    if (this.agentList && Date.now() - (this.agentsAt ?? 0) < 60000) return Promise.resolve();
    this.agentsLoading ??= this.discoverAgents().finally(() => { this.agentsLoading = null; });
    return this.agentsLoading;
  }

  async discoverAgents() {
    const on = this.on;
    let candidates;
    try {
      candidates = (await knownAgents({ on })).filter((x) => x.agent !== false && Array.isArray(x.run) && x.run.length).map((x) => ({ name: x.name, bin: String(x.run[0]).split("/").pop() }));
    } catch { candidates = FALLBACK_AGENTS.map(([bin, name]) => ({ name, bin })); }
    const seen = new Set();
    const unique = candidates.filter((c) => /^[\w.-]+$/.test(c.bin) && !seen.has(c.bin) && seen.add(c.bin));
    const found = await Promise.all(unique.map(async (c) => {
      try { return (await exec("sh", ["-c", 'command -v "$1" >/dev/null 2>&1', "chk", c.bin], { on })).code === 0 ? { id: c.bin, name: c.name, bin: c.bin } : null; } catch { return null; }
    }));
    if (this.on !== on) return;
    this.agentList = found.filter((a) => a && HEADLESS_AGENTS.includes(a.id));
    this.agentsAt = Date.now();
    this.models ??= {};
    this.efforts ??= {};
    this.variants ??= {};
    await Promise.all(this.agentList.map(async (a) => {
      if (this.models[a.id] && a.id in this.efforts) return;
      const probe = await this.probe(a.bin, on);
      if (this.on !== on) return;
      this.models[a.id] = probe.models;
      this.efforts[a.id] = probe.efforts;
      this.variants[a.id] = probe.variants;
    }));
  }

  // One `--help` per agent tells what it can do: a `models` subcommand lists its models, and a `--effort` flag
  // (reasoning effort) lists its levels in parentheses. Claude's model aliases are documented, so they are fixed.
  async probe(bin, on) {
    let help = "";
    try { const r = await exec(bin, ["--help"], { timeout: 10000, on }); help = `${r.stdout}\n${r.stderr}`; } catch {}
    let efforts = null;
    const line = /--effort\b[^\n]*(?:\n[^\n-][^\n]*)?/.exec(help)?.[0];
    if (line) {
      const group = /\(([^)]*)\)/.exec(line)?.[1];
      const levels = group ? group.split(/[,|/]/).map((x) => x.trim()).filter((x) => /^[a-z]+$/.test(x)) : [];
      efforts = levels.length > 1 ? levels : EFFORT_FALLBACK;
    }
    let models = STATIC_MODELS[bin] ?? [];
    if (!models.length && /^\s+models\b/m.test(help)) {
      try {
        const r = await exec(bin, ["models"], { timeout: 20000, on });
        models = [];
        for (const l of r.stdout.split("\n")) {
          const c = l.split("\t");
          if (c.length >= 2 && /^[\w./:-]+$/.test(c[0])) models.push([c[0], c.slice(1).join(" ").trim() || c[0]]);
          else if (c.length === 1 && /^[\w./:-]+$/.test(c[0].trim())) models.push([c[0].trim(), c[0].trim()]);
        }
      } catch {}
    }
    const grouped = models.length ? groupVariants(models) : null;
    return { models: grouped ? grouped.bases : models, variants: grouped?.variants ?? null, efforts: grouped ? null : efforts };
  }

  // Cron validity and the next runs come from the scheduler's own parser.
  preview(cx) {
    const f = this.form;
    if (!f) return;
    const seq = ++f.seq;
    if (f.trigger !== "cron" || !(this.on || this.bin)) { f.result = null; return; }
    cx.spawn(async (cx) => {
      let result;
      try {
        const args = ["next", f.cron.value().trim(), "--count", "3"];
        const r = this.on ? await tasksOn(exec, this.on, args) : await exec(this.bin, args);
        result = JSON.parse(r.stdout || "{}");
        if (r.code !== 0 && !result.problem) throw new Error((r.stderr || r.stdout).trim());
      } catch (e) { result = { problem: String(e.message ?? e) }; }
      if (this.form === f && seq === f.seq) { f.result = result; cx.notify(); }
    });
  }

  // The trigger's problems: a bad cron (from the preview) or an `at` time that is not a time or not in the future.
  triggerProblems(f) {
    if (f.trigger === "cron") return f.result?.problem ? [f.result.problem] : [];
    if (f.trigger !== "at") return [];
    const iso = parseAt(f.at.value());
    if (!iso) return ["Write the time as YYYY-MM-DD HH:MM."];
    return Date.parse(iso) <= Date.now() ? ["Pick a time in the future."] : [];
  }

  // Everything Save checks, by node: `Step N:` problems go to step N, the trigger's to "trigger", the rest to "workflow".
  editorProblems(f) {
    const steps = this.stepsOut(f);
    const problems = validateWorkflow(steps);
    steps.forEach((s, i) => { if (s.kind === "task" && s.ref && !this.taskById(s.ref)) problems.push(`Step ${i + 1}: the chosen task no longer exists. Remove or replace it.`); });
    const out = problemsByNode(problems, steps);
    const trig = this.triggerProblems(f);
    if (trig.length) out.trigger = trig;
    const rest = [...(f.name.value().trim() ? [] : ["Give the workflow a name."]), ...(this.folder ? [] : ["No folder in the active space."])];
    if (rest.length) out.workflow = [...rest, ...(out.workflow ?? [])];
    return out;
  }

  // Save checks everything first; with any problem it saves nothing, marks the nodes and shows the first node with one.
  // Then it writes the store and closes the tab.
  save(cx) {
    const f = this.form;
    if (!f || f.saving) return;
    f.checked = true;
    f.error = null;
    const problems = this.editorProblems(f);
    if (Object.keys(problems).length) {
      const first = ["trigger", ...f.steps.map((e) => e.id)].find((k) => problems[k]);
      if (first) f.selected = first;
      cx.notify();
      return;
    }
    const steps = this.stepsOut(f);
    const target = f.global ? "@*" : f.profile ? `@${f.profile}` : this.folder;
    const old = f.original;
    const schedule = f.trigger === "cron" ? { cron: f.cron.value().trim() } : f.trigger === "at" ? { at: parseAt(f.at.value()) } : null;
    const task = {
      id: f.id ?? newId(), name: f.name.value().trim(), kind: "workflow", steps, schedule,
      ...(steps.some((x) => x.kind === "prompt") ? { workspace: f.workspace } : {}),
      ...(schedule && f.catchUp ? { catchUpMinutes: Number(f.catchUp) } : {}),
      ...(old?.timeoutMinutes ? { timeoutMinutes: old.timeoutMinutes } : {}),
      paused: false,
      ...(old?.pinned ? { pinned: true } : {}),
    };
    f.saving = true;
    cx.spawn(async (cx) => {
      try {
        // The editor's copy of the store can be up to 30 s old (another tab or the panel may have saved since): read it again
        // first, so this save does not undo theirs.
        const text = this.on ? await readOn(exec, this.on, `${TASKS_REL}/tasks.json`).catch(() => null) : await readTextFile(this.cmdFile).catch(() => null);
        if (text !== null) { this.store = parseStore(text); this.storeRaw = text; this.storeOn = this.on; }
        for (const k of Object.keys(this.store.folders)) if (k !== target && tasksFor(this.store, k).some((x) => x.id === task.id)) this.store = remove(this.store, k, task.id);
        this.store = upsert(this.store, target, task);
        if (!(await this.saveStore())) throw new Error("The task list of this machine has not loaded yet; try again.");
        // Saved: if the tab stays open (it could not close), a second Save updates this task instead of adding another.
        f.id = task.id;
        f.original = { ...task, folder: target };
        f.saving = false;
        this.closeEditor();
      } catch (e) {
        f.saving = false;
        f.error = String(e?.message ?? e);
        await this.refresh(cx);
      }
      cx.notify();
    });
  }

  // ---- render ----

  render(cx) {
    const t = theme();
    if (this.editor) return this.renderEditor(t, cx);
    if (this.syncContext()) this.refresh(cx);
    const body = this.view.kind === "detail" ? this.renderDetail(t, cx) : this.renderList(t, cx);
    return panel(t, { id: "tasks" }).text_color(t.foreground).text_size(13).track_focus(this.handle)
      .child(this.header(t, cx))
      .when(Boolean(this.list && !this.list.scheduler), (el) => el.child(this.banner(t, cx)))
      .when(Boolean(this.error || this.note || this.storeProblem), (el) => el.child(div().px(14).py(6).text_size(12).text_color(t.ansi1).child(this.error || this.note || this.storeProblem)))
      .child(div().id("tasks-body").flex_1().min_h(0).overflow_y_scrollbar().child(body));
  }

  button(id, label, t, onClick, opts = {}) {
    return h_flex().id(id).h(opts.h ?? 26).px(opts.px ?? 9).flex_none().items_center().justify_center().rounded(7).text_size(12)
      .bg(opts.solid ? t.solid : t.raised).text_color(opts.solid ? t.solid_foreground : opts.danger ? t.ansi1 : t.foreground)
      .border_1().border_color(opts.solid ? t.solid : t.border).cursor_pointer().hover((s) => s.opacity(0.85))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => onClick(cx)).child(label);
  }

  pills(id, options, value, t, pick) {
    return h_flex().flex_wrap().gap(5).children(options.map(([v, label]) =>
      h_flex().id(`${id}-${v}`).h(24).px(8).items_center().rounded(6).text_size(12).cursor_pointer()
        .bg(v === value ? t.selected : t.raised).text_color(v === value ? t.foreground : t.muted)
        .border_1().border_color(v === value ? t.accent : t.border).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => pick(v, cx)).child(label)));
  }

  // Quiet 24 px icon button: no border, hover background. `tip` is the hover label.
  iconButton(id, iconPath, tip, onClick, color) {
    const t = theme();
    return div().id(id).tooltip(tip).size(24).flex_none().flex().items_center().justify_center().rounded(6).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => onClick(cx))
      .child(iconPath.endsWith(".svg") ? svg(iconPath).size(13).flex_none().text_color(color ?? t.muted) : div().flex_none().text_size(14).text_color(color ?? t.muted).child(iconPath));
  }

  // Tinted accent "Run" pill with a play icon (a spinner glyph while the task runs).
  runPill(id, running, onClick, label = "Run") {
    const t = theme();
    return h_flex().id(id).h(24).px(8).gap(5).flex_none().items_center().justify_center().rounded(7).text_size(12).font_medium()
      .bg(tint(t.accent, "1a")).text_color(t.accent).cursor_pointer().hover((s) => s.bg(tint(t.accent, "33")))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => onClick(cx))
      .child(running ? div().child("◌") : svg("mods/dg-tasks/play.svg").size(11).flex_none().text_color(t.accent))
      .child(label);
  }

  // Segmented control: one framed row, the selected option raised.
  segmented(id, options, value, pick) {
    const t = theme();
    return h_flex().p(3).gap(2).rounded(8).bg(t.background).border_1().border_color(t.border)
      .children(options.map(([v, label]) => h_flex().id(`${id}-${v}`).h(24).px(9).items_center().rounded(6).text_size(11.5).font_medium().cursor_pointer()
        .border_1().border_color(v === value ? t.input : t.background)
        .text_color(v === value ? t.foreground : t.muted).when(v === value, (el) => el.bg(t.raised))
        .hover((s) => s.bg(v === value ? t.raised : t.hover)).on_click((_e, cx) => pick(v, cx)).child(label)));
  }

  // Small meta chip: optional 10 px icon and a short text.
  meta(iconPath, text) {
    const t = theme();
    return h_flex().h(18).px(6).gap(4).flex_none().max_w(200).items_center().rounded(5).bg(t.background).border_1().border_color(t.border).text_size(10.5).text_color(t.muted)
      .when(Boolean(iconPath), (el) => el.child(svg(iconPath).size(10).flex_none().text_color(t.dim)))
      .child(div().truncate().child(text));
  }

  pickModel(f, base, cx) {
    const v = this.variants?.[f.agent];
    if (v && base) {
      const level = v[base]?.[f.effort] ? f.effort : "";
      if (!level) f.effort = "";
      f.model.set_value(level ? v[base][level] : Object.keys(v[base]).length ? defaultVariant(v[base]) : base);
    } else f.model.set_value(base);
    cx.notify();
  }

  pickEffort(f, level, cx) {
    f.effort = level;
    const v = this.variants?.[f.agent];
    if (v) {
      const base = Object.keys(v).find((b) => b === f.model.value().trim() || Object.values(v[b]).includes(f.model.value().trim()));
      if (base && Object.keys(v[base]).length) f.model.set_value(level && v[base][level] ? v[base][level] : defaultVariant(v[base]));
    }
    cx.notify();
  }

  // A stepped range: "Default" then each level as a segment; every segment up to the chosen one is filled, so it reads
  // as a slider from least to most. Clicking a segment picks it; clicking the chosen one again goes back to Default.
  range(id, levels, value, t, pick) {
    const at = levels.indexOf(value);
    return v_flex().gap(4)
      .child(h_flex().gap(3).children(levels.map((lv, i) =>
        div().id(`${id}-${lv}`).flex_1().h(8).rounded(4).cursor_pointer()
          .bg(i <= at ? t.accent : t.raised).hover((s) => s.opacity(0.8))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => pick(i === at ? "" : lv, cx)))))
      .child(h_flex().children([...levels.map((lv, i) =>
        div().flex_1().text_size(10.5).text_color(i === at ? t.foreground : t.dim).child(lv))]))
      .child(div().text_size(11).text_color(t.dim).child(at < 0 ? "Default: the agent decides" : `Effort: ${value}`));
  }

  // A dropdown we control ourselves: the trigger toggles `f.modelOpen`, the list opens right below it (in the form's
  // flow, so nothing can be clipped or lost behind a popup layer) and choosing an option closes it. The toolkit's
  // Select/Popup does not open from a plain click on a trigger we draw, so it is not used.
  dropdown(id, options, value, f, t, pick) {
    const current = options.find(([v]) => v === value);
    const trigger = h_flex().id(`${id}-trigger`).h(28).px(8).gap(6).items_center().rounded(6).bg(t.chrome).border(1)
      .border_color(f.openId === id ? t.accent : t.border).cursor_pointer().hover((s) => s.bg(t.hover)).w_full()
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { f.openId = f.openId === id ? null : id; cx.notify(); })
      .child(div().flex_1().min_w(0).truncate().text_size(12).child(current ? current[1] : value || "Agent default"))
      .child(div().text_size(10).text_color(t.dim).child(f.openId === id ? "▴" : "▾"));
    const list = v_flex().id(`${id}-list`).w_full().max_h(240).overflow_y_scrollbar().p(4).gap(1).rounded(8).bg(t.popover).border(1).border_color(t.border)
      .children(options.map(([v, label]) =>
        h_flex().id(`${id}-opt-${v}`).h(26).px(8).items_center().rounded(5).text_size(12).cursor_pointer().gap(8)
          .bg(v === value ? t.selected : t.popover).text_color(v === value ? t.foreground : t.muted).hover((s) => s.bg(t.hover).text_color(t.foreground))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { f.openId = null; pick(v, cx); })
          .child(div().flex_1().min_w(0).truncate().child(label))
          .child(div().flex_none().text_size(10).text_color(t.dim).child(v))));
    return v_flex().gap(4).child(trigger).when(f.openId === id, (el) => el.child(list));
  }

  switch_(id, on, t, toggle) {
    return h_flex().id(id).w(30).h(17).flex_none().rounded(9).p(2).cursor_pointer().bg(on ? t.accent : t.input)
      .when(on, (el) => el.justify_end()).on_click((_e, cx) => toggle(cx))
      .child(div().size(13).rounded(7).bg(t.background));
  }

  // Form section card: a column with the look of a card row, no hover.
  formCard(id) {
    const t = theme();
    return v_flex().id(id).flex_none().p(10).gap(8).rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised);
  }

  // Framed 28 px field holder for an input.
  fieldFrame() {
    const t = theme();
    return h_flex().h(28).px(8).items_center().rounded(7).border_1().border_color(t.input).bg(t.background);
  }

  header(t, cx) {
    const back = this.view.kind !== "list";
    const where = `${this.on ?? "This computer"}${this.folder ? ` · ${this.folder.split("/").filter(Boolean).pop() ?? this.folder}` : ""}`;
    return h_flex().h(46).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .when(back, (el) => el.child(this.iconButton("back", WC + "chevron-left.svg", "Back", (cx) => { this.view = { kind: "list" }; cx.notify(); }, t.muted)))
      .child(div().size(26).flex_none().flex().items_center().justify_center().rounded(8).bg(tint(t.accent, "1f"))
        .child(svg("mods/dg-tasks/tasks.svg").size(14).flex_none().text_color(t.accent)))
      .child(v_flex().flex_1().min_w(0)
        .child(div().text_size(14).font_semibold().child("Tasks"))
        .child(div().text_size(11).text_color(t.dim).truncate().child(where)))
      .when(!back, (el) => el.child(this.button("new", "+", t, (cx) => this.edit(null, cx), { px: 8 })));
  }

  banner(t, cx) {
    return h_flex().px(14).py(8).gap(8).items_center().bg(t.blocked + "22").border_b(1).border_color(t.border)
      .child(div().flex_1().text_size(12).child("Scheduler stopped: scheduled tasks will not run on time."))
      .child(this.button("start", "Start", t, (cx) => this.act(cx, ["service", "install"]), { solid: true }));
  }

  // Status is the colour of the row's icon: yellow while running, accent while it waits for approval, red after a failure,
  // green when scheduled.
  statusColor(r, t) {
    const last = r.info?.last;
    const failed = last?.status === "failed" || last?.status === "missed";
    return this.isRunning(r.id) ? t.working : this.waitingRun(r.id) ? t.accent : r.paused ? t.dim : failed ? t.ansi1 : this.isScheduled(r) ? t.ansi2 : t.muted;
  }

  // Schedule button icon: a thin clock, green when the task is scheduled.
  clock(t, on) {
    return svg("mods/dg-tasks/clock.svg").size(13).flex_none().text_color(on ? t.ansi2 : t.foreground);
  }

  // The icon in front of a task: the agent's logo for a workflow of one prompt step, a terminal for one command step,
  // the workflow icon for the rest.
  kindIcon(r, t, colorOverride, size = 14, small = false) {
    const color = colorOverride ?? this.statusColor(r, t);
    const sole = soleStep(r) ?? r;
    if (sole.kind === "prompt") {
      const logo = image(`icons/${sole.agent === "agy" ? "antigravity" : "claude"}.svg`).size(small ? size : 16).flex_none();
      return small ? logo : div().size(28).flex_none().flex().items_center().justify_center().rounded(8).bg(tint(color, "1f")).child(logo);
    }
    const icon = KIND_ICON[soleStep(r)?.kind === "command" ? "command" : r.kind] ?? KIND_ICON.workflow;
    if (small) return svg(icon).size(size).flex_none().text_color(color);
    return div().size(28).flex_none().flex().items_center().justify_center().rounded(8).bg(tint(color, "1f"))
      .child(svg(icon).size(14).flex_none().text_color(color));
  }

  section(label, n, t) {
    return h_flex().px(14).pt(12).pb(4).gap(6).items_center().text_size(11).font_semibold().text_color(t.dim)
      .child(label).when(n > 0, (el) => el.child(div().px(5).rounded(4).bg(t.raised).child(String(n))));
  }

  // The "running / waiting / paused / schedule · next / manual" text of a task row and of the detail title.
  statusText(r) {
    const nextIso = r.info?.next;
    return this.isRunning(r.id) ? "running" : this.waitingRun(r.id) ? "waiting for approval" : r.paused ? "paused"
      : this.isScheduled(r) ? `${scheduleText(r)}${nextIso ? ` · ${until(nextIso)}` : ""}` : "manual";
  }

  renderList(t, cx) {
    const { rows, scripts } = this.model();
    const showRow = (r) => this.chip === "all" || (this.chip === "scheduled" ? this.isScheduled(r) : r.kind === this.chip);
    const shown = rows.filter(showRow);
    const shownScripts = this.chip === "all" || this.chip === "script" ? scripts : [];
    const finished = this.runs.filter((r) => rows.some((x) => x.id === r.task)).filter((r) => FINISHED.has(r.status));
    const unread = finished.filter((r) => !r.seen);
    const upcoming = rows.filter((r) => this.isScheduled(r) && r.info?.next).sort((a, b) => Date.parse(a.info.next) - Date.parse(b.info.next));
    const feed = this.feed === "next" ? "next" : "inbox";
    const items = feed === "next" ? upcoming : this.showRead ? finished : unread;
    const pages = Math.max(1, Math.ceil(items.length / PAGE));
    this.page = Math.min(this.page ?? 0, pages - 1);
    const pageItems = items.slice(this.page * PAGE, this.page * PAGE + PAGE);
    const col = v_flex().pb(10);
    col.child(h_flex().px(14).pt(10).child(this.segmented("chip", CHIPS, this.chip, (id, cx) => { this.chip = id; cx.notify(); })));
    if (finished.length || upcoming.length) {
      const link = (id, label, fn) => div().id(id).text_size(11).font_normal().cursor_pointer().text_color(t.dim).hover((s) => s.text_color(t.foreground)).on_click((_e, cx) => fn(cx)).child(label);
      const tab = (id, label, n) => h_flex().id(`feed-${id}`).h(22).px(8).gap(5).items_center().rounded(5).text_size(11.5).cursor_pointer()
        .bg(feed === id ? t.selected : t.chrome).text_color(feed === id ? t.foreground : t.muted).hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.feed = id; this.page = 0; cx.notify(); })
        .child(label).when(n > 0, (el) => el.child(div().px(4).rounded(3).bg(t.raised).text_size(10.5).child(String(n))));
      col.child(h_flex().px(14).pt(12).pb(4).gap(6).items_center()
        .child(tab("inbox", "Inbox", unread.length)).child(tab("next", "Next", upcoming.length))
        .child(div().flex_1())
        .when(feed === "inbox", (el) => el.child(link("show-read", this.showRead ? "Hide read" : "Show read", (cx) => { this.showRead = !this.showRead; this.page = 0; cx.notify(); })))
        .when(feed === "inbox" && unread.length > 0, (el) => el.child(link("seen-all", "Mark all read", (cx) => this.act(cx, ["seen", "--all"])))));
      if (!items.length) col.child(div().px(14).py(4).text_size(12).text_color(t.dim).child(feed === "next" ? "Nothing scheduled." : "Nothing new. Show read lists earlier runs."));
      for (const r of pageItems) col.child(feed === "next" ? this.nextRow(r, t) : this.inboxRow(r, t));
      if (pages > 1) col.child(h_flex().px(14).py(2).gap(10).items_center().justify_end().text_size(11).text_color(t.dim)
        .child(link("pg-prev", "‹", (cx) => { this.page = Math.max(0, this.page - 1); cx.notify(); }))
        .child(div().child(`${this.page + 1} / ${pages}`))
        .child(link("pg-next", "›", (cx) => { this.page = Math.min(pages - 1, this.page + 1); cx.notify(); })));
    }
    const pinned = shown.filter((r) => r.pinned);
    const pinnedScripts = this.folder ? shownScripts.filter((s) => isPinnedScript(this.store, this.folder, s)) : [];
    if (pinned.length || pinnedScripts.length) {
      col.child(this.section("PINNED", pinned.length + pinnedScripts.length, t));
      for (const r of pinned) col.child(this.taskRow(r, t));
      for (const s of pinnedScripts) col.child(this.scriptRow(s, t));
    }
    const others = shown.filter((r) => !r.pinned);
    col.child(this.section("TASKS", others.length, t));
    if (!others.length && !pinned.length) col.child(v_flex().mx(8).my(6).py(14).gap(8).items_center()
      .child(div().size(36).flex().items_center().justify_center().rounded(10).bg(tint(t.accent, "1f")).child(svg("mods/dg-tasks/tasks.svg").size(18).flex_none().text_color(t.accent)))
      .child(div().text_size(12).text_color(t.dim).child("No tasks for this folder yet."))
      .child(this.button("empty-new", "New task", t, (cx) => this.edit(null, cx), { solid: true })));
    else if (!others.length) col.child(div().px(14).py(4).text_size(12).text_color(t.dim).child("No tasks for this folder yet."));
    for (const r of others) col.child(this.taskRow(r, t));
    if (this.chip !== "workflow" && this.chip !== "scheduled") {
      const restScripts = shownScripts.filter((s) => !pinnedScripts.includes(s));
      col.child(this.section("SCRIPTS", restScripts.length, t));
      if (!restScripts.length) col.child(div().px(14).py(4).text_size(12).text_color(t.dim).child("No package.json, Makefile, justfile or pyproject scripts found here."));
      for (const s of restScripts) col.child(this.scriptRow(s, t));
    }
    for (const d of this.list?.invalid ?? []) col.child(v_flex().mx(8).my(2).px(8).py(6).rounded(7).bg(t.ansi1 + "18")
      .child(div().text_size(12).font_semibold().child(d.name || `line ${d.line}`))
      .child(div().text_size(11).text_color(t.muted).child(d.message)));
    return col;
  }

  scriptRow(s, t) {
    const key = `${s.source}-${s.name}`;
    const pinned = isPinnedScript(this.store, this.folder, s);
    return h_flex().id(`script-${key}`).mx(8).my(3).px(10).py(8).gap(10).items_center().rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised)
      .cursor_pointer().hover((s2) => s2.border_color(t.input))
      .on_click((_e, cx) => { this.edit(null, cx, { name: s.name, steps: [this.scriptStep(s)] }); })
      .child(this.kindIcon({ kind: "script" }, t, t.muted))
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(div().truncate().font_semibold().child(s.name))
        .child(h_flex().gap(5).items_center().min_w(0).overflow_hidden()
          .child(this.meta(null, s.source))
          .child(div().flex_1().min_w(0).text_size(10.5).text_color(t.dim).truncate().child(s.preview || s.command))))
      .child(this.iconButton(`stab-${key}`, WC + "terminal.svg", "Run in new tab", (cx) => this.runInTab(s.name, s.command, s.dir, cx)))
      .child(this.runPill(`srun-${key}`, this.isRunning(`script:${s.source}:${s.name}`), (cx) => this.runScript(s, cx)))
      .child(v_flex().gap(2).flex_none()
        .child(this.iconButton(`spin-${key}`, WC + "pin.svg", "Pin", (cx) => this.persist(cx, (st) => togglePinScript(st, this.folder, s)), pinned ? t.accent : t.muted))
        .child(this.iconButton(`ssched-${key}`, "mods/dg-tasks/clock.svg", "Schedule", (cx) => this.edit(null, cx, { name: s.name, steps: [this.scriptStep(s)], select: "trigger" }), t.muted)));
  }

  taskRow(r, t) {
    const running = this.isRunning(r.id);
    const sub = this.statusText(r);
    const sole = soleStep(r);
    const detail = sole?.kind === "prompt" ? `${sole.agent ?? "claude"}${sole.model ? " · " + sole.model : ""} · ${(sole.prompt ?? "").replace(/\s+/g, " ")}` : sole ? (sole.command ?? "").replace(/\s+/g, " ")
      : (r.steps ?? []).map((x) => { const t0 = x.kind === "task" ? this.taskById(x.ref) : null; return x.kind === "task" ? (t0 ? t0.name : "⚠ deleted") : x.kind === "approval" ? "Approval" : x.kind === "alert" ? (x.level === "warn" ? "Warning" : "Info") : x.kind === "condition" ? "If" : x.kind === "prompt" ? "✦" : "$"; }).join(" → ") + ` · ${(r.steps ?? []).length} steps`;
    const scheduled = this.isScheduled(r) && !r.paused;
    return h_flex().id(`task-${r.id}`).mx(8).my(3).px(10).py(8).gap(10).items_center().rounded(9).border_1().border_color(t.border).bg(t.surface ?? t.raised)
      .cursor_pointer().hover((s) => s.border_color(t.input))
      .on_click((_e, cx) => { this.view = { kind: "detail", ref: { id: r.id } }; cx.notify(); })
      .child(this.kindIcon(r, t))
      .child(v_flex().flex_1().min_w(0).gap(4)
        .child(div().truncate().font_semibold().text_color(running ? t.working : t.foreground).child(r.name))
        .child(h_flex().gap(5).items_center().min_w(0).overflow_hidden()
          .child(this.meta("mods/dg-tasks/clock.svg", sub))
          .child(div().flex_1().min_w(0).text_size(10.5).text_color(t.dim).truncate().child(detail.length > 40 ? detail.slice(0, 40) + "…" : detail))))
      .child(this.runPill(`run-${r.id}`, running, (cx) => this.runRow(r, cx)))
      .when(r.source === "task", (el) => el.child(v_flex().gap(2).flex_none()
        .child(this.iconButton(`pin-${r.id}`, WC + "pin.svg", "Pin", (cx) => this.togglePin(r, cx), r.pinned ? t.accent : t.muted))
        .child(this.iconButton(`sched-${r.id}`, "mods/dg-tasks/clock.svg", "Schedule", (cx) => this.edit(r, cx, { select: "trigger" }), scheduled ? t.ansi2 : t.muted))));
  }

  // One compact line per run: dot, name, what happened (error or duration), status, age.
  inboxRow(r, t) {
    const color = r.status === "done" ? t.ansi2 : r.status === "failed" ? t.ansi1 : r.status === "waiting" ? t.accent : t.dim;
    const info = r.error || r.reason || (Number.isFinite(r.seconds) ? duration(r.seconds) : "");
    const task = this.taskById(r.task);
    return h_flex().id(`inbox-${r.run_id}`).mx(8).px(8).h(24).gap(6).items_center().rounded(6).text_size(12).cursor_pointer().hover((s) => s.bg(t.hover)).when(Boolean(r.seen), (el) => el.opacity(0.6))
      .on_click((_e, cx) => this.open(r, cx))
      .child(div().w(14).flex_none().flex().items_center().justify_center()
        .child(task && soleStep(task)?.kind !== "command" ? this.kindIcon(task, t, color, 13, true) : div().size(6).rounded(3).flex_none().bg(color)))
      .child(div().w(96).flex_none().truncate().child(r.name ?? r.task))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.muted).child(info))
      .child(div().flex_none().text_size(11).text_color(color).child(r.status))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(ago(r.at)));
  }

  nextRow(r, t) {
    return h_flex().id(`next-${r.id}`).mx(8).px(8).h(24).gap(6).items_center().rounded(6).text_size(12).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { this.view = { kind: "detail", ref: { id: r.id } }; cx.notify(); })
      .child(div().w(14).flex_none().flex().items_center().justify_center().child(this.kindIcon(r, t, t.muted, 13, true)))
      .child(div().flex_1().min_w(0).truncate().child(r.name))
      .child(div().flex_none().text_size(11).text_color(t.dim).child(scheduleText(r)))
      .child(div().flex_none().text_size(11).text_color(t.foreground).child(until(r.info.next)));
  }

  renderDetail(t, cx) {
    const ref = this.view.ref;
    const { rows } = this.model();
    const r = rows.find((x) => x.id === ref.id) ?? (() => { const f = Object.entries(this.store.folders).flatMap(([fo, l]) => l.map((x) => ({ ...x, folder: fo, source: "task" }))).find((x) => x.id === ref.id); return f ?? null; })();
    if (!r) return div().p(14).text_color(t.dim).child("This task is gone.");
    const history = this.runs.filter((x) => x.task === r.id && x.status !== "running").slice(0, 30).map((x) => ({
      key: x.run_id, status: x.status, run: x, at: x.at,
      info: x.error || x.reason || [x.late_seconds ? "late" : "", x.branch ?? ""].filter(Boolean).join(" · "),
    }));
    const running = this.isRunning(r.id);
    const deleting = this.deleting === r.id;
    const scheduledNow = this.isScheduled(r);
    const manage = r.source === "task";
    const scheduleOn = scheduledNow && !r.paused;
    const cardBg = t.surface ?? t.raised;
    const moreOpen = this.runMenu === r.id;
    const sole = soleStep(r);
    const hasPrompt = (r.steps ?? []).some((x) => x.kind === "prompt");
    const fields = [
      ["Trigger", r.schedule ? `${scheduleText(r)}${r.paused ? " (paused)" : ""}` : "manual only", scheduleOn ? t.ansi2 : r.paused ? t.dim : null],
      ...(r.info?.next && scheduledNow ? [["Next", until(r.info.next)]] : []),
      ["Folder", r.folder === "@*" ? "Global (all projects)" : r.folder.startsWith("@") ? `All ${profileName(r.folder.slice(1))} projects` : tilde(r.folder)],
      ...(hasPrompt ? [["Runs in", r.workspace === "worktree" ? "new worktree" : "folder root"]] : []),
      ["Steps", String((r.steps ?? []).length)],
    ];
    const caption = this.section("STEPS", (r.steps ?? []).length, t);
    const codeBox = () => div().mx(8).my(3).p(10).rounded(7).bg(t.background).border_1().border_color(t.border).text_size(12);
    // The canvas shows each step in a few lines; the one command or the one prompt of a single-step workflow is shown whole below it.
    const code = sole?.kind === "command" ? codeBox().font_family(settings().font_family ?? "JetBrains Mono").child(colored(sole.command, t))
      : sole?.kind === "prompt" ? codeBox().text_color(t.muted).child(sole.prompt || "(no prompt)") : null;
    return v_flex().pb(10)
      .child(h_flex().px(14).pt(12).gap(10).items_center().child(this.kindIcon(r, t))
        .child(v_flex().flex_1().min_w(0).gap(4)
          .child(div().truncate().text_size(15).font_semibold().text_color(running ? t.working : t.foreground).child(r.name))
          .child(h_flex().child(this.meta("mods/dg-tasks/clock.svg", this.statusText(r))))))
      .child(h_flex().px(14).pt(10).pb(4).gap(2).items_center()
        .child(h_flex().gap(1)
          .child(this.runPill("d-run", running, (cx) => { this.runMenu = null; this.runRow(r, cx); }, running ? "Running…" : "Run").when(sole?.kind === "command", (el) => el.rounded_l(7).rounded_r(0)))
          .when(sole?.kind === "command", (el) => el.child(h_flex().id("d-run-more").w(24).h(24).flex_none().items_center().justify_center().rounded_r(7)
            .bg(tint(t.accent, moreOpen ? "33" : "1a")).cursor_pointer().hover((s) => s.bg(tint(t.accent, "33")))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => { this.runMenu = this.runMenu === r.id ? null : r.id; cx.notify(); })
            .child(svg(WC + "chevron-down.svg").size(12).flex_none().text_color(t.accent)))))
        .child(div().flex_1())
        .when(manage, (el) => el.child(this.iconButton("d-sched", "mods/dg-tasks/clock.svg", r.schedule ? "Reschedule" : "Schedule", (cx) => this.edit(r, cx, { select: "trigger" }), scheduleOn ? t.ansi2 : t.muted)))
        .when(Boolean(r.schedule), (el) => el.child(this.iconButton("d-pause", "mods/dg-tasks/pause.svg", r.paused ? "Resume" : "Pause", (cx) => this.togglePause(r, cx), r.paused ? t.accent : t.muted)))
        .when(manage, (el) => el.child(this.iconButton("d-pin", WC + "pin.svg", r.pinned ? "Unpin" : "Pin", (cx) => this.togglePin(r, cx), r.pinned ? t.accent : t.muted)))
        .when(manage, (el) => el.child(this.iconButton("d-edit", WC + "square-pen.svg", "Edit", (cx) => this.edit(r, cx), t.muted)))
        .child(div().w(1).h(16).mx(4).flex_none().bg(t.border))
        .child(deleting
          ? h_flex().id("d-del").h(24).px(8).gap(5).flex_none().items_center().rounded(7).text_size(11.5).font_medium()
            .bg(tint(t.ansi1, "1a")).text_color(t.ansi1).cursor_pointer().hover((s) => s.bg(tint(t.ansi1, "33")))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.remove(r, deleting, cx))
            .child(svg("mods/dg-tasks/trash.svg").size(11).flex_none().text_color(t.ansi1)).child("Confirm delete")
          : this.iconButton("d-del", "mods/dg-tasks/trash.svg", "Delete", (cx) => this.remove(r, deleting, cx), t.ansi1)))
      .when(sole?.kind === "command" && moreOpen, (el) => el.child(
        v_flex().mx(14).my(2).p(4).rounded(8).bg(t.popover).border_1().border_color(t.border).child(
          h_flex().id("d-run-tab").h(28).px(8).gap(8).items_center().rounded(5).text_size(12).cursor_pointer()
            .hover((x) => x.bg(t.hover)).on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => { this.runMenu = null; this.runRow(r, cx, true); })
            .child(svg(WC + "terminal.svg").size(13).flex_none().text_color(t.muted))
            .child(div().flex_1().min_w(0).truncate().child("Run in new tab"))
            .child(div().flex_none().text_size(10).text_color(t.dim).child("terminal, not in History")))))
      .child(v_flex().mx(8).my(3).px(10).py(4).rounded(9).border_1().border_color(t.border).bg(cardBg)
        .children(fields.map(([k, v, color], i) => h_flex().py(5).gap(8).text_size(12)
          .when(i > 0, (el) => el.border_t(1).border_color(t.border))
          .child(div().w(78).flex_none().text_color(t.dim).child(k))
          .child(div().flex_1().min_w(0).truncate().text_color(color ?? t.foreground).child(v || "—")))))
      .child(caption)
      .child(this.renderCanvas(r, t, cx))
      .when(Boolean(code), (el) => el.child(code))
      .child(this.section("HISTORY", history.length, t))
      .child(v_flex().mx(8).my(3).p(4).gap(1).rounded(9).border_1().border_color(t.border).bg(cardBg)
        .when(!history.length && !running, (el) => el.child(div().px(6).py(4).text_size(12).text_color(t.dim).child("No runs yet.")))
        .when(running, (el) => el.child(h_flex().id("d-running").h(26).px(6).gap(8).items_center().rounded(6).text_size(11.5)
          .child(div().size(6).flex_none().rounded(3).bg(t.working))
          .child(div().text_color(t.working).child("Running…"))))
        .children(history.map((h) => {
          const c = h.status === "done" ? t.ansi2 : h.status === "failed" ? t.ansi1 : h.status === "waiting" ? t.accent : t.dim;
          const failedStep = (r.steps ?? []).length > 1 && h.status === "failed" ? (h.run.steps ?? []).find((x) => x.status === "failed")?.id : null;
          return h_flex().id(`h-${h.key}`).h(26).px(6).gap(8).items_center().rounded(6).text_size(11.5).cursor_pointer()
            .when(h.status === "failed", (el) => el.bg(tint(t.ansi1, "14"))).hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => this.open(h.run, cx))
            .child(div().size(6).flex_none().rounded(3).bg(c))
            .child(div().w(52).flex_none().text_color(c).child(h.status))
            .child(div().flex_1().min_w(0).truncate().text_color(t.muted).child(h.info))
            .child(div().w(40).flex_none().flex().justify_end().text_color(t.dim).child(h.run.seconds != null ? duration(h.run.seconds) : ""))
            .child(div().w(52).flex_none().flex().justify_end().text_color(t.dim).child(ago(h.at)))
            .when(Boolean(failedStep), (el) => el.child(this.runPill(`retry-${h.key}`, false, (cx) => this.retryFrom(r, h.run, failedStep, cx), `Retry from ${failedStep}`)));
        })));
  }

  // ---- canvas ----

  // The icon tile of a node: a lucide icon by kind, or the agent's logo.
  nodeIcon(n, t) {
    const tile = (child) => div().size(20).flex_none().flex().items_center().justify_center().rounded(6).bg(t.raised).child(child);
    if (n.icon.startsWith("agent:")) return tile(image(`icons/${n.icon.slice(6) === "agy" ? "antigravity" : "claude"}.svg`).size(13).flex_none());
    const [path, color] = n.icon === "trigger" ? ["mods/dg-tasks/zap.svg", t.muted] : n.icon === "approval" ? ["mods/dg-tasks/user-check.svg", t.muted]
      : n.icon === "workflow" ? ["mods/dg-tasks/workflow.svg", t.muted] : n.icon === "missing" ? [WC + "file-text.svg", t.ansi1]
      : n.icon === "alert-info" ? ["mods/dg-tasks/info.svg", t.accent] : n.icon === "alert-warn" ? ["mods/dg-tasks/triangle-alert.svg", t.ansi3]
      : n.icon === "condition" ? ["mods/dg-tasks/split.svg", t.muted] : [WC + "terminal.svg", t.muted];
    return tile(svg(path).size(13).flex_none().text_color(color));
  }

  // The dashed lines from one row of `a` cards to the next row of `b` cards (`pairs` of card indices, from canvasModel's
  // edges): a band between the two rows.
  canvasBand(pairs, a, b, t) {
    const band = div().relative().w_full().h(26);
    const w = painter();
    if (w) {
      try {
        for (const [i, j] of pairs) band.child(w.paint_path(edgePath(i, a, j, b), t.dim).absolute().top(0).left(0).size_full());
        return band;
      } catch { paintBroken = true; }
    }
    const fallback = div().relative().w_full().h(26);
    for (let j = 0; j < b; j++) fallback.child(div().absolute().top(0).h_full().left(`${centerPct(j, b)}%`).w(0).border_l(1).border_dashed().border_color(t.dim));
    return fallback;
  }

  // A workflow drawn as cards: the trigger, then one row per layer of steps; a condition's branch steps run in two lanes under
  // its If card (Yes left, No right; a shorter lane is a dashed pass-through). Each card shows its last status and, for a
  // skipped or failed step, why. The approval card holds the Approve pill. In Detail the cards do not react to clicks. In the
  // editor (`opts.editor` = {f, problems}) a click selects a card, a card with problems is red, and "+" buttons add steps: one
  // on each band between rows and after the last row (a new layer; none inside the lanes), one at the end of a row (a step
  // alongside), and + Yes / + No on an If card (a step at the end of that lane). canvasModel gives the lines and the places.
  renderCanvas(r, t, cx, opts = {}) {
    const ed = opts.editor ?? null;
    const lastRun = this.runs.find((x) => x.task === r.id && FINISHED.has(x.status)) ?? null;
    const model = canvasModel({ task: r, lastRun, running: this.isRunning(r.id), taskById: (id) => this.taskById(id), scheduleText: opts.scheduleText ?? scheduleText });
    const dot = (status) => {
      const filled = { done: t.ansi2, failed: t.ansi1, waiting: t.accent, running: t.working, skipped: t.dim }[status];
      return filled ? div().size(10).flex_none().rounded(5).bg(filled) : div().size(10).flex_none().rounded(5).border_1().border_color(t.dim);
    };
    const laneLabel = (n) => div().text_size(10).font_semibold().text_color(n.lane === "no" ? t.ansi1 : t.ansi2).child(n.label);
    const card = (n) => {
      // An empty slot of the shorter lane: the lane's line goes on through it.
      if (n.type === "pass") {
        return div().flex_1().min_w(0).self_stretch().relative()
          .child(div().absolute().top(0).h_full().left("50%").w(0).border_l(1).border_dashed().border_color(t.dim))
          .when(Boolean(n.label), (el) => el.child(div().text_size(11).text_color(t.dim).child(n.label)));
      }
      const bad = n.missing || Boolean(ed?.problems[n.key]?.length);
      const el = v_flex().id(`node-${n.key}`).p(10).gap(6).rounded(12).border_1().border_color(bad ? t.ansi1 : ed?.f.selected === n.key ? t.accent : t.border).bg(t.surface ?? t.raised)
        .when(Boolean(n.label), (x) => x.child(laneLabel(n)))
        .child(h_flex().gap(6).items_center().child(this.nodeIcon(n, t))
          .child(div().flex_1().min_w(0).truncate().text_size(12.5).font_semibold().child(n.title))
          .child(dot(n.status)))
        .child(div().text_size(12).text_color(n.text ? t.muted : t.dim).max_h(34).overflow_hidden().child(n.text || (ed ? "Empty: fill it in on the right" : "")));
      if (n.reason) el.child(div().truncate().text_size(11).text_color(t.dim).child(n.reason));
      if (n.type === "approval") {
        const waiting = n.status === "waiting" && lastRun;
        const pill = (id) => h_flex().id(id).h(24).px(8).items_center().justify_center().rounded(7).text_size(12).font_medium();
        el.child(h_flex().gap(6).child(waiting
          ? pill(`approve-${n.stepId}`).bg(t.foreground).text_color(t.background).cursor_pointer().hover((s) => s.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.approve(r, lastRun, n.stepId, cx)).child("Approve")
          : pill(`approve-${n.stepId}`).bg(t.raised).text_color(t.dim).tooltip("Waits here when the workflow reaches this step").child("Approve"))
          .when(Boolean(waiting), (row) => row.child(pill(`reject-${n.stepId}`).bg(t.raised).text_color(t.foreground).cursor_pointer().hover((s) => s.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => this.reject(r, lastRun, n.stepId, cx)).child("Reject"))));
      }
      // In the editor an If card holds + Yes and + No: each opens the add menu for the end of its lane.
      if (n.type === "condition" && ed) {
        const lane = (on, text) => {
          const key = `add-branch-${n.stepId}-${on}`;
          const open = ed.f.menu?.key === key;
          return h_flex().id(key).h(22).px(8).items_center().justify_center().rounded(7).text_size(11).font_medium().cursor_pointer()
            .bg(open ? t.accent : t.raised).text_color(open ? t.background : t.foreground).hover((x) => x.opacity(0.85))
            .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
            .on_click((_e, cx) => { ed.f.menu = open ? null : { key, index: n.branchEnd, parallel: false, branch: { of: n.stepId, on } }; cx.notify(); })
            .child(text);
        };
        el.child(h_flex().gap(6).child(lane("yes", "+ Yes")).child(lane("no", "+ No")));
      }
      if (ed) el.cursor_pointer().hover((s) => s.border_color(bad ? t.ansi1 : t.accent)).on_click((_e, cx) => { ed.f.selected = n.key; ed.f.openId = null; cx.notify(); });
      return el;
    };
    // A 20 px "+" circle; it opens the add menu for its place (`index` in the steps, alongside the layer above or not).
    const plus = (id, index, parallel) => div().id(id).size(20).flex_none().flex().items_center().justify_center().rounded(10)
      .bg(ed.f.menu?.key === id ? t.accent : t.raised).text_color(ed.f.menu?.key === id ? t.background : t.muted).border_1().border_color(t.border)
      .text_size(13).cursor_pointer().hover((s) => s.border_color(t.accent)).tooltip(parallel ? "Add a step alongside" : "Add a step here")
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { ed.f.menu = ed.f.menu?.key === id ? null : { key: id, index, parallel }; cx.notify(); })
      .child("+");
    const steps = r.steps ?? [];
    const frame = v_flex().mx(8).my(3).px(10).py(14).rounded(12).border_1().border_color(t.border).bg(t.canvas ?? t.background).when(Boolean(opts.width), (el) => el.w(opts.width));
    model.layers.forEach((layer, k) => {
      if (k > 0) {
        const band = this.canvasBand(model.edges[k - 1], model.layers[k - 1].length, layer.length, t);
        // The "+" on the band adds a layer where row k - 1 ends (row 0 is the trigger); there is none inside a condition's lanes.
        const at = model.rows[k - 1].end;
        if (ed && at !== null) band.child(div().absolute().top(3).left("50%").ml(-10).child(plus(`add-${k - 1}`, at, false)));
        frame.child(band);
        if (ed?.f.menu?.key === `add-${k - 1}`) frame.child(this.addMenu(ed.f, t));
      }
      const row = h_flex().w_full().gap(8).justify_center()
        .children(layer.map((n) => (layer.length === 1 ? card(n).w("72%") : card(n).flex_1().min_w(0))));
      const side = `add-side-${k}`;
      if (ed && model.rows[k].side && layer.length < 3) row.child(div().flex_none().self_center().child(plus(side, model.rows[k].end, true)));
      frame.child(row);
      if (ed?.f.menu?.key === side) frame.child(this.addMenu(ed.f, t));
      if (ed && layer.some((n) => n.type === "condition" && ed.f.menu?.key?.startsWith(`add-branch-${n.stepId}-`))) frame.child(this.addMenu(ed.f, t));
    });
    if (ed) {
      const k = model.layers.length;
      frame.child(h_flex().w_full().h(30).items_end().justify_center().child(plus(`add-${k - 1}`, steps.length, false)));
      if (ed.f.menu?.key === `add-${k - 1}`) frame.child(this.addMenu(ed.f, t));
    }
    return frame;
  }

  // The menu of a "+": what the new step is. A detected script adds a copy of its command; Approval is not offered alongside,
  // Condition neither alongside nor in a lane of another condition.
  addMenu(f, t) {
    const at = f.menu;
    const entry = (id, icon, label, note, pick) => h_flex().id(id).h(28).px(8).gap(8).items_center().rounded(5).text_size(12).cursor_pointer()
      .hover((x) => x.bg(t.hover)).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).on_click((_e, cx) => pick(cx))
      .child(icon).child(div().flex_1().min_w(0).truncate().child(label))
      .when(Boolean(note), (el) => el.child(div().flex_none().text_size(10).text_color(t.dim).child(note)));
    const ico = (path) => svg(path).size(13).flex_none().text_color(t.muted);
    const menu = v_flex().id("add-menu").mx(30).my(4).p(4).rounded(8).bg(t.popover).border_1().border_color(t.border)
      .child(entry("add-command", ico(WC + "terminal.svg"), "Command", null, (cx) => this.addStep(f, { kind: "command", command: "" }, cx)))
      .child(entry("add-prompt", image("icons/claude.svg").size(13).flex_none(), "Prompt", "an agent", (cx) => this.addStep(f, { kind: "prompt", prompt: "" }, cx)))
      .child(entry("add-task", ico("mods/dg-tasks/workflow.svg"), "Saved task", "pick it on the right", (cx) => this.addStep(f, { kind: "task" }, cx)));
    if (!at?.parallel) menu.child(entry("add-approval", ico("mods/dg-tasks/user-check.svg"), "Approval", "waits for Approve", (cx) => this.addStep(f, { kind: "approval" }, cx)));
    menu.child(entry("add-alert-info", ico("mods/dg-tasks/info.svg"), "Info alert", "shows a message", (cx) => this.addStep(f, { kind: "alert", level: "info", message: "" }, cx)))
      .child(entry("add-alert-warn", ico("mods/dg-tasks/triangle-alert.svg"), "Warning alert", "flags the run", (cx) => this.addStep(f, { kind: "alert", level: "warn", message: "" }, cx)));
    if (!at?.parallel && !at?.branch) menu.child(entry("add-condition", ico("mods/dg-tasks/split.svg"), "Condition", "yes or no branches", (cx) => this.addStep(f, { kind: "condition" }, cx)));
    for (const sc of this.scripts) menu.child(entry(`add-script-${sc.source}-${sc.name}`, ico(WC + "file-text.svg"), sc.name, `script · ${sc.source}`, (cx) => this.pickScript(f, sc, cx)));
    return menu;
  }

  togglePin(r, cx) {
    this.persist(cx, (s) => upsert(s, r.folder, { ...stripRow(r), pinned: !r.pinned }));
  }

  togglePause(r, cx) {
    this.persist(cx, (st) => upsert(st, r.folder, { ...stripRow(r), paused: !r.paused }));
  }

  remove(r, confirmed, cx) {
    if (!confirmed) { this.deleting = r.id; cx.notify(); return; }
    this.deleting = null;
    this.view = { kind: "list" };
    this.persist(cx, (st) => remove(st, r.folder, r.id));
  }

  // The small pieces of the side panel: a caption, a framed input, a framed textarea.
  editorBits(t) {
    const label = (s) => div().text_size(11).font_semibold().text_color(t.dim).child(s);
    const input = (state) => this.fieldFrame().child(Input.new(state).w_full().h_full().text_size(12).text_color(t.foreground));
    const area = (state) => div().p(8).rounded(7).border_1().border_color(t.input).bg(t.background).on_mouse_down("left", (_e, cx) => cx.stop_propagation()).child(Textarea.new(state).w_full().text_size(12));
    return { label, input, area };
  }

  // The editor tab: a toolbar (name, problem count, Cancel, Save), the canvas on the left (cards to select, "+" to add) and
  // the side panel of the selected card on the right. Problems are marked only after the first Save, so a new draft is not red.
  renderEditor(t, cx) {
    const root = v_flex().id("tasks-editor").size_full().min_h(0).bg(t.background).text_color(t.foreground).text_size(13).track_focus(this.handle);
    const f = this.form;
    if (!f) return root.child(div().p(14).text_color(t.dim).child(this.editorGone ? "This task is gone: it was deleted, or it is saved on another machine." : "Loading…"));
    const problems = f.checked ? this.editorProblems(f) : {};
    const count = Object.values(problems).reduce((n, list) => n + list.length, 0);
    const where = `${this.on ?? "This computer"}${this.folder ? ` · ${this.folder.split("/").filter(Boolean).pop() ?? this.folder}` : ""}`;
    const toolbar = h_flex().h(46).flex_none().px(14).gap(8).items_center().border_b(1).border_color(t.border)
      .child(div().size(26).flex_none().flex().items_center().justify_center().rounded(8).bg(tint(t.accent, "1f"))
        .child(svg("mods/dg-tasks/workflow.svg").size(14).flex_none().text_color(t.accent)))
      .child(div().w(260).flex_none().child(this.fieldFrame().border_color(problems.workflow ? t.ansi1 : t.input)
        .child(Input.new(f.name).w_full().h_full().text_size(12).text_color(t.foreground))))
      .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(where))
      .when(count > 0, (el) => el.child(div().id("e-problems").flex_none().text_size(12).text_color(t.ansi1)
        .tooltip((problems.workflow ?? []).join("\n") || "Each problem is marked on its card")
        .child(count === 1 ? "1 problem" : `${count} problems`)))
      .child(this.button("e-cancel", "Cancel", t, () => this.closeEditor()))
      .child(this.button("e-save", f.saving ? "Saving…" : "Save", t, (cx) => this.save(cx), { solid: true }));
    // The canvas draws the editor's state as a task; the trigger card shows the time as typed.
    const draft = {
      id: f.id ?? "", name: f.name.value(), paused: false, steps: this.stepsOut(f),
      schedule: f.trigger === "cron" ? { cron: f.cron.value().trim() } : f.trigger === "at" ? { at: f.at.value() } : null,
    };
    const triggerText = () => (f.trigger === "at" ? `Once at ${f.at.value().trim() || "…"}` : human(f.cron.value().trim()));
    const canvas = div().id("e-canvas").flex_1().min_w(0).h_full().overflow_y_scrollbar()
      .child(h_flex().w_full().justify_center().py(10).child(this.renderCanvas(draft, t, cx, { width: 560, editor: { f, problems }, scheduleText: triggerText })));
    const side = div().id("e-side").w(340).flex_none().h_full().border_l(1).border_color(t.border).overflow_y_scrollbar().child(this.renderSide(t, cx, problems));
    return root.child(toolbar).child(h_flex().flex_1().min_h(0).w_full().child(canvas).child(side));
  }

  // The side panel: the selected card's problems at the top (after the first Save), then its fields.
  renderSide(t, cx, problems = {}) {
    const f = this.form;
    const bits = this.editorBits(t);
    const col = v_flex().p(12).gap(10);
    const errorBox = (lines) => v_flex().p(8).gap(4).rounded(7).bg(tint(t.ansi1, "1a")).text_size(12).text_color(t.ansi1).children(lines.map((x) => div().child(x)));
    if (f.error) col.child(errorBox([f.error]));
    if (problems[f.selected]?.length) col.child(errorBox(problems[f.selected]));
    if (f.selected === "trigger") return this.triggerSide(f, col, t, bits);
    const i = f.steps.findIndex((e) => e.id === f.selected);
    if (i < 0) return col.child(div().text_size(12).text_color(t.dim).child("Click a card to edit it, or + to add a step."));
    return this.stepSide(f, f.steps[i], i, col, t, bits);
  }

  // Trigger selected: when it runs (by hand, a cron schedule, or once at a time), catch-up, where it shows and where prompts run.
  triggerSide(f, col, t, { label, input }) {
    const when = this.formCard("e-when").child(label("TRIGGER"))
      .child(this.segmented("when", [["manual", "Run manually"], ["cron", "On a schedule"], ["at", "Once at a time"]], f.trigger, (v, cx) => { f.trigger = v; this.preview(cx); cx.notify(); }));
    if (f.trigger === "cron") {
      const res = f.result;
      when.child(this.pills("sched", PRESETS.map(([n, c]) => [c, n]), f.cron.value().trim(), t, (c, cx) => { f.cron.set_value(c); this.preview(cx); cx.notify(); }))
        .child(input(f.cron))
        .child(div().text_size(12).text_color(res?.problem ? t.ansi1 : t.muted).child(res?.problem ? res.problem : res?.next?.length ? `Next: ${res.next.slice(0, 3).map(until).join(", ")}` : "Checking…"));
    } else if (f.trigger === "at") {
      const iso = parseAt(f.at.value());
      const ahead = iso && Date.parse(iso) > Date.now();
      when.child(input(f.at))
        .child(div().text_size(12).text_color(ahead ? t.muted : t.dim).child(ahead ? `Runs once, ${until(iso)}` : "Local time, as YYYY-MM-DD HH:MM."));
    }
    if (f.trigger !== "manual") {
      when.child(label("IF THE COMPUTER WAS OFF OR ASLEEP"))
        .child(this.dropdown("catchup", CATCHUP, f.catchUp, f, t, (v, cx) => { f.catchUp = v; cx.notify(); }))
        .child(div().text_size(11).text_color(t.dim).child("Run by the herdr-tasks service, without a terminal: output and exit code show in the Tasks panel."));
    } else when.child(div().text_size(12).text_color(t.dim).child("Run it from the Tasks panel whenever you like."));
    const prof = f.profile ?? activeProfile();
    const opts = [["folder", "This project"], ...(prof ? [["profile", `All ${profileName(prof)} projects`]] : []), ["global", "Global"]];
    const where = this.formCard("e-where").child(label("SHOW IN"))
      .child(this.pills("show", opts, f.global ? "global" : f.profile ? "profile" : "folder", t, (v, cx) => { f.global = v === "global"; f.profile = v === "profile" ? prof : null; cx.notify(); }));
    if (f.steps.some((e) => e.kind === "prompt")) {
      where.child(label("RUNS IN")).child(this.pills("ws", WORKSPACES, f.workspace, t, (v, cx) => { f.workspace = v; cx.notify(); }))
        .child(div().text_size(11).text_color(t.dim).child("Where the prompt steps run: a new git worktree, or the folder itself."));
    }
    return col.child(when).child(where);
  }

  // Step selected: its kind and fields, how it runs after the step above, and moving or removing it.
  stepSide(f, e, i, col, t, { label, input, area }) {
    const move = (d) => (cx) => {
      const j = i + d;
      if (j < 0 || j >= f.steps.length) return;
      // The two steps change places; each place keeps its "alongside" choice, so the layers keep their shape.
      const a = f.steps[i], b = f.steps[j];
      [a.parallel, b.parallel] = [b.parallel, a.parallel];
      f.steps[i] = b;
      f.steps[j] = a;
      normalizeParallel(f.steps);
      cx.notify();
    };
    const what = this.formCard(`e-step-${e.id}`)
      .child(h_flex().gap(6).items_center()
        .child(div().flex_1().min_w(0).truncate().text_size(12).font_semibold().child(`Step ${i + 1}`))
        .child(this.meta(null, e.id))
        .child(this.iconButton(`up-${e.id}`, "↑", "Move up", move(-1)))
        .child(this.iconButton(`down-${e.id}`, "↓", "Move down", move(1)))
        .child(this.iconButton(`rm-${e.id}`, "mods/dg-tasks/trash.svg", "Remove step", (cx) => {
          // A removed condition frees its branch steps: they become plain steps.
          if (e.kind === "condition") dropBranch(f.steps, e.id);
          keepLayer(f.steps, i);
          f.steps.splice(i, 1); normalizeParallel(f.steps);
          f.selected = f.steps[Math.min(i, f.steps.length - 1)]?.id ?? "trigger";
          cx.notify();
        }, t.ansi1)))
      .child(label("KIND"))
      .child(this.segmented("kind", [["command", "Command"], ["prompt", "Prompt"], ["task", "Saved task"], ["approval", "Approval"], ["alert", "Alert"], ["condition", "If"]], e.kind, (v, cx) => {
        // A condition that becomes another kind frees its branch steps; a condition never sits in a branch.
        const was = e.kind;
        e.kind = v;
        if (was === "condition" && v !== "condition") dropBranch(f.steps, e.id);
        if (v === "condition") e.branch = null;
        normalizeParallel(f.steps);
        cx.notify();
      }));
    if (e.branch) {
      what.child(label("BRANCH"))
        .child(this.pills(`br-${e.id}`, [["yes", "Yes"], ["no", "No"]], e.branch.on, t, (v, cx) => { e.branch.on = v; cx.notify(); }));
    }
    if (e.kind === "command") {
      what.child(label("COMMAND")).child(area(e.command)).child(label("SUBFOLDER")).child(input(e.cwd));
      if (e.command.value().trim()) what.child(label("PREVIEW")).child(div().p(8).rounded(7).bg(t.raised).text_size(12).child(colored(e.command.value(), t)));
    } else if (e.kind === "prompt") this.promptFields(e, what, t, label, input, area);
    else if (e.kind === "task") {
      const ref = e.ref ? this.taskById(e.ref) : null;
      what.child(label("SAVED TASK"))
        .child(this.dropdown(`ref-${e.id}`, [["", "Pick a saved task…"], ...this.pickable(f).map((o) => [o.id, o.name])], e.ref ?? "", f, t, (v, cx) => { e.ref = v || null; cx.notify(); }));
      if (ref) what.child(div().text_size(11).text_color(t.dim).truncate().child(soleStep(ref) ? (soleStep(ref).kind === "prompt" ? soleStep(ref).prompt : soleStep(ref).command) ?? "" : `${(ref.steps ?? []).length} steps`));
      else if (e.ref) what.child(div().text_size(11).text_color(t.ansi1).child("This task no longer exists: the workflow fails until you remove this step or pick another."));
      if (this.stepKind(e) === "prompt") what.child(label("INPUT")).child(area(e.input));
    } else if (e.kind === "alert") {
      what.child(label("LEVEL"))
        .child(this.pills(`lv-${e.id}`, [["info", "Info"], ["warn", "Warning"]], e.level, t, (v, cx) => { e.level = v; cx.notify(); }))
        .child(label("MESSAGE")).child(input(e.message))
        .child(div().text_size(11).text_color(t.dim).child("Shown when the run ends: a toast, the run's Inbox row and this card. It never stops the workflow."));
    } else if (e.kind === "condition") {
      const earlier = this.earlierVars(f, i);
      const fields = e.check.step ? checkFields(earlier, e.check.step) : Object.keys(FIELD_WORDS);
      what.child(label("CHECK STEP"))
        .child(this.dropdown(`ck-${e.id}`, [["", "Pick a step…"], ...earlier.map((v) => [v.id, `${v.id} · ${v.kind}`])], e.check.step ?? "", f, t,
          (v, cx) => { Object.assign(e.check, pickCheckStep(earlier, v, e.check.field)); cx.notify(); }))
        .child(label("FIELD"))
        .child(this.dropdown(`cf-${e.id}`, fields.map((k) => [k, FIELD_WORDS[k] ?? k]), e.check.field, f, t, (v, cx) => { e.check.field = v; cx.notify(); }))
        .child(label("TEST"))
        .child(this.dropdown(`co-${e.id}`, OPS, e.check.op, f, t, (v, cx) => { e.check.op = v; cx.notify(); }));
      if (needsValue(e.check.op)) what.child(label("VALUE")).child(input(e.check.value));
      what.child(div().text_size(11).text_color(t.dim).child("Yes when the test holds: the steps under Yes run and the steps under No are skipped. Add them with + Yes and + No on its card."));
    } else {
      what.child(label("MESSAGE")).child(input(e.message))
        .child(div().text_size(11).text_color(t.dim).child("The workflow stops here and waits, with no timeout, until someone presses Approve (the same run goes on) or Reject (the run ends as cancelled)."));
    }
    // Earlier results: a template for a prompt, an environment variable for a command (never text in a shell command).
    const target = e.kind === "alert" ? ["alert", e.message] : e.kind === "prompt" ? ["prompt", e.prompt] : e.kind === "command" ? ["command", e.command] : e.kind === "task" && this.stepKind(e) === "prompt" ? ["prompt", e.input] : null;
    if (target) {
      const vars = this.earlierVars(f, i);
      const chips = vars.flatMap((v) => v.fields.filter((fl) => fl === "response" || (fl === "stdout" && v.kind === "command")).map((fl) => [v.id, fl]));
      if (chips.length) what.child(h_flex().flex_wrap().gap(4).items_center().child(div().text_size(11).text_color(t.dim).child("Pass:"))
        .children(chips.map(([vid, fl]) => h_flex().id(`chip-${e.id}-${vid}-${fl}`).h(22).px(7).items_center().rounded(5).text_size(11).cursor_pointer().bg(t.chrome).border_1().border_color(t.border)
          .hover((st) => st.bg(t.hover)).on_click((_e, cx) => { const cur = target[1].value(); target[1].set_value(cur + (cur && !/\s$/.test(cur) ? " " : "") + insertionFor(target[0], vid, fl)); cx.notify(); })
          .child(`${vid}.${fl}`))));
    }
    if (e.parallel) what.child(div().text_size(11).text_color(t.dim).child("Shares the worktree with the other steps in its layer."));
    const flow = this.formCard(`e-flow-${e.id}`);
    if (i > 0 && !runsAlone(e) && !runsAlone(f.steps[i - 1])) {
      flow.child(label("RUN")).child(this.pills(`sp-${e.id}`, [["after", "After the step above"], ["alongside", "Alongside the step above"]], e.parallel ? "alongside" : "after", t,
        (v, cx) => { e.parallel = v === "alongside"; normalizeParallel(f.steps); cx.notify(); }));
    }
    if (i >= layerEnd(f.steps, 0)) flow.child(label("RUN THIS STEP")).child(this.dropdown(`sw-${e.id}`, WHEN, e.when, f, t, (v, cx) => { e.when = v; cx.notify(); }));
    if (!["approval", "alert", "condition"].includes(e.kind)) flow.child(label("IF THIS STEP FAILS")).child(this.dropdown(`sf-${e.id}`, ON_FAIL, e.onFailure, f, t, (v, cx) => { e.onFailure = v; cx.notify(); }));
    return col.child(what).child(flow);
  }

  // The prompt fields of a step. Here `f` is the step editor: it carries agent, model and effort as the old prompt form did,
  // so pickModel and pickEffort work on it unchanged. Which dropdown is open is kept on the editor (this.form).
  promptFields(f, el, t, label, input, area) {
    const agents = (this.agentList ?? []).map((x) => [x.id, x.name]);
    if (!agents.length) el.child(div().text_size(12).text_color(this.agentsLoading ? t.dim : t.ansi1).child(this.agentsLoading ? "Loading agents…" : "No agent executable found on the PATH."));
    if (f.agent && !agents.some(([k]) => k === f.agent) && agents.length) f.agent = agents[0][0];
    const models = this.models?.[f.agent] ?? [];
    const modelNow = f.model.value().trim();
    const variants = this.variants?.[f.agent];
    // With per-level variants the dropdown holds the base model; the id it maps to also carries the level.
    const baseNow = variants ? Object.keys(variants).find((b) => b === modelNow || Object.values(variants[b]).includes(modelNow)) ?? "" : modelNow;
    const effortNow = variants ? EFFORT_ORDER.find((l) => variants[baseNow]?.[l] === modelNow) ?? "" : f.effort;
    const levels = variants ? EFFORT_ORDER.filter((l) => baseNow && variants[baseNow]?.[l]) : this.efforts?.[f.agent] ?? [];
    el.child(label("AGENT")).child(this.pills("agent", agents, f.agent, t, (v, cx) => { f.agent = v; f.model.set_value(""); f.effort = ""; cx.notify(); }))
      .child(label("MODEL"))
      .child(models.length
        ? this.dropdown("model", [["", "Agent default"], ...models], baseNow, this.form, t, (v, cx) => this.pickModel(f, v, cx))
        : input(f.model))
      .when(levels.length > 1, (x) => x.child(label("THINKING (EFFORT)")).child(this.range("effort", levels, effortNow, t, (v, cx) => this.pickEffort(f, v, cx))))
      .child(label("PERMISSION")).child(this.pills("perm", PERMISSIONS, f.permission, t, (v, cx) => { f.permission = v; cx.notify(); }))
      .child(div().text_size(11).text_color(f.permission === "full" ? t.ansi1 : t.dim).child(PERMISSION_NOTE[f.permission]))
      .child(label("PROMPT")).child(area(f.prompt));
  }
}

// The selected space profile (space-folders' shared state): null when none.
const activeProfile = () => shared("space-folders.profile") || null;
const profileName = (id) => profileNameFor(shared("space-folders"), shared("space-folders.machine"), id);

// The row the panel builds adds display fields; the store keeps only the task.
function stripRow(r) {
  const { source, info, folder, ...task } = r;
  return task;
}

// Read-only colored view of a shell command (the textarea itself cannot color runs of text).
function colored(command, t) {
  const color = { cmd: t.ansi6, flag: t.ansi4, string: t.ansi2, var: t.ansi5, op: t.ansi3, comment: t.dim, plain: t.foreground };
  return v_flex().children(highlight(command).map((line) =>
    h_flex().flex_wrap().min_h(16).children(line.map((tok) => div().text_color(color[tok.kind]).child(tok.text)))));
}
