// Tasks: polling and the CLI: `herdr-tasks` calls, the 30 s refresh, the store write, agent probes.

import * as fs from "fs/promises";
import { exec as hostExec, home, spaces, panes, focused, notify, shared, setShared, watchFolder, knownAgents, appHome, readTextFile, writeTextFile } from "herdr";
import { taskVisible, TASKS_REL, tasksNote } from "./scope.js";
import { tasksOn, readOn, writeOn } from "./machine-io.js";
import { DETECT_SCRIPT, parseRecords, detect } from "./detect.js";
import { parseStore, isCorrupt, needsBackup, serializeStore } from "./store.js";
import { limited, isBusy } from "./exec-limit.js";

const exec = limited(hostExec, { max: 3 });

// Agents the scheduler can run headless (see tools/tasks/src/agents.ts). Only these are offered for prompts.
const HEADLESS_AGENTS = ["claude", "agy"];

// Used only if Herdr cannot list its agents.
const FALLBACK_AGENTS = [["claude", "Claude Code"], ["agy", "Antigravity"], ["codex", "Codex"], ["pi", "Pi"], ["copilot", "Copilot"]];
// Models we can name without asking the CLI (aliases the claude CLI documents); others are listed by the CLI itself.
const STATIC_MODELS = {
  claude: [["claude-fable-5-2", "Fable 5.2"], ["claude-opus-5-5", "Opus 5.5"], ["claude-sonnet-5-5", "Sonnet 5.5"], ["claude-haiku-5-5", "Haiku 5.5"]],
};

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

// Reasoning effort ("thinking") levels, used when an agent's --help does not spell them out.
const EFFORT_FALLBACK = ["low", "medium", "high", "xhigh", "max"];

const BACKUP = "tasks.json.pre-workflows";
const READ_FAILED = Symbol("read failed"); // a failed read is not an empty store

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

export const pollingMethods = {
  startPolling(cx) {
    this.offSleep = exec.useSleep((ms) => cx.sleep(ms));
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
  },

  async locate() {
    // Windows: the bare name is a bash script (error 193); the .cmd shim next to it runs the CLI under bun.
    for (const name of ["herdr-tasks", "herdr-tasks.cmd"]) {
      try { if ((await exec(name, ["version"])).code === 0) return name; } catch {}
    }
    return `${home()}/.local/bin/herdr-tasks`;
  },

  close() { this.offSleep?.(); },

  async cli(args, user = false) {
    const call = user ? exec.user : exec;
    const r = this.on ? await tasksOn(call, this.on, args) : await call(this.bin, args);
    if (r.code !== 0) throw new Error((r.stderr || r.stdout).trim().replace(/^error: /, ""));
    return r.stdout;
  },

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
  },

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
  },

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
          setShared("tasks.runs", { at: Date.now(), on: this.on ?? null, runs: this.runs, tasks: Array.isArray(this.list?.tasks) ? this.list.tasks.map((t) => ({ id: t.id, folder: t.folder })) : null });
          this.announce();
        } catch (e) {
          if (!current()) { this.again = true; return; }
          if (isBusy(e)) return;
          this.list = null;
          this.error = tasksNote(on, String(e?.message ?? e));
        }
      }
    } catch (e) { this.error = String(e?.message ?? e); }
  },

  // watchFolder is local only: a remote refreshes on the 30 s timer and after each action. The store folder is watched
  // too, so a workflow saved in the editor tab shows here at once.
  watch(cx) {
    const dirs = [this.stateDir, `${appHome()}/data/tasks`];
    for (const dir of dirs) cx.spawn(async (cx) => {
      for (;;) { try { await watchFolder(dir); } catch { return; } await this.refresh(cx); }
    });
  },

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
  },

  act(cx, args, then) {
    this.note = null;
    cx.spawn(async (cx) => {
      try { await this.cli(args, true); then?.(); } catch (e) { this.note = String(e.message ?? e); }
      await this.refresh(cx);
    });
  },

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
  },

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
  },

  // Auto-discovery. Herdr's table of runnable agents (`knownAgents`, including ones added in programs.json) is the
  // candidate list, but it counts shell functions as installed (the herdr-chat `claude`/`agy`/`codex` wrappers), so each
  // candidate is kept only if its real executable is on the PATH. Models are discovered per agent, see probe.
  // One run at a time: the background warm-up and the form share the same in-flight promise.
  loadAgents() {
    if (this.agentList && Date.now() - (this.agentsAt ?? 0) < 60000) return Promise.resolve();
    this.agentsLoading ??= this.discoverAgents().finally(() => { this.agentsLoading = null; });
    return this.agentsLoading;
  },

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
  },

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
  },
};
