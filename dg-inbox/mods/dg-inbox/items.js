// The Inbox model: turns what the other mods already know into one ranked list. Pure (testable in Node); main.js only
// reads the sources and renders. Sources: agents (live), `forge.notifs` (workspace-status-usage), `herdr-tasks history`, ask cards (asks.js).

export const DEFAULT_SETTINGS = {
  classifier: { agent: "claude", model: "", effort: "" },
  // Per space profile (space-folders: personal, work...): { [profileId]: { agent, model, effort } }; missing = the default above.
  profiles: {},
  asks: { enabled: true, plainText: false, decisionsLog: true },
  sources: { agents: true, asks: true, prs: true, tasks: true, skills: true },
  notify: "asks",
  autoSeen: true,
  autoSeenSeconds: 5,
  retentionDays: 14,
};

const asObj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const bool = (v, d) => (typeof v === "boolean" ? v : d);
const str = (v, d) => (typeof v === "string" ? v.trim() : d);

export function normalizeSettings(raw) {
  const j = asObj(raw);
  const d = DEFAULT_SETTINGS;
  const days = Number(j.retentionDays);
  const pick = (c, dflt) => ({ agent: str(asObj(c).agent, dflt) || dflt, model: str(asObj(c).model, ""), effort: str(asObj(c).effort, "") });
  return {
    classifier: pick(j.classifier, d.classifier.agent),
    profiles: Object.fromEntries(Object.entries(asObj(j.profiles)).filter(([, c]) => str(asObj(c).agent, "")).map(([id, c]) => [id, pick(c, d.classifier.agent)])),
    asks: { enabled: bool(asObj(j.asks).enabled, d.asks.enabled), plainText: bool(asObj(j.asks).plainText, d.asks.plainText), decisionsLog: bool(asObj(j.asks).decisionsLog, d.asks.decisionsLog) },
    sources: Object.fromEntries(Object.keys(d.sources).map((k) => [k, bool(asObj(j.sources)[k], d.sources[k])])),
    notify: ["asks", "all", "off"].includes(j.notify) ? j.notify : d.notify,
    autoSeen: bool(j.autoSeen, d.autoSeen),
    autoSeenSeconds: [3, 5, 10, 20].includes(Number(j.autoSeenSeconds)) ? Number(j.autoSeenSeconds) : d.autoSeenSeconds,
    retentionDays: Number.isFinite(days) && days >= 1 && days <= 365 ? Math.round(days) : d.retentionDays,
  };
}

export const emptyState = () => ({ version: 1, seen: {}, dismissed: {}, answered: [], classified: {} });

export function parseState(text) {
  try {
    const j = JSON.parse(text);
    if (j && typeof j === "object") return { ...emptyState(), seen: asObj(j.seen), dismissed: asObj(j.dismissed), answered: Array.isArray(j.answered) ? j.answered : [], classified: asObj(j.classified) };
  } catch {}
  return emptyState();
}

export const serializeState = (s) => JSON.stringify(s, null, 2) + "\n";

/** Drops entries older than the retention window so the file does not grow for ever. */
export function pruneState(state, now, days) {
  const cutoff = now - days * 86_400_000;
  const keep = (m) => Object.fromEntries(Object.entries(m).filter(([, ts]) => Number(ts) >= cutoff));
  return { ...state, seen: keep(state.seen), dismissed: keep(state.dismissed), classified: keep(state.classified), answered: state.answered.filter((a) => Number(a.at) >= cutoff).slice(-100) };
}

/** The space profile a space belongs to (space-folders' shared state, read from the space's own machine entry), or null. */
export function profileOf(space, sf) {
  const sid = String(space?.id ?? "");
  if (space?.id == null) return null;
  const cut = sid.indexOf("/");
  const m = cut < 0 ? "" : sid.slice(0, cut), id = cut < 0 ? sid : sid.slice(cut + 1);
  const f = asObj(asObj(sf)[m]);
  const folder = asObj(f.of)[id];
  if (folder !== undefined) return (Array.isArray(f.list) ? f.list.find((x) => x.id === folder)?.profile : null) ?? null;
  return asObj(f.spaceProfiles)[id] ?? null;
}

/** Which agent/model reads the plain-text questions of a space: its profile's choice, else the default. */
export const classifierFor = (settings, profileId) => (profileId && settings.profiles?.[profileId]) || settings.classifier;

const within = (a, b) => a === b || a.startsWith(b.endsWith("/") ? b : `${b}/`);

/** The profiles of the spaces working in a task's folder (null when no space uses it: the row is then never hidden). */
export function profilesOfFolder(folder, spaces, sf) {
  if (!folder) return null;
  const near = (spaces ?? []).filter((s) => !s.machine && s.folder && (within(folder, s.folder) || within(s.folder, folder)));
  return near.length ? near.map((s) => profileOf(s, sf)) : null;
}

/** The step a waiting run stopped at, and the approval step's message, from the run's step records (null when it has none). */
export function waitingStep(run) {
  const s = (Array.isArray(run?.steps) ? run.steps : []).find((x) => x?.status === "waiting");
  return { stepId: typeof s?.id === "string" ? s.id : null, message: str(s?.message, "") || null };
}

const approvalKey = (r) => `approve-${r.run_id}-${waitingStep(r).stepId}`;

/** True while an Approve went through less than 60 s ago and the history has not caught up yet. */
export function sentApproval(run, marks, now) { const a = marks.get(approvalKey(run)); return run.status === "waiting" && a?.state === "sent" && now - a.at < 60_000; }

/** Drops the approval marks whose run no longer waits. */
export function pruneMarks(runs, marks) { const live = new Set(runs.filter((r) => r.status === "waiting").map(approvalKey)); for (const k of [...marks.keys()]) if (!live.has(k)) marks.delete(k); }

/** Drops rows (task runs, PR alerts) older than the retention window, except a run still waiting for approval: their seen/dismissed marks are pruned at the same age, so an old row would come back unread. */
export function withinRetention(rows, now, days) {
  const cutoff = now - days * 86_400_000;
  return rows.filter((r) => r.status === "waiting" || !(toMs(r.at) > 0 && toMs(r.at) < cutoff));
}

/** Drops waiting runs whose task no longer exists (deleted or renamed): nothing could ever approve them. `taskIds` null = unknown, keep all. */
export function withoutOrphanWaiting(runs, taskIds) {
  return taskIds ? runs.filter((r) => r.status !== "waiting" || taskIds.has(r.task)) : runs;
}

const toMs = (v) => (typeof v === "number" ? v : Date.parse(v) || 0);

// Sections as in cc-inbox: 0 needs you now, 1 review, 2 new for you.
export const SECTIONS = ["NEEDS YOU NOW", "REVIEW", "NEW FOR YOU"];

/**
 * Builds the rows. Every item is plain data (no closures): `{ key, group, section, kind, tone, title, body, time, data }`.
 * `asks` are cards already read from terminals (see asks.js); an agent that has a card is not listed a second time.
 */
export function buildItems({ agents = [], notifs = [], runs = [], asks = [], skills = [], settings, state, profileOfSpace = () => null, folderProfiles = () => null }) {
  const s = settings ?? DEFAULT_SETTINGS;
  const out = [];
  const asked = new Set(asks.map((a) => a.address));
  if (s.sources.asks) {
    for (const a of asks) out.push({ key: a.key, group: "asks", section: 0, kind: a.kind, tone: a.kind === "STOPPED" ? "error" : "blocked", title: a.title, body: a.question, time: a.at, profile: a.profile ?? null, data: a });
  }
  if (s.sources.agents) {
    for (const a of agents) {
      if (a.status === "blocked" && !asked.has(a.address)) {
        out.push({ key: `ag-${a.address}-${a.seq ?? 0}`, group: "agents", section: 0, kind: "AGENT", tone: "blocked", title: `${a.space_name} · ${a.tab_name}`, body: a.title || "Waiting for you", time: 0, profile: profileOfSpace(a.space), data: { address: a.address } });
      } else if (a.status === "done") {
        out.push({ key: `ag-${a.address}-${a.seq ?? 0}`, group: "agents", section: 1, kind: "DONE", tone: "done", title: `${a.space_name} · ${a.tab_name} finished`, body: a.title || "", time: 0, profile: profileOfSpace(a.space), data: { address: a.address } });
      }
    }
  }
  if (s.sources.prs) {
    for (const n of notifs) {
      out.push({ key: `pr-${n.id}`, group: "prs", section: n.level === "error" ? 0 : n.level === "warning" ? 1 : 2, kind: "PR", tone: n.level === "error" ? "error" : n.level === "warning" ? "blocked" : "accent", title: n.title, body: n.body, time: toMs(n.at), read: Boolean(n.read), profile: n.profile ?? null, data: { id: n.id, prKey: n.prKey } });
    }
  }
  if (s.sources.tasks) {
    for (const r of runs) {
      if (r.status === "running" || r.status === "skipped") continue;
      // A run waiting at an approval step is an ask: NEEDS YOU NOW until it is approved or dismissed, seen or not.
      if (r.status === "waiting") {
        const { stepId, message } = waitingStep(r);
        // Only the task's newest run counts: an earlier entry of the same task (history is newest first) supersedes this waiting one.
        // Not for event runs: each answers its own event, so a second one must not hide the first one's plan.
        if (!r.event && runs.slice(0, runs.indexOf(r)).some((x) => x.task === r.task)) continue;
        out.push({ key: `approve-${r.run_id}-${stepId}`, group: "asks", section: 0, kind: "APPROVE", tone: "blocked", title: r.name ?? r.task, body: message ?? "Waiting for approval", time: toMs(r.at), profiles: folderProfiles(r.task), data: { runId: r.run_id, task: r.task, name: r.name ?? r.task, stepId, message } });
        continue;
      }
      const bad = r.status === "failed" || r.status === "missed";
      // Alert steps the run passed (`level` info or warn): their messages join the row; a warn moves a finished run to REVIEW.
      const alerts = (r.steps ?? []).filter((x) => x.level && x.status === "done");
      const warn = alerts.some((x) => x.level === "warn");
      out.push({ key: `task-${r.run_id}`, group: "tasks", section: bad ? 0 : warn ? 1 : 2, kind: alerts.length ? (warn ? "WARN" : "INFO") : "TASK", tone: bad ? "error" : warn ? "blocked" : alerts.length ? "accent" : "done", title: `${r.name ?? r.task} ${r.status}`, body: [r.error || r.reason, ...alerts.map((x) => x.message)].filter(Boolean).join(" · "), time: toMs(r.at), read: Boolean(r.seen), profiles: folderProfiles(r.task), data: { runId: r.run_id, task: r.task, status: r.status, outputFile: r.output_file } });
    }
  }
  if (s.sources.skills) out.push(...skills);
  // An ask's key is its question, which an agent can ask again later: a dismissal hides only the card it was made on
  // (dismissed at or after the card appeared), never a later ask of the same question.
  const dismissed = (i) => { const at = state?.dismissed?.[i.key]; return Boolean(at) && (i.group !== "asks" || at >= i.time); };
  return out.map((i) => ({ ...i, seen: i.read || Boolean(state?.seen?.[i.key]), dismissed: dismissed(i) }));
}

/** With a profile selected, only its rows and the ones with no profile. A task run follows the spaces working in its folder (`profiles`); a folder no space uses is shown everywhere. */
export const inProfile = (i, profile) => !profile || (i.profiles ? i.profiles.includes(profile) : !i.profile || i.profile === profile);

/** Visible rows: dismissed are always hidden; seen ones only with `showSeen`; ordered by section, then newest first. */
export function rank(items, { filter = "all", showSeen = false, profile = null } = {}) {
  return items
    .filter((i) => inProfile(i, profile))
    .filter((i) => !i.dismissed && (showSeen || !i.seen || i.section === 0 && i.group === "asks"))
    .filter((i) => filter === "all" || i.group === filter)
    .sort((a, b) => a.section - b.section || b.time - a.time || a.key.localeCompare(b.key));
}

export const needsYouCount = (items, profile = null) => items.filter((i) => inProfile(i, profile) && !i.dismissed && i.section === 0 && (i.group === "asks" || !i.seen)).length;
/** Unseen rows that belong to another profile: shown as a hint, as the PR panel does. */
export const hiddenElsewhere = (items, profile) => (profile ? items.filter((i) => !inProfile(i, profile) && !i.dismissed && !i.seen).length : 0);

/**
 * Rows that do not depend on you (section 2: info notices, successful runs): marked seen on their own once the Inbox has been
 * on screen for a moment; with the Agents tab open, finished agents too (you are looking at them). Asks, failures, review requests and agents waiting on you are never touched.
 */
export const autoSeenItems = (items, profile = null, { agentsTab = false } = {}) =>
  items.filter((i) => inProfile(i, profile) && !i.dismissed && !i.seen && i.group !== "asks"
    && ((i.section === 2 && i.group !== "agents") || (agentsTab && i.group === "agents" && i.kind === "DONE")));

// ---- skills source (dg-skills' maintenance): nudge markers and ~/.claude/skills/.maintenance.log, read only ----

/** One nudge marker (`{v:1,tool,session,cwd,calls,corrections,why,at}`), or null when it is not one. */
export function parseMarker(text) {
  try {
    const j = JSON.parse(text);
    const at = Date.parse(j?.at);
    if (!j || typeof j !== "object" || !j.tool || !j.session || !Number.isFinite(at)) return null;
    return { tool: String(j.tool), session: String(j.session), cwd: str(j.cwd, ""), calls: Number(j.calls) || 0, corrections: Number(j.corrections) || 0, why: str(j.why, ""), at };
  } catch { return null; }
}

/** The JSONL maintenance log: valid lines only (`at` as ms, `event` a string), in file order. */
export function parseMaintenanceLog(text) {
  const out = [];
  for (const line of String(text ?? "").split("\n")) {
    try {
      const j = JSON.parse(line);
      const at = Date.parse(j?.at);
      if (j && typeof j === "object" && typeof j.event === "string" && Number.isFinite(at)) out.push({ ...j, at });
    } catch {}
  }
  return out;
}

const names = (v) => (Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : x?.name)).filter(Boolean) : []);
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
const base = (p) => String(p).replace(/\/+$/, "").split("/").pop() || String(p);

/** Rows for the Inbox, all in REVIEW, newest first by `time`. Anything older than `retentionDays` is left out; ids are unique. */
export function skillItems({ markers = [], log = [], now = Date.now(), retentionDays = 14 } = {}) {
  const cutoff = now - retentionDays * 86_400_000;
  const out = [];
  const seen = new Set();
  const add = (key, kind, title, body, time) => {
    if (time < cutoff || seen.has(key)) return;
    seen.add(key);
    out.push({ key, group: "skills", section: 1, kind, tone: "accent", title, body, time, data: { tab: "skills", section: "maintenance" } });
  };
  for (const m of markers) {
    add(`skill-${m.tool}:${m.session}:${m.at}`, "EVOLVE", `${m.cwd ? base(m.cwd) : "session"} · ${m.tool}`,
      `${plural(m.calls, "tool call")}, ${plural(m.corrections, "correction")} since the last review: run /skill-evolve`, m.at);
  }
  const lg = Array.isArray(log) ? log : [];
  let last = -1;
  lg.forEach((e, i) => { if (e?.event === "check") last = i; });
  lg.forEach((e, i) => {
    if (e?.event === "check") {
      if (i !== last) return;
      // names a later archive (auto or manual) or pin already dealt with leave the list
      const gone = new Set();
      for (const l of lg.slice(i + 1)) {
        if (l?.event === "archive") names(l.moved).forEach((n) => gone.add(n));
        else if (l?.event === "pin" && typeof l.name === "string") gone.add(l.name);
      }
      const due = names(e.archive_due).filter((n) => !gone.has(n));
      if (due.length) add(`skills-due-${e.at}`, "SKILLS", "Skills maintenance", `${plural(due.length, "skill")} ready to archive: ${due.join(", ")}`, e.at);
      const fail = Number(e.doctor_fail) || 0;
      if (fail > 0) add(`skills-doctor-${e.at}`, "SKILLS", "Skills maintenance", `Skill doctor: ${fail} failing`, e.at);
    } else if (e?.event === "archive" && e.auto === true) {
      const moved = names(e.moved);
      if (moved.length) add(`skills-auto-${e.at}`, "SKILLS", "Skills maintenance", `Auto-archived ${moved.join(", ")}. Restore: Skills > Archived, or \`skill_usage.py restore <id>\``, e.at);
    }
  });
  return out;
}

/** Rows to toast: none on the first scan (`prev` null, so a restart does not toast old rows), none when notify is off, else the keys not seen before. */
export const newSkillItems = (prev, items, notifyMode) => (prev === null || notifyMode === "off" ? [] : items.filter((i) => !prev.has(i.key)));

const addrMachine = (address) => { const a = String(address ?? ""), i = a.indexOf("/"); return i < 0 ? "" : a.slice(0, i); };

/** Keeps the sources of the chosen machine ("" = this computer); `sel` not a string means no filter. `runs` are already the chosen machine's; PR alerts carry their `machine` (missing = ""). */
export function forMachine({ agents = [], asks = [], runs = [], notifs = [] }, sel) {
  if (typeof sel !== "string") return { agents, asks, runs, notifs };
  const mine = (a) => addrMachine(a.address) === sel;
  return { agents: agents.filter(mine), asks: asks.filter(mine), runs, notifs: notifs.filter((n) => (n.machine ?? "") === sel) };
}
