// Pure OpenCode context-window fetcher and parser (no gpui-kit or herdr imports).

import { opencodeApiCmd } from "./opencode-usage.js";

export const opencodeContextCmd = (sessionID) =>
  opencodeApiCmd(`/api/experimental/session/${sessionID}/context/usage`);

// The terminal's OSC 7501 report carries the agent's session id (`id=ses_…`), which Herdr keeps
// as the record key too; both shapes are accepted so a core that names it either way still works.
// Ids are base62 after the prefix: anything else is not a session and never reaches a shell.
const SESSION_ID = /^ses_[A-Za-z0-9]+$/;

export function opencodeSessionOf(terminal) {
  if (!terminal || typeof terminal !== "object") return null;
  const report = terminal.report;
  if (report && typeof report === "object") {
    const id = typeof report.id === "string" && SESSION_ID.test(report.id) ? report.id : null;
    if (id) return id;
  }
  const records = terminal.records;
  if (!records || typeof records !== "object") return null;
  const ids = Object.keys(records).filter((k) => SESSION_ID.test(k));
  if (ids.length === 1) return ids[0];
  if (ids.length > 1) {
    // A long-lived TUI can have reported more than one session: the live one is the report's title.
    const title = report?.title ?? terminal.title;
    const byTitle = ids.find((k) => title && records[k]?.title === title);
    if (byTitle) return byTitle;
    return ids[ids.length - 1];
  }
  return null;
}

export function parseOpencodeContext(raw) {
  const d = JSON.parse(raw)?.data;
  if (!d) return null;
  const limit = Number(d.window?.limit ?? 0);
  const est = Number(d.estimatedTotal ?? 0);
  const used = est > 0 ? est : Number(d.window?.measured ?? 0);
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(used)) return null;
  const id = d.window?.model?.id;
  const variant = d.window?.model?.variant;
  return {
    model: id ? `${id}${variant ? ` · ${variant}` : ""}` : null,
    ctx_pct: Math.max(0, Math.min(100, Math.round((used / limit) * 100))),
    ctx_tokens: Math.max(0, used),
    ctx_size: limit,
  };
}

export async function fetchOpencodeContext(exec, sessionID, on) {
  if (!sessionID) return null;
  try {
    const res = await exec("sh", ["-c", opencodeContextCmd(sessionID)], on ? { timeout: 8000, on } : { timeout: 8000 });
    if (res.code === 127 || /not found|ENOENT|no such file/i.test(res.stderr ?? "")) return null;
    if (res.code !== 0) return null;
    return parseOpencodeContext(res.stdout);
  } catch {
    return null;
  }
}
