// Inbox: one ranked list of what needs you. Agents (live), PR alerts (`forge.notifs`, produced by workspace-status-usage), task runs (herdr-tasks) and
// ask cards: what an agent is waiting on, answered here straight into its terminal (`hc keys` / `hc send`).
//
// It is a read layer over the other mods, except for answering an agent and approving or rejecting a task run that waits at an approval step. It runs nothing on open; the only model call is the
// optional plain-text question classifier (settings: Inbox), through `herdr-tasks ask` with the agent/model chosen per space profile.
// The skills source reads ~/.local/state/skill-learning/nudges/*.json and <~/.claude/skills resolved>/.maintenance.log (never writes them).
// Files: ~/.config/herdr-app/data/inbox/{settings.json,state.json,decisions/<space>.md}. Logic lives in items.js and asks.js (tested in Node).

import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Scrollbar } from "gpui-base";
import * as fs from "fs/promises";
import { agents, spaces, appHome, checking, exec, hc, home, notify, readTextFile, run, setShared, shared, theme, writeTextFile } from "herdr";
import { onOf, sh, tasksOn } from "./machine-io.js";
import { inboxCounts } from "./counts.js";
import { runsFromShared } from "./shared-runs.js";
import { WC, panel, tile, header, iconButton, segmented, tag, caption, emptyState, button, cardRow, field } from "./look.js";
import { skillItems, parseMarker, parseMaintenanceLog, newSkillItems, buildItems, rank, autoSeenItems, profilesOfFolder, sentApproval, pruneMarks, withinRetention, withoutOrphanWaiting, hiddenElsewhere, inProfile, normalizeSettings, parseState, serializeState, pruneState, profileOf, forMachine, classifierFor, SECTIONS } from "./items.js";
import { parseDialog, lastMessage, parseStopped, classifyPrompt, parseClassifier, answerPlan, composeAnswers, decisionLine, dialogId, hash, SUPPORTED_APPS } from "./asks.js";

const FILTERS = [["all", "All"], ["asks", "Asks"], ["agents", "Agents"], ["prs", "PRs"], ["tasks", "Tasks"], ["skills", "Skills"]];
const MAX_CLASSIFY_PER_MIN = 6;

function since(ms) {
  if (!ms) return "";
  const m = Math.floor(Math.max(0, Date.now() - ms) / 60_000);
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
}
const nudgeDir = (h) => `${h}/.local/state/skill-learning/nudges`;
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "space";

export default class Inbox extends View {
  init(_props, cx) {
    if (checking()) return;
    this.cx = cx;
    this.settings = normalizeSettings({});
    this.state = parseState("");
    this.runs = [];
    this.runsOn = null;
    this.approving = new Map(); // approval key (`approve-<run id>-<step id>`) -> { state: "sending" | "sent" | "failed", answer?, error?, at? } for the Approve and Reject buttons
    this.lastSel = shared("space-folders.machine");
    this.skills = []; // rows from the skills source (items.js skillItems)
    this.skillKeys = null; // null until the first read, so a restart does not toast old rows
    this.cards = new Map(); // key -> ask card
    this.sig = new Map(); // address -> "status:seq" already inspected
    // InputState.new cannot run in render or after an await: a pool is made here and lent to the cards (8 open asks at most).
    this.pool = Array.from({ length: 8 }, () => InputState.new({ placeholder: "Other answer" }));
    this.inputs = new Map(); // card key -> InputState lent from the pool
    this.classTimes = [];
    this.notified = null; // null until the first scan, so a restart does not toast everything again
    this.filter = "all";
    this.showSeen = false;
    this.error = null;
    cx.spawn(async (cx) => {
      this.bin = await this.locate();
      await this.loadFiles();
      await Promise.all([this.loadRuns(), this.loadSkills(), this.scan(cx)]);
      cx.notify();
    });
    cx.timer.every(400, (cx) => this.scan(cx)); // cheap: a terminal is only read when its status or seq changed
    cx.timer.every(15000, async (cx) => { await this.loadFiles(); cx.notify(); });
    cx.timer.every(30000, async (cx) => { await Promise.all([this.loadRuns(), this.loadSkills()]); cx.notify(); });
    cx.timer.every(60000, (cx) => cx.notify());
    cx.timer.every(1000, (cx) => this.autoSeen(cx));
    // The badge counts run while another side panel hides the Inbox, and the alert cards it draws follow agents.alerts.
    cx.timer.every(1000, (cx) => {
      const changed = this.publishCount();
      if (changed) cx.notify();
    });
    // Tasks republishes `tasks.runs` the moment a run ends (its folder watch); pick it up now instead of at the 30 s poll.
    cx.timer.every(1000, async (cx) => {
      const at = shared("tasks.runs")?.at ?? null;
      if (at === this.runsAt) return;
      this.runsAt = at;
      if (at === null) return;
      await this.loadRuns();
      cx.notify();
    });
  }

  // inbox.count = {needsYou, alerts}: shared only when it changed. True when it or the alert cards changed.
  publishCount(items = this.items()) {
    const cards = this.alertCards();
    const counts = inboxCounts({ items, alerts: cards, profile: this.activeProfile() });
    this.counts = counts;
    const key = JSON.stringify([counts, cards]);
    const changed = key !== this.countKey;
    this.countKey = key;
    const countJson = JSON.stringify(counts);
    if (countJson !== this.countJson) {
      this.countJson = countJson;
      setShared("inbox.count", counts);
    }
    return changed;
  }

  // The cards dg-agents publishes: every undismissed alert, uncapped.
  alertCards() {
    const cards = shared("agents.alerts")?.cards;
    return Array.isArray(cards) ? cards : [];
  }

  // The runtime has no setTimeout: waits go through the view's timer.
  sleep(ms) { return new Promise((r) => this.cx.timer.after(ms, () => r())); }

  get dir() { return `${appHome()}/data/inbox`; }

  async locate() {
    try { if ((await exec("herdr-tasks", ["version"])).code === 0) return "herdr-tasks"; } catch {}
    return `${home()}/.local/bin/herdr-tasks`;
  }

  // ---- files ----

  async loadFiles() {
    try {
      this.settings = normalizeSettings(JSON.parse((await readTextFile(`${this.dir}/settings.json`).catch(() => "")) || "{}"));
    } catch { this.settings = normalizeSettings({}); }
    // The state is read once: after that memory is the truth and the file only follows it (a reload could undo a mark
    // whose write failed). The file is not watched, so a second Herdr window would not see these marks live.
    if (this.stateLoaded) return;
    this.stateLoaded = true;
    const text = await readTextFile(`${this.dir}/state.json`).catch(() => null);
    this.state = pruneState(parseState(text ?? ""), Date.now(), this.settings.retentionDays);
  }

  saveState() {
    this.saveTask?.cancel();
    this.saveTask = this.cx.timer.after(300, async () => {
      try {
        await fs.mkdir(this.dir, { recursive: true });
        const file = `${this.dir}/state.json`;
        // Expected = what is on disk right now (null while absent), so the write is never stale.
        await writeTextFile(file, serializeState(this.state), await readTextFile(file).catch(() => null));
        this.error = null;
      } catch (e) {
        this.error = `Could not save the Inbox state: ${String(e?.message ?? e)}`;
      }
    });
  }

  async logDecision(entry) {
    if (!this.settings.asks.decisionsLog) return;
    try {
      const dir = `${this.dir}/decisions`;
      await fs.mkdir(dir, { recursive: true });
      const file = `${dir}/${slug(entry.space)}.md`;
      const prev = await readTextFile(file).catch(() => "");
      await writeTextFile(file, (prev || `# Decisions: ${entry.space}\n\n`) + decisionLine(entry), prev);
    } catch (e) { this.error = `Could not write the decisions log: ${String(e?.message ?? e)}`; }
  }

  // Tasks publishes its runs as `tasks.runs` after each read; use that when it is fresh and from this machine. Writes pass `own` and always poll.
  async loadRuns({ own = false } = {}) {
    if (!this.settings.sources.tasks) { this.runs = []; return; }
    try {
      const on = onOf(shared("space-folders.machine"));
      const fromShared = own ? null : runsFromShared(shared("tasks.runs"), on, Date.now());
      if (fromShared) {
        this.runsOn = on;
        this.runs = fromShared.runs;
        this.taskFolder = fromShared.taskFolder;
        this.taskIds = fromShared.taskIds;
        pruneMarks(this.runs, this.approving);
        return;
      }
      const run = (args) => (on ? tasksOn(exec, on, args) : exec(this.bin, args));
      const [r, ls] = await Promise.all([run(["history", "--limit", "100"]), run(["ls"]).catch(() => null)]);
      this.runsOn = on;
      if (r.code === 0) this.runs = JSON.parse(r.stdout);
      // An approval mark is forgotten once its run no longer waits (items.js `pruneMarks`).
      pruneMarks(this.runs, this.approving);
      try { const tl = JSON.parse(ls?.stdout || "{}").tasks; this.taskFolder = new Map((tl ?? []).map((t) => [t.id, t.folder])); this.taskIds = Array.isArray(tl) ? new Set(tl.map((t) => t.id)) : null; } catch { this.taskFolder = new Map(); this.taskIds = null; }
    } catch { this.runs = []; }
  }

  // Nudge markers and the maintenance log written by the skill hooks (dotfiles). Read only; a missing file is just no rows.
  async loadSkills() {
    if (!this.settings.sources.skills) { this.skills = []; this.skillKeys = null; return; }
    try {
      const on = onOf(shared("space-folders.machine"));
      let dir, log, markers;
      if (on) {
        dir = (await sh(exec, on, 'readlink -f "$HOME/.claude/skills"')).stdout.trim();
        log = dir ? await readTextFile(`${dir}/.maintenance.log`, { on }).catch(() => "") : "";
        const out = await sh(exec, on, 'd="$HOME/.local/state/skill-learning/nudges"; for f in "$d"/*.json; do [ -f "$f" ] && { printf "\\036"; cat -- "$f"; }; done').catch(() => null);
        markers = (out?.code === 0 ? out.stdout.split("\x1e") : []).filter((x) => x.trim()).map((x) => parseMarker(x)).filter(Boolean);
      } else {
        dir = (await exec("readlink", ["-f", `${home()}/.claude/skills`])).stdout.trim();
        log = dir ? await readTextFile(`${dir}/.maintenance.log`).catch(() => "") : "";
        const nudges = nudgeDir(home());
        const ls = await exec("ls", ["-1", nudges]).catch(() => null);
        const files = ls?.code === 0 ? ls.stdout.split("\n").filter((f) => f.endsWith(".json")) : [];
        markers = (await Promise.all(files.map(async (f) => parseMarker((await readTextFile(`${nudges}/${f}`).catch(() => "")) ?? "")))).filter(Boolean);
      }
      this.skills = skillItems({ markers, log: parseMaintenanceLog(log ?? ""), now: Date.now(), retentionDays: this.settings.retentionDays });
    } catch { this.skills = []; }
    if (this.settings.notify !== "off") {
      for (const i of newSkillItems(this.skillKeys, this.skills, this.settings.notify)) notify({ title: `${i.kind}: ${i.title}`, body: String(i.body).slice(0, 160), level: "info" });
    }
    this.skillKeys = new Set(this.skills.map((i) => i.key));
  }

  // ---- scanning agents for asks ----

  async scan(cx) {
    if (this.scanning || !this.settings) return;
    this.scanning = true;
    this.scanCx = cx; // the timer's context, valid after an await: a detached classification repaints through it
    // redraw only when something changed: every redraw repaints the whole window
    let changed = false;
    try {
      const list = agents();
      const byAddr = new Map(list.map((a) => [a.address, a]));
      // A card goes when its agent moved on (answered here, in the terminal, or closed).
      for (const [key, c] of this.cards) {
        const a = byAddr.get(c.address);
        const stillWaiting = a && (c.mode === "dialog" ? a.status === "blocked" : a.status === "done" || a.status === "idle");
        if (!stillWaiting && c.state !== "sending") { this.cards.delete(key); this.release(key); changed = true; }
      }
      if (this.settings.asks.enabled && this.settings.sources.asks) {
        for (const a of list) {
          if (!(a.status === "blocked" || a.status === "done") || !SUPPORTED_APPS.includes(a.app ?? "")) continue;
          const sig = `${a.status}:${a.seq}`;
          if (this.sig.get(a.address) === sig) continue;
          this.sig.set(a.address, sig);
          await this.inspect(a);
          changed = true;
        }
      }
      this.announce();
    } catch (e) { this.error = String(e?.message ?? e); changed = true; }
    finally { this.scanning = false; if (changed) cx.notify(); }
  }

  release(key) {
    const input = this.inputs.get(key);
    if (!input) return;
    this.inputs.delete(key);
    input.set_value("");
    this.pool.push(input);
  }

  inputFor(key) {
    let input = this.inputs.get(key);
    if (!input && this.pool.length) { input = this.pool.pop(); this.inputs.set(key, input); }
    return input ?? null;
  }

  async readScreen(address) {
    const r = await hc(["read", address]);
    return r.code === 0 ? r.stdout : "";
  }

  cardBase(a) {
    return { profile: profileOf({ id: a.space }, shared("space-folders")), address: a.address, title: `${a.space_name} · ${a.tab_name}`, space: a.space_name, agent: a.app ?? "agent", spaceId: a.space, state: "open", at: Date.now() };
  }

  // The card of the dialog on an agent's screen. The scan and the fast path after an answer both come here.
  putDialog(a, d) {
    const id = dialogId(d);
    const key = `ask-${a.address}-${id}`;
    const card = { ...this.cardBase(a), key, dialog: id, mode: "dialog", nav: /antigravity|agy/i.test(a.app ?? "") ? "arrows" : "number",
      kind: d.multi || d.step ? "QUESTIONS" : d.kind, question: d.question, context: d.context, options: d.options, multi: d.multi,
      step: d.step, tabs: d.tabs, set: Boolean(d.multi || d.step?.total > 1), checkbox: d.checkbox,
      picks: d.options.filter((o) => o.checked).map((o) => o.n) };
    for (const [k, c] of this.cards) if (c.address === a.address && c.state === "open" && k !== key) { this.cards.delete(k); this.release(k); }
    const prev = this.cards.get(key);
    if (prev?.state === "sending") return;
    // The same dialog read again keeps when it appeared (a dismissal made since still hides it) and boxes ticked on the card.
    this.cards.set(key, prev ? { ...card, at: prev.at, picks: prev.touched ? prev.picks : card.picks, touched: prev.touched } : card);
  }

  async inspect(a) {
    const screen = await this.readScreen(a.address);
    if (!screen) return;
    if (a.status === "blocked") {
      const d = parseDialog(screen);
      if (d) this.putDialog(a, d);
      else for (const [k, c] of this.cards) if (c.address === a.address && c.state === "open") { this.cards.delete(k); this.release(k); }
      return;
    }
    const base = this.cardBase(a);
    for (const [k, c] of this.cards) if (c.address === a.address && c.state === "open") { this.cards.delete(k); this.release(k); }
    const stopped = parseStopped(screen);
    if (stopped) {
      const key = `ask-${a.address}-stop-${hash(stopped.error)}`;
      this.cards.set(key, { ...base, key, mode: "stopped", kind: "STOPPED", question: stopped.error, loggedOut: stopped.loggedOut, options: [] });
      return;
    }
    if (!this.settings.asks.plainText) return;
    const msg = lastMessage(screen);
    if (!msg || !/[?？]|\b(should|which|prefer|want me|let me know|confirm)\b/i.test(msg)) return; // cheap gate before spending a model call
    const h = hash(msg);
    if (this.state.classified[h]) { const cached = this.classified?.get(h); if (cached) this.addTextCard(base, h, cached); return; }
    const now = Date.now();
    if (now - (this.classifyFailed?.get(h) ?? 0) < 300_000) return; // a failed call is retried after 5 min, not every scan
    this.classTimes = this.classTimes.filter((t) => now - t < 60_000);
    if (this.classTimes.length >= MAX_CLASSIFY_PER_MIN) return; // over the cap: left unmarked, so a later scan classifies it
    this.classTimes.push(now);
    this.state.classified[h] = Date.now();
    this.saveState();
    // Not awaited: a classification takes up to 70 s and must not hold the scan of every other agent.
    this.classifying ??= new Set();
    if (this.classifying.has(h)) return;
    this.classifying.add(h);
    this.classify(a, msg).then((res) => {
      if (!res) { // the call failed (rate limit, network, bad JSON): not "no question", so forget it and retry later
        delete this.state.classified[h];
        this.saveState();
        (this.classifyFailed ??= new Map()).set(h, Date.now());
        return;
      }
      this.classified ??= new Map();
      this.classified.set(h, res);
      this.addTextCard(base, h, res);
      this.scanCx?.notify();
    }).catch(() => {}).finally(() => this.classifying.delete(h));
  }

  addTextCard(base, h, res) {
    if (!res?.waiting) return;
    const key = `ask-${base.address}-q-${h}`;
    this.cards.set(key, { ...base, key, mode: "text", kind: res.questions.length > 1 ? "QUESTIONS" : "QUESTION", question: res.questions.map((q) => q.text).join("\n"), questions: res.questions, drafts: [], openQ: 0, options: [] });
  }

  // The classifier runs through `herdr-tasks ask`: the agent and model come from Inbox settings, per space profile.
  async classify(a, message) {
    const pid = profileOf({ id: a.space }, shared("space-folders"));
    const c = classifierFor(this.settings, pid);
    const file = `${this.dir}/tmp-${hash(message)}-${Math.random().toString(36).slice(2, 8)}.txt`; // two classifications of one message must not share (and delete) a file
    try {
      await fs.mkdir(this.dir, { recursive: true });
      await writeTextFile(file, classifyPrompt(message), null).catch(async () => { await exec("rm", ["-f", file]); await writeTextFile(file, classifyPrompt(message), null); });
      const r = await exec(this.bin, ["ask", "--agent", c.agent, ...(c.model ? ["--model", c.model] : []), ...(c.effort ? ["--effort", c.effort] : []), "--prompt-file", file, "--timeout", "60"], { timeout: 70_000 });
      if (r.code !== 0) { this.classifierNote = `Plain-text detection failed (${c.agent}): ${(r.stderr || r.stdout).trim().slice(-160)}`; return null; }
      this.classifierNote = null;
      return parseClassifier(JSON.parse(r.stdout).answer);
    } catch (e) {
      this.classifierNote = `Plain-text detection is off: ${String(e?.message ?? e).slice(0, 160)}`;
      return null;
    } finally { exec("rm", ["-f", file]).catch(() => {}); }
  }

  // One toast when an agent starts asking, not one per question: the next card of a set (or a Back/Next move) comes
  // while the agent already had a card, so it is quiet. A gap of a few seconds without a card starts a new request.
  announce() {
    const cur = new Set([...this.cards.keys()]);
    const now = Date.now();
    this.asking ??= new Map(); // address -> last time it had a card
    const wasAsking = (addr) => now - (this.asking.get(addr) ?? 0) < 5000;
    if (this.notified !== null && this.settings.notify !== "off") {
      const profile = this.activeProfile();
      for (const [k, c] of this.cards) {
        if (!this.notified.has(k) && !wasAsking(c.address) && inProfile(c, profile)) notify({ title: `${c.kind}: ${c.title}`, body: c.question.slice(0, 160), level: c.kind === "STOPPED" ? "warning" : "info" });
      }
    }
    for (const c of this.cards.values()) this.asking.set(c.address, now);
    this.notified = cur;
  }

  // ---- answering ----

  // Called from a click: the click's `cx` dies at the first `await`, so the work runs in a task with its own context.
  answer(card, answer, cx) {
    if (card.state === "sending") return;
    card.state = "sending"; // a previous error stays on the card until this try ends, so a Retry moves nothing
    card.lastAnswer = answer;
    cx.notify();
    cx.spawn((cx) => this.deliver(card, answer, cx));
  }

  async deliver(card, answer, cx) {
    const plan = answerPlan(card, answer);
    try {
      if (plan.keys) await this.must(await hc(["keys", card.address, ...plan.keys]));
      if (plan.then) { await this.sleep(500); await this.must(await hc(["send", "--force", card.address, plan.then.send])); }
      if (plan.send) await this.must(await hc(["send", card.address, plan.send]));
      // Back/Next on the first/last question changes nothing: the card simply comes back, no error.
      const res = await this.delivered(card, plan, answer.nav ? 1500 : 8000);
      if (!res && answer.nav) { card.state = "open"; cx.notify(); return; }
      if (!res) { card.state = "failed"; card.error = "Not delivered: the agent did not react."; cx.notify(); return; }
      this.cards.delete(card.key);
      this.release(card.key);
      // The read that saw the next dialog makes its card now, without waiting for the scan.
      if (res.next) this.putDialog(res.next.a, res.next.d);
    } catch (e) {
      card.state = "failed";
      card.error = String(e?.message ?? e).slice(0, 200);
      cx.notify();
      return;
    }
    // A set of questions keeps the agent blocked with the same status and seq: forget the signature so the next scan
    // reads the screen again too (it fixes a card made from a half-drawn screen).
    this.sig.delete(card.address);
    if (answer.nav) { cx.notify(); return; } // a move is not an answer
    const text = answer.text ?? (answer.checked ? card.options.filter((o) => answer.checked.includes(o.n)).map((o) => o.label).join(", ") : null)
      ?? card.options.find((o) => o.n === answer.option)?.label ?? String(answer.option);
    const entry = { at: Date.now(), agent: card.agent, space: card.space, question: card.question, answer: text };
    this.state.answered = [...this.state.answered, entry].slice(-100);
    this.saveState();
    this.logDecision(entry);
    cx.notify();
  }

  async must(r) { if (r.code !== 0) throw new Error((r.stderr || r.stdout || "terminal command failed").trim()); }

  // ---- approving or rejecting a task run ----

  // Approve continues a run that waits at an approval step, on the machine its history was read from (as `seenRun` does).
  approve(item, cx) {
    const d = item.data;
    this.decide(item, ["run", d.task, "--from", d.stepId, "--retry-of", d.runId, "--approve"], "Approved", cx);
  }

  // Reject ends it there (`herdr-tasks reject`): the run becomes "cancelled" and the steps after the approval do not run.
  reject(item, cx) {
    const d = item.data;
    this.decide(item, ["reject", d.runId, "--step", d.stepId], "Rejected", cx);
  }

  // One CLI call for Approve or Reject. Approve's CLI detaches, so the history can still say "waiting" for a moment:
  // a fresh "sent" mark hides the card (see items()). `answer` goes to ANSWERED and names the busy button.
  decide(item, args, answer, cx) {
    const d = item.data;
    if (!d.stepId || this.approving.get(item.key)?.state === "sending") return;
    this.approving.set(item.key, { state: "sending", answer });
    cx.notify();
    cx.spawn(async (cx) => {
      try {
        await this.must(this.runsOn ? await tasksOn(exec, this.runsOn, args) : await exec(this.bin, args));
        this.approving.set(item.key, { state: "sent", at: Date.now() });
        this.state.answered = [...this.state.answered, { at: Date.now(), agent: "herdr-tasks", space: d.name, question: d.message ?? "Approval", answer }].slice(-100);
        this.saveState();
        setShared("tasks.poke", Date.now()); // the Tasks panel re-reads the history now instead of at its next 30 s refresh
        cx.notify();
        // Only Approve waits: its CLI detaches, so the history can still say "waiting". Reject writes the history before it returns.
        if (answer !== "Rejected") await this.sleep(1500);
      } catch (e) {
        this.approving.set(item.key, { state: "failed", error: String(e?.message ?? e).slice(0, 200) });
      }
      await this.loadRuns({ own: true }); // a run approved or rejected elsewhere no longer waits: its card goes
      cx.notify();
    });
  }

  // Delivered when the agent reacts: a dialog is left, another dialog shows (the next question of a set), or a message
  // starts a turn. Returns false, or `{ next }` with the dialog now on screen (null if none). Checked every ~120 ms so
  // the next card follows the click closely. Codex-style drops are retried once: press Enter when the text sits in the
  // input box, else send it again.
  async delivered(card, plan, ms = 8000) {
    const keysOnly = plan.keys && !plan.then && !plan.send;
    const reacted = async (ms) => {
      for (let waited = 0; waited < ms; waited += 120) {
        await this.sleep(120);
        const a = agents().find((x) => x.address === card.address);
        if (!a) return { next: null }; // closed: nothing left to answer
        if (keysOnly) {
          if (a.status !== "blocked") return { next: null };
          const d = parseDialog(await this.readScreen(card.address));
          if (dialogId(d) !== card.dialog) return { next: d ? { a, d } : null };
        } else if (a.status === "working") return { next: null };
      }
      return false;
    };
    const first = await reacted(ms);
    if (first) return first;
    const text = plan.send ?? plan.then?.send;
    if (!text) return false;
    const screen = await this.readScreen(card.address);
    if (screen.split("\n").slice(-8).join("\n").includes(text.slice(0, 20))) await hc(["keys", card.address, "enter"]);
    else await hc(["send", card.address, text]);
    return reacted(6000);
  }

  // The Inbox is on screen when the side bar shows it and is not collapsed (a page covers only the main area).
  visible() {
    const nav = shared("nav.view");
    return nav?.side === "inbox" && !nav?.collapsed;
  }

  // Informational rows (see autoSeenItems) are marked seen after the Inbox has been open for `autoSeenSeconds`.
  seenRun(id) { return this.runsOn ? tasksOn(exec, this.runsOn, ["seen", id]) : exec(this.bin, ["seen", id]); }

  autoSeen(cx) {
    const sel = shared("space-folders.machine");
    if (sel !== this.lastSel) {
      this.lastSel = sel;
      this.runs = []; this.skills = []; this.skillKeys = null; // no toasts for the other machine's old items
      Promise.all([this.loadRuns(), this.loadSkills()]).then(() => cx.notify()).catch(() => {});
      cx.notify();
    }
    if (!this.settings?.autoSeen || !this.visible()) { this.openSince = null; return; }
    this.openSince ??= Date.now();
    if (Date.now() - this.openSince < (this.settings.autoSeenSeconds ?? 5) * 1000) return;
    const todo = autoSeenItems(this.items(), this.activeProfile(), { agentsTab: this.filter === "agents" });
    if (todo.length) this.markAllSeen(todo, cx);
  }

  // ---- row actions ----

  markSeen(item, cx) {
    this.state.seen = { ...this.state.seen, [item.key]: Date.now() };
    this.saveState();
    if (item.group === "prs") {
      const list = shared("forge.notifs");
      if (Array.isArray(list)) setShared("forge.notifs", list.map((n) => (n.id === item.data.id ? { ...n, read: true } : n)));
    } else if (item.group === "tasks") {
      cx.spawn(async (c) => { try { await this.seenRun(item.data.runId); await this.loadRuns({ own: true }); } catch { /* the row stays as it was */ } c.notify(); });
    }
    cx.notify();
  }

  dismiss(item, cx) {
    this.state.dismissed = { ...this.state.dismissed, [item.key]: Date.now() };
    this.saveState();
    cx.notify();
  }

  markAllSeen(items, cx) {
    const todo = items.filter((i) => !i.seen && i.group !== "asks");
    const now = Date.now();
    this.state.seen = { ...this.state.seen, ...Object.fromEntries(todo.map((i) => [i.key, now])) };
    this.saveState();
    const prIds = new Set(todo.filter((i) => i.group === "prs").map((i) => i.data.id));
    const list = shared("forge.notifs");
    if (prIds.size && Array.isArray(list)) setShared("forge.notifs", list.map((n) => (prIds.has(n.id) ? { ...n, read: true } : n)));
    // One call per run, never `--all`: it would also mark failures that were not in this batch as read in the Tasks panel.
    const runIds = todo.filter((i) => i.group === "tasks").map((i) => i.data.runId);
    if (runIds.length) cx.spawn(async (c) => { try { await Promise.all(runIds.map((id) => this.seenRun(id))); await this.loadRuns({ own: true }); } catch { /* the rows stay as they were */ } c.notify(); });
    cx.notify();
  }

  open(item) {
    if (item.group === "prs") {
      setShared("forge.focusPrKey", { key: item.data.prKey, seq: Date.now() });
      run("dg-nav.view:prs");
    } else if (item.group === "tasks") {
      run("dg-nav.view:tasks");
    } else if (item.group === "skills") {
      setShared("loadout.tab", { tab: "skills", section: "maintenance", seq: Date.now() });
      run("dg-nav.view:skills");
    } else if (item.data?.address) {
      run("agent.focus", { terminal: item.data.address });
    }
  }

  // ---- render ----

  activeProfile() { return shared("space-folders.profile") ?? null; }

  items() {
    const sf = shared("space-folders");
    const { agents: ag, asks, runs, notifs } = forMachine({ agents: agents(), asks: [...this.cards.values()], runs: withinRetention(withoutOrphanWaiting(this.runs, this.taskIds ?? null).filter((r) => !sentApproval(r, this.approving, Date.now())), Date.now(), this.settings.retentionDays), notifs: withinRetention(Array.isArray(shared("forge.notifs")) ? shared("forge.notifs") : [], Date.now(), this.settings.retentionDays) }, shared("space-folders.machine"));
    return buildItems({
      profileOfSpace: (id) => profileOf({ id }, sf),
      folderProfiles: (task) => profilesOfFolder(this.taskFolder?.get(task), spaces(), sf),
      agents: ag, notifs, runs, skills: this.skills,
      asks, settings: this.settings, state: this.state,
    });
  }

  render(cx) {
    const t = theme();
    if (!this.settings) return div();
    const all = this.items();
    // A source turned off in Settings has no chip; a filter left on it falls back to All.
    const chips = FILTERS.filter(([id]) => id === "all" || this.settings.sources[id] !== false);
    if (!chips.some(([id]) => id === this.filter)) this.filter = "all";
    const profile = this.activeProfile();
    this.publishCount(all);
    const needs = this.counts.needsYou;
    const cards = this.alertCards();
    const shown = rank(all, { filter: this.filter, showSeen: this.showSeen, profile });
    const elsewhere = hiddenElsewhere(all, profile);
    const unseen = all.filter((i) => inProfile(i, profile) && !i.seen && !i.dismissed && i.group !== "asks");

    const link = (id, label, fn) => div().id(id).text_size(11).cursor_pointer().text_color(t.dim).hover((s) => s.text_color(t.foreground)).on_click((_e, c) => fn(c)).child(label);
    const toneColor = (tone) => t[tone] ?? (tone === "error" ? t.ansi1 : tone === "done" ? t.ansi2 : t.muted);
    const kindIcon = (i) => i.kind === "DONE" ? WC + "circle-check.svg" : i.group === "prs" ? WC + "git-compare.svg" : i.group === "tasks" ? WC + "clock.svg" : i.group === "skills" ? WC + "layers.svg" : WC + "terminal.svg";

    const askCard = (i) => {
      const c = i.data;
      // While an answer is on its way every control of the card is off; nothing is added, so nothing moves.
      const busy = c.state === "sending";
      const col = v_flex().flex_1().min_w(0).gap(4);
      col.child(h_flex().gap(8).items_center()
        .child(div().flex_1().min_w(0).truncate().font_medium().child(i.title))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(since(c.at)))
        .child(iconButton(t, `${c.key}-term`, WC + "terminal.svg", "Open terminal", () => run("agent.focus", { terminal: c.address }), { disabled: busy }))
        .child(iconButton(t, `${c.key}-dismiss`, WC + "x.svg", "Dismiss", (x) => this.dismiss(i, x), { disabled: busy })));
      // Where this question sits in its set: Antigravity's "2/4", or Claude Code's tabs with ✔ on the answered ones.
      col.child(h_flex().gap(8).flex_wrap().items_center().text_size(11).text_color(t.dim)
        .child(tag(t, i.kind, toneColor(i.tone)))
        .when(Boolean(c.step), (el) => el.child(div().child(`${c.step.n}/${c.step.total}`)))
        .children((c.tabs ?? []).map((tb) => div().text_color(tb.done ? t.ansi2 : t.dim).child(`${tb.done ? "✔" : "○"} ${tb.label}`))));
      col.child(div().text_size(12).text_color(t.foreground).child(c.question));
      if (c.context) col.child(div().text_size(11).text_color(t.dim).child(c.context));
      if (c.error) col.child(div().text_size(11.5).text_color(t.ansi1).child(c.error));
      if (c.mode === "dialog" && c.checkbox) {
        // Multi-select: ticking is local (instant, nothing sent); Confirm sends the boxes that differ, then moves on.
        col.child(v_flex().mt(2).gap(4).children(c.options.map((o) => button(t, `${c.key}-o${o.n}`, `${c.picks.includes(o.n) ? "☑" : "☐"}  ${o.label}${o.recommended ? "  ★" : ""}`,
          (x) => { c.touched = true; c.picks = c.picks.includes(o.n) ? c.picks.filter((n) => n !== o.n) : [...c.picks, o.n]; x.notify(); }, { wide: true, kind: "plain", off: busy }))));
        col.child(h_flex().mt(2).child(button(t, `${c.key}-confirm`, `Confirm (${c.picks.length})`, (x) => this.answer(c, { checked: c.picks }, x), { kind: "primary", off: busy })));
      } else if (c.mode === "dialog") {
        col.child(v_flex().mt(2).gap(4).children(c.options.map((o) => button(t, `${c.key}-o${o.n}`, `${o.n}. ${o.label}${o.recommended ? "  ★" : ""}`, (x) => this.answer(c, { option: o.n }, x), { wide: true, kind: o.recommended ? "primary" : "plain", off: busy }))));
      } else if (c.mode === "text") {
        c.questions.forEach((q, n) => {
          const openQ = c.openQ === n;
          col.child(v_flex().gap(3).child(
            h_flex().id(`${c.key}-q${n}`).gap(6).cursor_pointer().on_click((_e, x) => { if (busy) return; c.openQ = openQ ? -1 : n; x.notify(); })
              .child(div().text_size(11).text_color(t.dim).child(openQ ? "▾" : "▸"))
              .child(div().flex_1().text_size(12).text_color(t.foreground).child(c.questions.length > 1 ? `${n + 1}. ${q.text}` : q.text))
              .when(Boolean(c.drafts[n]), (el) => el.child(div().text_size(11).text_color(t.accent).child(`→ ${c.drafts[n]}`)))));
          if (openQ && q.options.length) col.child(h_flex().gap(5).flex_wrap().children(q.options.map((o, k) => button(t, `${c.key}-q${n}-o${k}`, o,
            (x) => { if (c.questions.length === 1) this.answer(c, { text: o }, x); else { c.drafts[n] = o; x.notify(); } }, { off: busy }))));
        });
      }
      {
        const input = this.inputFor(c.key);
        const sendText = (x) => {
          const typed = input ? input.value().trim() : "";
          const text = c.mode === "text" && c.questions.length > 1 ? composeAnswers(c.questions, c.drafts.map((d, n) => (n === c.openQ && typed ? typed : d))) : typed;
          if (text) this.answer(c, { text }, x);
        };
        col.child(h_flex().mt(2).gap(6).items_center()
          .child(input ? field(t).flex_1().min_w(0).when(busy, (el) => el.opacity(0.45))
            .child(Input.new(input).w_full().h_full().text_size(12).text_color(t.foreground)) : div().flex_1())
          .child(button(t, `${c.key}-send`, c.mode === "text" && c.questions.length > 1 ? `Send answers (${c.drafts.filter(Boolean).length}/${c.questions.length})` : "Send", sendText, { off: busy })));
      }
      col.child(h_flex().mt(2).gap(6).flex_wrap()
        .when(Boolean(c.set), (el) => el
          .child(button(t, `${c.key}-back`, "‹ Back", (x) => this.answer(c, { nav: "back" }, x), { off: busy }))
          .child(button(t, `${c.key}-next`, "Next ›", (x) => this.answer(c, { nav: "next" }, x), { off: busy })))
        .when(c.mode === "stopped" && !c.loggedOut, (el) => el.child(button(t, `${c.key}-continue`, "Continue", (x) => this.answer(c, { text: "continue" }, x), { kind: "primary", off: busy })))
        .when(Boolean(c.error), (el) => el.child(button(t, `${c.key}-retry`, "Retry", (x) => this.answer(c, c.lastAnswer, x), { kind: "primary", off: busy }))));
      return cardRow(t, i.key, { hover: false }).items_start().child(tile(t, WC + "terminal.svg", toneColor(i.tone))).child(col);
    };

    // A task run waiting at an approval step (items.js): Approve continues it, Reject ends it as cancelled; Dismiss only hides the card.
    const approvalCard = (i) => {
      const d = i.data;
      const a = this.approving.get(i.key);
      const busy = a?.state === "sending";
      const col = v_flex().flex_1().min_w(0).gap(4);
      col.child(h_flex().gap(8).items_center()
        .child(div().flex_1().min_w(0).truncate().font_medium().child(i.title))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(since(i.time)))
        .child(iconButton(t, `${i.key}-tasks`, WC + "clock.svg", "Open Tasks", () => run("dg-nav.view:tasks"), { disabled: busy }))
        .child(iconButton(t, `${i.key}-dismiss`, WC + "x.svg", "Dismiss", (x) => this.dismiss(i, x), { disabled: busy })));
      col.child(h_flex().gap(8).items_center().text_size(11).text_color(t.dim)
        .child(tag(t, i.kind, toneColor(i.tone)))
        .when(Boolean(d.stepId), (el) => el.child(div().child(`step ${d.stepId}`))));
      col.child(div().text_size(12).text_color(t.foreground).child(i.body));
      if (a?.error) col.child(div().text_size(11.5).text_color(t.ansi1).child(a.error));
      if (d.stepId) col.child(h_flex().mt(2).gap(6)
        .child(button(t, `${i.key}-approve`, busy && a.answer === "Approved" ? "Approving…" : "Approve", (x) => this.approve(i, x), { kind: "primary", off: busy }))
        .child(button(t, `${i.key}-reject`, busy && a.answer === "Rejected" ? "Rejecting…" : "Reject", (x) => this.reject(i, x), { off: busy })));
      return cardRow(t, i.key, { hover: false }).items_start().child(tile(t, WC + "clock.svg", toneColor(i.tone))).child(col);
    };

    const row = (i) => {
      if (i.kind === "APPROVE") return approvalCard(i);
      if (i.group === "asks") return askCard(i);
      return cardRow(t, i.key).items_start().cursor_pointer().on_click((_e, c) => { this.open(i); if (!i.seen) this.markSeen(i, c); }).opacity(i.seen ? 0.6 : 1)
        .child(tile(t, kindIcon(i), toneColor(i.tone)))
        .child(v_flex().flex_1().min_w(0).gap(3)
          .child(h_flex().gap(8).items_center()
            .child(div().flex_1().min_w(0).truncate().font_medium().child(i.title))
            .child(div().flex_none().text_size(11).text_color(t.dim).child(since(i.time))))
          .child(h_flex().gap(6).items_center().min_w(0)
            .child(tag(t, i.kind, toneColor(i.tone)))
            .when(Boolean(i.body), (el) => el.child(div().flex_1().min_w(0).text_size(12).text_color(t.muted).truncate().child(i.body)))))
        .child(v_flex().gap(2).flex_none()
          .when(!i.seen, (el) => el.child(iconButton(t, `${i.key}-seen`, WC + "check.svg", "Mark seen", (cx) => this.markSeen(i, cx))))
          .child(iconButton(t, `${i.key}-dismiss`, WC + "x.svg", "Dismiss", (cx) => this.dismiss(i, cx))));
    };

    // Alert cards from dg-agents: the first 3, then "+N more". The x asks dg-agents to dismiss (it owns the dismissals).
    const accent = (k) => (k === "usage" || k === "disk" ? t.ansi1 : k === "waiting" ? t.blocked : t.dim);
    const alertRows = !cards.length ? [] : [
      caption(t, "ALERTS", cards.length),
      ...cards.slice(0, 3).map((c) => h_flex().id(`al-${c.id}`).flex_none().mx(8).my(2).px(8).py(4).gap(6).rounded(6).items_center().border_l(2).border_color(accent(c.kind)).bg(t.raised ?? t.hover)
        .when(c.action?.go != null, (el) => el.cursor_pointer().hover((s) => s.bg(t.hover)).on_click(() => {
          if (c.action.terminal) run("agent.focus", { terminal: c.action.terminal });
          run(`dg-nav.view:${c.action.go}`);
        }))
        .child(v_flex().flex_1().min_w(0)
          .child(div().truncate().text_size(12).text_color(t.foreground).child(c.text))
          .child(div().truncate().text_size(10.5).text_color(t.dim).child(c.sub)))
        .child(div().id(`al-x-${c.id}`).flex_none().px(4).rounded(4).text_size(13).text_color(t.dim).cursor_pointer()
          .hover((s) => s.bg(t.hover).text_color(t.foreground))
          .tooltip("Dismiss")
          .on_click((_e, x) => { x.stop_propagation(); run(`dg-agents.dismiss-alert:${c.id}`); })
          .child("×"))),
      ...(cards.length > 3 ? [div().px(16).pb(2).text_size(10.5).text_color(t.dim).child(`+${cards.length - 3} more`)] : []),
    ];
    const body = SECTIONS.flatMap((name, s) => {
      const rows = shown.filter((i) => i.section === s);
      return rows.length ? [caption(t, name, rows.length), ...rows.map(row)] : [];
    });

    return panel(t).text_color(t.foreground).text_size(13)
      .child(header(t, {
        icon: "mods/dg-inbox/inbox.svg", title: "Inbox", subtitle: needs > 0 ? `${needs} need you` : "Nothing needs you",
        right: [
          iconButton(t, "show-seen", this.showSeen ? "mods/dg-inbox/eye.svg" : "mods/dg-inbox/eye-off.svg", this.showSeen ? "Hide seen" : "Show seen",
            (cx) => { this.showSeen = !this.showSeen; cx.notify(); }, { color: this.showSeen ? t.foreground : t.muted }),
          unseen.length > 0 ? iconButton(t, "seen-all", WC + "circle-check.svg", "Mark all seen", (cx) => this.markAllSeen(unseen, cx)) : null,
        ],
      }))
      .child(h_flex().flex_none().px(14).pt(10).pb(6)
        .child(segmented(t, "f", chips.map(([id, label]) => ({ value: id, label, count: rank(all, { filter: id, showSeen: this.showSeen, profile }).length })), this.filter, (v, cx) => { this.filter = v; cx.notify(); })))
      .when(elsewhere > 0, (el) => el.child(div().px(14).py(2).text_size(11).text_color(t.dim).child(`${elsewhere} more in other profiles`)))
      .when(Boolean(this.error), (el) => el.child(div().px(14).py(4).text_size(11.5).text_color(t.ansi1).child(this.error)))
      .when(Boolean(this.classifierNote), (el) => el.child(div().px(14).py(4).text_size(11.5).text_color(t.dim).child(this.classifierNote)))
      .child(div().flex_1().min_h(0).relative()
        .child(v_flex().id("inbox-scroll").size_full().overflow_y_scroll()
          .child(shown.length || alertRows.length ? v_flex().children([...alertRows, ...body]) : emptyState(t, { icon: "mods/dg-inbox/inbox.svg", title: "Nothing needs you", hint: "Agent questions, pull request alerts and task runs show up here." })))
        .child(Scrollbar.vertical("inbox-sb").absolute().inset_0()))
      // Answered stays pinned at the bottom, outside the scroll, so it does not move as cards come and go.
      .when(this.state.answered.length > 0, (el) => el.child(v_flex().flex_none().pb(8).border_t(1).border_color(t.border).bg(t.background)
        .child(caption(t, "ANSWERED", this.state.answered.length, { right: [link("clear-answered", "Clear", (c) => { this.state.answered = []; this.saveState(); c.notify(); })] }))
        .children(this.state.answered.slice(-4).reverse().map((a, n) => div().id(`ans-${n}-${a.at}`).px(14).py(2).text_size(11.5).text_color(t.muted).truncate().child(`${a.space} · ${a.answer}`)))));
  }
}
