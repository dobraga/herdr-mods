// Append-only JSONL run log (after herdr-automations' internal/history, MIT, see NOTICE.md). One line per change of a
// run; readers fold the lines of a run id into its latest state. Nothing is ever rewritten in place, so a crash can
// at worst lose the last line.

import { appendFileSync, closeSync, existsSync, fstatSync, openSync, readSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export type Status = "running" | "done" | "failed" | "skipped" | "missed" | "cancelled" | "waiting";
export type Trigger = "cron" | "catchup" | "manual" | "event";

export interface Run {
  run_id: string;
  task: string;
  name?: string;
  status: Status;
  trigger?: Trigger;
  /** The event that started the run (kept on a Retry, whatever its trigger). */
  event?: { id: string; source: string; kind?: string; title?: string };
  /** A waiting run closes unanswered after this time; null clears an earlier approval's. */
  expires_at?: string | null;
  started?: string;
  /** When this record was written (for a finished run, when it finished). */
  at: string;
  seconds?: number;
  exit_code?: number;
  error?: string;
  reason?: string;
  /** Seconds past its due time when it started (catch-up runs). */
  late_seconds?: number;
  /** Prompt runs in a new worktree: where, and on which branch. */
  worktree?: string;
  branch?: string;
  /** A Markdown file with the full input and output of this run (every run), for the file viewer. */
  output_file?: string;
  /** Last lines of output, for the detail view. */
  tail?: string;
  /** One entry per step. */
  steps?: { id: string; status: string; exit_code?: number; tail?: string; reason?: string; message?: string; level?: "info" | "warn"; expiresHours?: number }[];
  seen?: boolean;
  /** Process that is running this record, so a run whose process vanished can be closed. */
  pid?: number;
}

export const newRunId = (task: string, now = Date.now()) => `${task}-${now.toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function append(file: string, rec: Partial<Run> & { run_id: string }): void {
  mkdirSync(dirname(file), { recursive: true });
  // A crash mid-write leaves a last line without "\n": start on a fresh line so the new record is not glued to it.
  let lead = "";
  try {
    const fd = openSync(file, "r");
    try {
      const size = fstatSync(fd).size;
      if (size > 0) { const b = Buffer.alloc(1); readSync(fd, b, 0, 1, size - 1); if (b[0] !== 10) lead = "\n"; }
    } finally { closeSync(fd); }
  } catch {}
  appendFileSync(file, lead + JSON.stringify({ at: new Date().toISOString(), ...rec }) + "\n");
}

/** Latest state per run id, newest first. Lines that are not valid records are ignored. */
export function latest(file: string): Run[] {
  if (!existsSync(file)) return [];
  const byId = new Map<string, Run>();
  for (const line of readFileSync(file, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (!r || typeof r.run_id !== "string") continue;
      // A "seen" line only marks the run read: it must not move the run's `at` (when it finished) or reorder the list.
      const prev = byId.get(r.run_id);
      const seenOnly = prev && Object.keys(r).every((k) => k === "run_id" || k === "at" || k === "seen");
      if (seenOnly) delete r.at;
      byId.set(r.run_id, { ...(prev ?? {}), ...r });
    } catch {}
  }
  // A trim can drop a run's own lines and keep its later "seen" line: that ghost has no task, so it is not a run.
  return [...byId.values()].filter((r) => typeof r.task === "string").sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

export function markSeen(file: string, runIds: string[]): void {
  for (const id of runIds) append(file, { run_id: id, seen: true });
}

/** A waiting run's steps once its approval is closed without passing: that step and the ones it held back say why. */
const closedSteps = (run: Run, why: string) => (run.steps ?? []).map((s) => (s.status === "waiting" ? { ...s, status: "skipped", reason: why }
  : s.status === "skipped" && s.reason === "waiting for approval" ? { ...s, reason: `approval ${why}` } : s));

/** Whether a run still waits at an approval whose time is up at `nowMs`. */
export const expired = (run: Run | undefined, nowMs: number): boolean =>
  run?.status === "waiting" && Boolean(run.expires_at) && nowMs >= Date.parse(run.expires_at!);

/**
 * The history line that closes a waiting run whose approval expired: "cancelled", unread, and keeping the waiting record's
 * `at` so it does not sort above newer waiting runs. Null when the run does not wait; the caller checks `expired` first.
 */
export function expiry(run: Run | undefined): (Partial<Run> & { run_id: string }) | null {
  if (!run || run.status !== "waiting") return null;
  const hours = (run.steps ?? []).find((s) => s.status === "waiting")?.expiresHours;
  return { run_id: run.run_id, task: run.task, name: run.name, status: "cancelled", reason: `approval expired${hours ? ` after ${hours}h` : ""}`, seen: false, at: run.at, steps: closedSteps(run, "expired") };
}

/**
 * The history line that ends a run waiting at approval step `stepId` because the person rejected it: the run is
 * "cancelled" and already seen, its approval step and the steps it held back stay skipped with a "rejected" reason.
 * Returns the refusal text instead when the run does not wait at that step.
 */
export function rejection(run: Run | undefined, runId: string, stepId: string): (Partial<Run> & { run_id: string }) | string {
  if (!run || run.status !== "waiting") return `run ${runId} is not waiting`;
  const at = (run.steps ?? []).find((s) => s.status === "waiting");
  if (!at || at.id !== stepId) return `run ${runId} is not waiting at step ${stepId}`;
  return { run_id: runId, task: run.task, name: run.name, status: "cancelled", reason: `rejected at step ${stepId}`, seen: true, steps: closedSteps(run, "rejected") };
}

/** Keep the file small: past `maxBytes`, keep only the newest `keepLines` lines (written atomically). */
export function trim(file: string, maxBytes = 5 * 1024 * 1024, keepLines = 2000): boolean {
  if (!existsSync(file) || statSync(file).size <= maxBytes) return false;
  const text = readFileSync(file, "utf8");
  const lines = text.split("\n").filter(Boolean);
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, lines.slice(-keepLines).join("\n") + "\n");
  // Another process (a manual run) may have appended while we wrote: carry those bytes over before the swap.
  const now = readFileSync(file);
  const read = Buffer.byteLength(text);
  if (now.length > read) appendFileSync(tmp, now.subarray(read));
  renameSync(tmp, file);
  return true;
}

/** Runs still marked "running": left behind by a daemon that died mid-run. */
export const orphans = (file: string): Run[] => latest(file).filter((r) => r.status === "running");
