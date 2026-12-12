// Pure logic for the Skills maintenance UI: parses `skill_usage.py` JSON (report, doctor, prune) and the maintenance log,
// matches scanned skill rows to report entries, and builds the view-models. No I/O; every parser tolerates bad input and never throws.

const asObj = (v) => (v && typeof v === "object" && !Array.isArray(v) ? v : {});
const asArr = (v) => (Array.isArray(v) ? v : []);
const str = (v, d = "") => (typeof v === "string" ? v : d);
const num = (v, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const tryJson = (t) => { try { return JSON.parse(t); } catch { return null; } };

export const STATES = ["active", "stale", "archive", "pinned", "scheduled"];
export const STATE_LABEL = { active: "active", stale: "stale", archive: "archive", pinned: "pinned", scheduled: "scheduled" };
export const REPORT_VERSION = 1;
export const LOG_KEEP = 200;

export const emptyReport = () => ({ ok: false, skillsDir: "", generatedAt: "", staleDays: 0, archiveDays: 0, autoArchive: false, skills: [], trash: [] });

/** Trigger-eval score from `report --evals` ({ precision, recall, cases, commit }), or null. */
function parseTrigger(t) {
  if (!t || typeof t !== "object" || typeof t.precision !== "number" || typeof t.recall !== "number") return null;
  return { precision: t.precision, recall: t.recall, cases: Math.max(0, num(t.cases)), commit: str(t.commit) };
}

export function triggerText(tr) {
  return tr ? `trigger p${tr.precision.toFixed(2)}/r${tr.recall.toFixed(2)}${tr.commit ? ` @${tr.commit}` : ""}` : "";
}

export function parseReport(text) {
  const j = typeof text === "string" ? tryJson(text) : text;
  if (!j || typeof j !== "object" || Array.isArray(j) || j.v !== REPORT_VERSION) return emptyReport();
  const skills = [];
  for (const s of asArr(j.skills)) {
    if (!s || typeof s.name !== "string" || !s.name) continue;
    skills.push({
      name: s.name,
      uses: Math.max(0, num(s.uses)),
      lastUsed: typeof s.last_used === "string" ? s.last_used : null,
      firstSeen: str(s.first_seen),
      ageDays: typeof s.age_days === "number" && Number.isFinite(s.age_days) ? s.age_days : null,
      state: STATES.includes(s.state) ? s.state : "active",
      trigger: parseTrigger(s.trigger),
    });
  }
  const trash = [];
  for (const t of asArr(j.trash)) {
    if (!t || typeof t.id !== "string" || !t.id) continue;
    trash.push({ id: t.id, name: str(t.name, t.id.split("/").pop()), archivedAt: str(t.archived_at) });
  }
  return {
    ok: true,
    skillsDir: str(j.skills_dir).replace(/\/+$/, ""),
    generatedAt: str(j.generated_at),
    staleDays: num(j.stale_days),
    archiveDays: num(j.archive_days),
    autoArchive: j.auto_archive === true,
    skills,
    trash,
  };
}

const STATUSES = ["pass", "warn", "fail"];

export function parseDoctor(text) {
  const j = typeof text === "string" ? tryJson(text) : text;
  const checks = [];
  for (const c of asArr(asObj(j).checks)) {
    if (!c || typeof c.id !== "string") continue;
    checks.push({ id: c.id, status: STATUSES.includes(c.status) ? c.status : "warn", detail: str(c.detail), fix: str(c.fix) });
  }
  return { checks };
}

export function parsePrune(text) {
  const j = asObj(typeof text === "string" ? tryJson(text) : text);
  const names = (a) => asArr(a).map((x) => (typeof x === "string" ? x : str(asObj(x).name))).filter(Boolean);
  return {
    candidates: names(j.candidates),
    moved: asArr(j.moved).filter((m) => m && typeof m.name === "string").map((m) => ({ name: m.name, id: str(m.id) })),
    skipped: asArr(j.skipped).filter((m) => m && typeof m.name === "string").map((m) => ({ name: m.name, why: str(m.why) })),
  };
}

const EVENTS = ["check", "archive", "restore", "pin", "unpin", "config"];

/** JSONL -> the last `keep` valid events, oldest first. Lines that are not JSON objects with a known `event` are skipped. */
export function parseLog(text, keep = LOG_KEEP) {
  const out = [];
  for (const line of str(text).split("\n")) {
    const l = line.trim();
    if (!l) continue;
    const j = tryJson(l);
    if (!j || typeof j !== "object" || Array.isArray(j) || !EVENTS.includes(j.event)) continue;
    out.push(j);
  }
  return keep > 0 ? out.slice(-keep) : [];
}

const logTime = (e) => {
  const t = Date.parse(e.at ?? e.ts ?? e.time ?? "");
  return Number.isFinite(t) ? t : null;
};

/** One short line per log event, for the expanded Maintenance section. */
export function logLine(e) {
  const names = (a) => asArr(a).map((x) => (typeof x === "string" ? x : x?.name)).filter(Boolean).join(", ");
  const at = str(e.at ?? e.ts ?? e.time).slice(0, 16).replace("T", " ");
  let what;
  switch (e.event) {
    case "check": what = `check: ${num(e.stale)} stale, ${asArr(e.archive_due).length || num(e.archive_due)} due, doctor fail ${num(e.doctor_fail)}`; break;
    case "archive": what = `${e.auto ? "auto-archived" : "archived"} ${names(e.moved) || str(e.name)}${e.reason ? ` (${e.reason})` : ""}`; break;
    case "restore": what = `restored ${str(e.name) || str(e.id)}`; break;
    case "pin": case "unpin": what = `${e.event} ${str(e.name)}`; break;
    default: what = `config ${str(e.key, "auto_archive")} ${e.value === undefined ? "" : String(e.value)}`.trim();
  }
  return at ? `${at}  ${what}` : what;
}

export function lastLines(events, n = 10) {
  return asArr(events).slice(-n).reverse().map(logLine);
}

/** Human age: "today", "yesterday", "3d ago", "5w ago", "4mo ago", "2y ago". null/NaN -> "never". */
export function ageLabel(iso, now = Date.now()) {
  const t = typeof iso === "number" ? iso : Date.parse(iso ?? "");
  if (!Number.isFinite(t)) return "never";
  const d = Math.floor((now - t) / 86400000);
  if (d < 1) return "today";
  if (d === 1) return "yesterday";
  if (d < 14) return `${d}d ago`;
  if (d < 60) return `${Math.floor(d / 7)}w ago`;
  if (d < 365) return `${Math.floor(d / 30)}mo ago`;
  return `${Math.floor(d / 365)}y ago`;
}

/** Age of the latest `check` log line: { at, label } ("never" when there is none). */
export function lastCheck(events, now = Date.now()) {
  let at = null;
  for (const e of asArr(events)) if (e?.event === "check") { const t = logTime(e); if (t != null && (at == null || t > at)) at = t; }
  return { at, label: at == null ? "never" : ageLabel(at, now) };
}

const basename = (p) => p.replace(/\/+$/, "").split("/").pop();
const dirname = (p) => p.replace(/\/+$/, "").split("/").slice(0, -1).join("/");

const BY_NAME = new WeakMap(); // report -> Map(name -> entry), built once per report instead of once per row

/** The report entry for a scanned skill row ({paths, links}), or null. A folder matches when it is <skills_dir>/<name>, directly,
 *  through <home>/.claude/skills or <home>/.gemini/skills (symlinks to skills_dir), or when a per-skill symlink points there. */
export function matchSkill(row, report, home = "") {
  if (!row || row.scope !== "global" || !report?.ok || !report.skillsDir) return null;
  let byName = BY_NAME.get(report);
  if (!byName) { byName = new Map(report.skills.map((s) => [s.name, s])); BY_NAME.set(report, byName); }
  const h = home.replace(/\/+$/, "");
  const roots = new Set([report.skillsDir]);
  if (h) { roots.add(`${h}/.claude/skills`); roots.add(`${h}/.gemini/skills`); }
  for (const p of asArr(row.paths)) {
    if (typeof p !== "string") continue;
    const e = byName.get(basename(p));
    if (e && roots.has(dirname(p))) return e;
  }
  for (const l of asArr(row.links)) {
    if (typeof l !== "string") continue;
    const e = byName.get(basename(l));
    if (e && dirname(l) === report.skillsDir) return e;
  }
  return null;
}

/** Badge for a report entry: { state, text, uses, last, tip }. */
export function badge(entry, now = Date.now()) {
  if (!entry) return null;
  const last = entry.lastUsed ? ageLabel(entry.lastUsed, now) : "never used";
  const uses = `${entry.uses} ${entry.uses === 1 ? "use" : "uses"}`;
  const trig = triggerText(entry.trigger);
  return { state: entry.state, text: STATE_LABEL[entry.state], uses, last, tip: `${uses} · ${entry.lastUsed ? `last used ${last}` : "never used"}${trig ? ` · ${trig}` : ""}` };
}

/** Button enablement for the details of a skill: Pin/Unpin and Archive (two-step confirm; `confirming` = name awaiting the 2nd click). */
export function actions(entry, confirming = null) {
  if (!entry) return null;
  const pinned = entry.state === "pinned";
  const scheduled = entry.state === "scheduled";
  const reason = pinned ? "unpin first" : scheduled ? "used by a scheduled task" : "";
  const armed = !reason && confirming === entry.name;
  return {
    pin: { label: pinned ? "Unpin" : "Pin", run: pinned ? "unpin" : "pin", enabled: true },
    archive: { label: armed ? "Confirm archive" : "Archive", enabled: !reason, reason, confirm: armed },
  };
}

/** Next confirm state after a click on Archive: first click arms, second returns the name to archive. */
export function archiveClick(entry, confirming) {
  const a = actions(entry, confirming);
  if (!a?.archive.enabled) return { confirming: null, run: null };
  return a.archive.confirm ? { confirming: null, run: entry.name } : { confirming: entry.name, run: null };
}

/** Doctor summary: worst status across checks ("pass" when all pass; "none" without data), plus rows. */
export function doctorView(doctor) {
  const checks = asArr(doctor?.checks);
  const counts = { pass: 0, warn: 0, fail: 0 };
  for (const c of checks) counts[c.status] = (counts[c.status] ?? 0) + 1;
  const dot = !checks.length ? "none" : counts.fail ? "fail" : counts.warn ? "warn" : "pass";
  const rows = checks.map((c) => ({ id: c.id, status: c.status, detail: c.detail, fix: c.status === "pass" ? "" : c.fix }));
  return { dot, counts, rows, text: !checks.length ? "doctor: no data" : counts.fail ? `${counts.fail} failing` : counts.warn ? `${counts.warn} warning${counts.warn > 1 ? "s" : ""}` : "all ok" };
}

/** Counts per state with filter keys; `filter` (a state or null) selects which rows a click shows. Total last. */
export function stateCounts(report) {
  const counts = Object.fromEntries(STATES.map((s) => [s, 0]));
  for (const s of asArr(report?.skills)) counts[s.state] = (counts[s.state] ?? 0) + 1;
  return STATES.map((s) => ({ key: s, label: STATE_LABEL[s], count: counts[s] }));
}

/** Row visibility for a state filter ("" or null = all). Rows without a report entry are hidden by any filter. */
export const passesFilter = (entry, filter) => !filter || entry?.state === filter;

/** ARCHIVED group: newest first, each with the id that `restore` takes. */
export function archivedRows(report, now = Date.now()) {
  return asArr(report?.trash)
    .slice()
    .sort((a, b) => b.id.localeCompare(a.id))
    .map((t) => ({ id: t.id, name: t.name, archivedAt: t.archivedAt, age: ageLabel(t.archivedAt, now), restoreId: t.id }));
}

/** Everything the Maintenance header and section need, in one call. Inputs may be null/undefined (neutral model). */
export function maintenanceView({ report, doctor, log, now = Date.now() } = {}) {
  const r = report?.ok === undefined ? emptyReport() : report;
  const events = asArr(log);
  const archived = archivedRows(r, now);
  const chk = lastCheck(events, now);
  return {
    available: !!r.ok,
    counts: stateCounts(r),
    lastCheck: chk,
    lastCheckText: `last weekly check: ${chk.label}`,
    autoArchive: r.autoArchive,
    autoArchiveText: `auto-archive ${r.autoArchive ? "on" : "off"}`,
    doctor: doctorView(doctor),
    archived: { title: `ARCHIVED (${archived.length})`, rows: archived },
    log: lastLines(events, 10),
  };
}

// Outcome of the consolidation run started at `sinceMs`, from `herdr-tasks history --json` records (newest first).
// Only runs whose `started` is at or after the click count; junk never throws.
export function consolidateOutcome(runs, sinceMs) {
  const since = typeof sinceMs === "number" && Number.isFinite(sinceMs) ? sinceMs : 0;
  const run = asArr(runs).find((r) => {
    const o = asObj(r);
    const t = Date.parse(str(o.started));
    return Number.isFinite(t) && t >= since;
  });
  if (!run) return { state: "none", bad: false, message: "Started; no run recorded yet: check Inbox > Tasks" };
  const status = str(run.status);
  if (status === "running") return { state: "running", bad: false, message: "Consolidation running (takes a few minutes); the proposal appears in Inbox > Tasks. Nothing is changed." };
  if (status === "done") return { state: "done", bad: false, message: "Consolidation proposal ready: Inbox > Tasks" };
  const tailLine = str(run.tail).split("\n").map((l) => l.trim()).filter(Boolean).pop() ?? "";
  const why = firstText(str(run.error)) || tailLine || (typeof run.exit_code === "number" ? `exit ${run.exit_code}` : status || "unknown");
  return { state: "failed", bad: true, message: `Consolidation failed: ${why}` };
}
const firstText = (s) => s.split("\n").map((l) => l.trim()).find(Boolean) ?? "";

/** Scanner totals for a skill by name ({loads, tokensEst, costEst}), or null when the ledger or the skill is missing. */
export function skillCost(ledger, name) {
  const s = ledger && typeof ledger === "object" && typeof name === "string" && Object.hasOwn(ledger.skills ?? {}, name) ? ledger.skills[name] : null;
  if (!s || typeof s !== "object" || !Number.isFinite(s.loads)) return null;
  const num = (v) => (Number.isFinite(v) ? v : null);
  return { loads: s.loads, tokensEst: num(s.tokensEst), costEst: num(s.costEst) };
}

/** "N loads (30d) · ~T tok · ~$C" for a skillCost() result; tokens and cost are left out when null (loads only). "" for null. */
export function costLine(entry) {
  if (!entry) return "";
  const tok = (n) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(Math.round(n)));
  const cost = (c) => (c > 0 && c < 0.01 ? "<$0.01" : `$${c.toFixed(2)}`);
  const parts = [`${entry.loads} ${entry.loads === 1 ? "load" : "loads"} (30d)`];
  if (entry.tokensEst != null) parts.push(`~${tok(entry.tokensEst)} tok`);
  if (entry.costEst != null) parts.push(`~${cost(entry.costEst)}`);
  return parts.join(" · ");
}
