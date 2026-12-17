// Background shells/tasks of OpenCode and AGY, overlayed on their reported status.
// Pure helpers: no gpui-kit or herdr imports (tested in tests/shells.test.mjs).

export function classifyAgent(key, app) {
  if (key === "antigravity" || app === "antigravity" || app === "agy") return "agy";
  if (key === "opencode" || app === "opencode") return "opencode";
  return null;
}

// Kind from a `hc get <address> --json` terminal (or the hint from its program).
export function kindOfTerminal(info, hint = null) {
  const app = info?.status?.app ?? "";
  const agent = info?.agent ?? "";
  const fg = info?.foreground ?? {};
  const names = [fg.name, ...(Array.isArray(fg.argv) ? fg.argv : [])].map((s) => String(s ?? "").split("/").pop().toLowerCase());
  const byApp = classifyAgent("", app) ?? classifyAgent(agent, app);
  if (byApp) return byApp;
  if (names.includes("opencode")) return "opencode";
  if (names.includes("agy") || names.some((n) => n.includes("antigravity"))) return "agy";
  return hint;
}

const normDir = (p) => String(p ?? "").replace(/\/+$/, "") || "/";
const normTitle = (s) => String(s ?? "").replace(/^OC\s*\|\s*/i, "").replace(/\s+/g, " ").trim();

// `sqlite3 -json` rows: sessions that still have a running shell job.
export function parseOpencodeSessions(raw) {
  let rows;
  try { rows = JSON.parse(String(raw ?? "").trim() || "[]"); } catch { return null; }
  if (!Array.isArray(rows)) return null;
  return rows
    .map((r) => ({
      id: String(r?.id ?? ""),
      title: String(r?.title ?? ""),
      directory: String(r?.directory ?? ""),
      updated: Number(r?.updated ?? 0),
      shells: Number(r?.shells ?? 0),
    }))
    .filter((r) => r.id && r.shells > 0);
}

// `candidates`: [{address, title, cwd, sessionId}] (only non-working OpenCode terminals need it).
// A terminal matches by reported session id, then title + folder, then title alone, then a unique
// session in its folder. Returns {address: runningShellCount} for matches with shells.
export function matchOpencode(candidates, sessions) {
  const out = {};
  const list = Array.isArray(sessions) ? sessions : [];
  const dirCounts = new Map();
  for (const c of candidates ?? []) {
    const dir = normDir(c.cwd);
    dirCounts.set(dir, (dirCounts.get(dir) ?? 0) + 1);
  }
  for (const c of candidates ?? []) {
    const title = normTitle(c.title);
    const dir = normDir(c.cwd);
    let match = c.sessionId ? list.find((s) => s.id === c.sessionId) ?? null : null;
    if (!match && title) {
      const exact = list.filter((s) => normTitle(s.title) === title && normDir(s.directory) === dir);
      if (exact.length) match = exact.sort((a, b) => b.updated - a.updated)[0];
      else {
        const byTitle = list.filter((s) => normTitle(s.title) === title);
        if (byTitle.length === 1) match = byTitle[0];
      }
    }
    if (!match && dirCounts.get(dir) === 1) {
      const byDir = list.filter((s) => normDir(s.directory) === dir);
      if (byDir.length === 1) match = byDir[0];
    }
    if (match && match.shells > 0) out[c.address] = match.shells;
  }
  return out;
}

// Session id from the terminal's last OSC 7501 report/records (present while it is working).
export function opencodeSessionOf(info) {
  const SESSION_ID = /^ses_[A-Za-z0-9]+$/;
  if (!info || typeof info !== "object") return null;
  const report = info.status ?? info.report;
  const direct = report && typeof report.id === "string" && SESSION_ID.test(report.id) ? report.id : null;
  if (direct) return direct;
  const records = info.records;
  if (!records || typeof records !== "object") return null;
  const ids = Object.keys(records).filter((k) => SESSION_ID.test(k));
  if (ids.length === 1) return ids[0];
  if (ids.length > 1) {
    const title = normTitle(report?.title ?? info.title);
    const byTitle = ids.find((k) => normTitle(records[k]?.title) === title);
    if (byTitle) return byTitle;
    return ids[ids.length - 1];
  }
  return null;
}

function unquote(v) {
  if (typeof v !== "string") return v == null ? "" : String(v);
  const s = v.trim();
  if (s.length >= 2 && s.startsWith('"') && s.endsWith('"')) {
    try { return String(JSON.parse(s)); } catch { return s.slice(1, -1); }
  }
  return s;
}

const BACKGROUND_TASK_RE = /background task with task id: (\S+)/;
const TASKS_STOPPED_RE = /^\[Notice\] All your (?:subagents and )?background tasks have been stopped/;
const SYSTEM_MSG_TAG = "\n<SYSTEM_MESSAGE>\n";
const MESSAGE_ENVELOPE_RE = /^\[Message\] (?:timestamp=\S+ )?sender=(\S+) (?:priority=\S+ )?content=([\s\S]*)$/;

function stopFromMessage(sender, content) {
  return {
    all: sender === "system" && TASKS_STOPPED_RE.test(content),
    taskId: sender && content.startsWith(`Task id "${sender}" `) ? sender : "",
  };
}

function stopFromSystemStep(stepContent) {
  let body = stepContent;
  if (body.startsWith("The following is a <SYSTEM_MESSAGE>")) {
    const tag = body.indexOf(SYSTEM_MSG_TAG);
    if (tag >= 0) body = body.slice(tag + SYSTEM_MSG_TAG.length);
  }
  const m = MESSAGE_ENVELOPE_RE.exec(body);
  return m ? stopFromMessage(m[1], m[2]) : null;
}

// Running background `run_command` tasks in an AGY transcript (jsonl), as AGY's own activity
// logic tracks them, except daemon commands count too: a dev server is still something running.
// Ends: system message naming the task, a manage_task kill, or the all-stopped notice.
export function agyRunningTasks(text) {
  const lines = String(text ?? "").split("\n");
  const running = new Set();
  let calls = [];
  let plannerIndex = NaN;
  let results = 0;
  for (const line of lines) {
    if (!line) continue;
    let step;
    try { step = JSON.parse(line); } catch { continue; }
    if (!step || typeof step !== "object") continue;
    const content = typeof step.content === "string" ? step.content : "";
    if (step.type === "PLANNER_RESPONSE") {
      calls = Array.isArray(step.tool_calls) ? step.tool_calls : [];
      plannerIndex = step.step_index;
      results = 0;
    } else if (step.type === "GENERIC") {
      // An invalid call is logged ahead of its valid siblings, so pair a result with its call
      // by step index where the transcript has one.
      const byIndex = Number.isInteger(step.step_index) && Number.isInteger(plannerIndex);
      const call = calls[byIndex ? step.step_index - plannerIndex - 1 : results];
      results++;
      if (call?.name === "manage_task" && step.status === "DONE" && unquote(call.args?.Action) === "kill") {
        const killed = unquote(call.args?.TaskId);
        for (const id of running) {
          if (id === killed || id.endsWith(`/${killed}`)) running.delete(id);
        }
      }
      const id = step.status === "RUNNING" ? BACKGROUND_TASK_RE.exec(content)?.[1] : "";
      if (id && call?.name === "run_command") running.add(id);
    } else if (step.type === "SYSTEM_MESSAGE") {
      const stop = stopFromSystemStep(content);
      if (stop?.all) running.clear();
      if (stop?.taskId) running.delete(stop.taskId);
    }
  }
  return [...running];
}

// The conversation UUID an AGY process has open, from `lsof -p <pid> -Fn` (or /proc fallback) lines.
export function agyConversationFromLsof(output) {
  const re = /\/antigravity-cli\/conversations\/([0-9a-fA-F-]{36})\.db(?:-(?:wal|shm))?\s*$/;
  for (const line of String(output ?? "").split("\n")) {
    if (!line.startsWith("n")) continue;
    const m = re.exec(line.slice(1).trim());
    if (m) return m[1];
  }
  return null;
}

// A terminal with running background shells still counts as working even if its agent reports
// idle/done (or done while unfocused). Blocked stays blocked.
export function busyStatus(status, shells) {
  return shells > 0 && (status === "idle" || status === "done") ? "working" : status;
}
