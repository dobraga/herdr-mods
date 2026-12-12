// Live data of the dashboard cards and strip, pure (tested with bun): parsers of the screen, of git and of
// the shared keys other mods publish. main.js runs the reads and draws the result.

const RULE = /^[─━═]{10,}$/;
const BAD_BRANCH = new Set(["main", "master", "HEAD", "(detached)"]);
const BAD = new Set(["failed", "waiting", "running"]);

// The last line of an agent's screen above its input box: with two or more rule lines the screen is cut at
// the second last (the rule above the input box); else the whole screen. Empty gives "".
export function lastLine(screen, max = 160) {
  const lines = String(screen ?? "").replace(/\r\n/g, "\n").split("\n");
  const rules = [];
  lines.forEach((l, i) => { if (RULE.test(l.trim())) rules.push(i); });
  const cut = rules.length >= 2 ? lines.slice(0, rules[rules.length - 2]) : lines;
  let last = "";
  for (let i = cut.length - 1; i >= 0; i--) {
    const t = cut[i].trim();
    if (t && !RULE.test(t)) { last = t; break; }
  }
  return last.length > max ? last.slice(0, max - 1) + "…" : last;
}

// `git diff --shortstat` output to { files, add, del }; all 0 for empty output.
export function parseShortstat(stdout) {
  const s = String(stdout ?? "");
  const n = (re) => Number(re.exec(s)?.[1] ?? 0);
  return { files: n(/(\d+) files? changed/), add: n(/(\d+) insertions?\(\+\)/), del: n(/(\d+) deletions?\(-\)/) };
}

const under = (cwd, dir) => typeof dir === "string" && dir !== "" && typeof cwd === "string" && (cwd === dir || cwd.startsWith(dir.endsWith("/") ? dir : dir + "/"));

// The PR of a branch: same source branch and a local checkout that is the folder or a parent of it. Null otherwise.
export function prFor(prs, branch, cwd) {
  if (!branch || BAD_BRANCH.has(branch) || !Array.isArray(prs)) return null;
  return prs.find((p) => p?.sourceBranch === branch && under(cwd, p.localPath)) ?? null;
}

// The forge state when it belongs to `machine` ('' = local); null for no state or another machine's.
export const forgeOf = (state, machine) => (!state || (state.machine ?? "") !== (machine ?? "") ? null : state);

// The latest run per task (runs newest first) from the shared `tasks.runs`; null when missing, malformed or stale.
export function taskCounts(value, now, maxAge = 90000) {
  if (!value || typeof value !== "object" || !Array.isArray(value.runs) || !Number.isFinite(value.at) || now - value.at > maxAge) return null;
  const seen = new Set();
  const counts = { failing: 0, waiting: 0, running: 0, rows: [] };
  for (const r of value.runs) {
    if (!r || seen.has(r.task)) continue;
    seen.add(r.task);
    if (!BAD.has(r.status)) continue;
    if (r.status === "failed") counts.failing++;
    else if (r.status === "waiting") counts.waiting++;
    else counts.running++;
    if (counts.rows.length < 5) counts.rows.push({ task: r.task, name: r.name ?? r.task, status: r.status, started: r.started });
  }
  return counts;
}

// Claude's 5h and 7d utilization from `usage.data`; null when missing, older than 10 minutes or of another machine.
export function usageOf(data, now, machine) {
  if (!data || typeof data !== "object") return null;
  if (!Number.isFinite(data.updatedAt) || now - data.updatedAt > 600000) return null;
  if ((data.machine ?? "") !== (machine ?? "")) return null;
  const fiveHour = data.claude?.fiveHour?.utilization;
  const sevenDay = data.claude?.sevenDay?.utilization;
  return { fiveHour: Number.isFinite(fiveHour) ? fiveHour : null, sevenDay: Number.isFinite(sevenDay) ? sevenDay : null };
}

// The PRs that need the person, by the predicate of dg-status-bar's pr-attention.js.
export function prRows(forgeState, max = 5) {
  if (!Array.isArray(forgeState?.prs)) return [];
  const out = [];
  for (const p of forgeState.prs) {
    const review = p?.isReviewRequested && !p?.isMine;
    const ci = p?.ciState === "failure";
    const changes = p?.reviewState === "changes_requested";
    if (!(review || ci || changes)) continue;
    out.push({ key: p.key, title: p.title ?? "", repoShort: p.repoShort ?? "", number: p.number, reason: review ? "review" : ci ? "failing CI" : "changes requested" });
    if (out.length >= max) break;
  }
  return out;
}

const num = (v) => (Number.isFinite(v) ? v : null);

// The strip: agents per state, failing tasks, approvals, PRs, Inbox, usage. null where the source is missing.
export function summary({ agents, tasks, prs, inbox, usage, now }) {
  const list = Array.isArray(agents) ? agents : null;
  const count = (s) => (list ? list.filter((a) => a.status === s).length : null);
  const t = taskCounts(tasks, now);
  const u = usage ? [usage.fiveHour, usage.sevenDay].filter(Number.isFinite) : [];
  return {
    blocked: count("blocked"),
    waiting: count("done"),
    working: count("working"),
    idle: count("idle"),
    failing: t ? t.failing : null,
    approvals: t ? t.waiting : null,
    prs: num(prs?.attention),
    inbox: num(inbox?.needsYou),
    usage: u.length ? Math.max(...u) : null,
  };
}
