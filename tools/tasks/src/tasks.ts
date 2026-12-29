// Reads the task store the Tasks panel writes (~/.config/herdr-app/data/tasks/tasks.json: folders -> tasks).
// Every task is a workflow (`kind: "workflow"`, `steps`, `schedule`); tasks saved before workflows are migrated on read.

import { homedir } from "node:os";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { migrateTask } from "./workflows.js";

export interface Step {
  id: string;
  /** "task": a reference (`ref`) to a saved workflow; resolved when the workflow runs. "workflow" is a resolved nested reference.
   *  "approval" waits for a person to approve the run (`message` is plain text shown on the card).
   *  "alert" says its `message` at `level`; "condition" answers its `check` yes or no and its branch steps follow the answer. */
  kind: "command" | "prompt" | "task" | "workflow" | "approval" | "alert" | "condition";
  /** An approval's text for the person; also an alert's text (results can be filled in with {{steps.<id>.<field>}}). */
  message?: string;
  /** An approval left unanswered this long closes the run. */
  expiresHours?: number;
  /** An alert's level (missing = info). */
  level?: "info" | "warn";
  /** A condition's test of one field of an earlier step; `value` only for the tests that compare. */
  check?: { step: string; field: string; op: string; value?: string };
  /** Present on a step that runs only when the condition `of` answered `on`. */
  branch?: { of: string; on: "yes" | "no" };
  /** Runs alongside the step above it (a layer of at most 3 steps). */
  parallel?: boolean;
  ref?: string;
  /** Extra context appended to a referenced prompt; the only place results can be inserted for a reference. */
  input?: string;
  command?: string;
  prompt?: string;
  agent?: string;
  model?: string;
  effort?: string;
  cwd?: string;
  when?: "always" | "prev_ok" | "prev_output";
  onFailure?: "stop" | "continue";
  permission?: "read-only" | "edit" | "full";
}

/** Something that happened outside, which starts the hooks that match it. Its text is outside data. */
export interface HookEvent {
  id: string;
  source: string;
  kind?: string;
  key?: string;
  title?: string;
  body?: string;
  url?: string;
  ref?: string;
  folder?: string;
  at?: string;
}

export interface Task {
  id: string;
  name: string;
  kind: "workflow";
  /** The folder the task was defined for (its key in the store). */
  folder: string;
  steps: Step[];
  /** A default for prompt steps without their own: how freely the agent may act. */
  permission?: "read-only" | "edit" | "full";
  /** "worktree" (a new git worktree and branch per run) or "root" (the folder itself). */
  workspace?: "worktree" | "root";
  /** `cron` repeats; `at` (an ISO time) runs once; `on` makes the task a hook that events start. */
  schedule?:
    | { cron: string; at?: undefined; on?: undefined }
    | { at: string; cron?: undefined; on?: undefined }
    | { on: { source?: string; kinds?: string[]; contains?: string }; maxPerHour?: number; cron?: undefined; at?: undefined }
    | null;
  /** A hook may act without a person approving first. */
  actOnEvents?: boolean;
  paused?: boolean;
  catchUpMinutes?: number;
  timeoutMinutes?: number;
}

export function parseTasks(text: string): Task[] {
  let j: any;
  try { j = JSON.parse(text); } catch { return []; }
  const out: Task[] = [];
  for (const [folder, list] of Object.entries<any>(j?.folders ?? {})) {
    if (!Array.isArray(list)) continue;
    for (const t of list) if (t && typeof t.id === "string" && typeof t.name === "string") out.push({ ...migrateTask(t), folder: folder.startsWith("@") ? homedir() : folder }); // "@work": a space-profile task, runs from home
  }
  return out;
}

export function loadTasks(file: string): Task[] {
  return existsSync(file) ? parseTasks(readFileSync(file, "utf8")) : [];
}

/** Tasks this daemon schedules: everything with a cron or an `at` time. A paused one is still returned; the planner skips it. */
export const scheduledTasks = (tasks: Task[]) => tasks.filter((t) => t.schedule?.cron || t.schedule?.at);

/** Pause or resume one task in the shared store (atomic write; every other field is kept as it was). */
export function setPaused(file: string, id: string, paused: boolean): boolean {
  if (!existsSync(file)) return false;
  const j = JSON.parse(readFileSync(file, "utf8"));
  let found = false;
  for (const list of Object.values<any>(j.folders ?? {})) for (const t of list) if (t?.id === id) { t.paused = paused; found = true; }
  if (!found) return false;
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(j, null, 2) + "\n");
  renameSync(tmp, file);
  return true;
}

export interface OwnSpec { folder: string; tasks: any[] }

/** Fields a mod owns and overwrites on every sync; everything else (schedule, paused, catchUpMinutes, ...) is the user's once the task exists. */
export const MANAGED_FIELDS = ["name", "kind", "command", "prompt", "agent", "permission", "workspace", "model", "effort", "cwd", "steps"] as const;

/**
 * Pure: the store after a mod syncs the tasks it owns (ids starting `<owner>.`). Upserts spec.tasks under folders[spec.folder],
 * removes owned ids that are no longer in the spec (in any folder), leaves foreign ids alone. Input is not mutated.
 * `changed` is false when the result is identical to the input.
 */
export function syncOwned(store: any, owner: string, spec: OwnSpec): { store: any; changed: boolean } {
  const prefix = `${owner}.`;
  if (!owner || owner.includes("/")) throw new Error(`bad owner "${owner}"`);
  if (typeof spec?.folder !== "string" || !spec.folder || !Array.isArray(spec.tasks)) throw new Error('spec must be {"folder": "...", "tasks": [...]}');
  const ids = new Set<string>();
  for (const t of spec.tasks) {
    if (!t || typeof t.id !== "string" || !t.id.startsWith(prefix)) throw new Error(`task id "${t?.id}" must start with "${prefix}"`);
    if (ids.has(t.id)) throw new Error(`duplicate task id "${t.id}"`);
    ids.add(t.id);
  }
  const before = JSON.stringify(store);
  const next = JSON.parse(before ?? "{}");
  next.folders ??= {};
  const owned = (t: any) => typeof t?.id === "string" && t.id.startsWith(prefix);
  const existing = new Map<string, any>();
  const moved = new Map<string, any>(); // owned tasks found in another folder: their user fields (schedule, paused...) follow them
  for (const [folder, list] of Object.entries<any>(next.folders)) {
    if (!Array.isArray(list)) continue;
    for (const t of list) if (owned(t)) (folder === spec.folder ? existing : moved).set(t.id, t);
    // owned ids not in the spec, or sitting in another folder, go
    next.folders[folder] = list.filter((t) => !owned(t) || (folder === spec.folder && ids.has(t.id)));
  }
  const list: any[] = (next.folders[spec.folder] ??= []);
  for (const t of spec.tasks) {
    const cur = existing.get(t.id);
    if (cur) {
      for (const k of MANAGED_FIELDS) { if (k in t) cur[k] = t[k]; else delete cur[k]; }
    } else {
      const add: any = { id: t.id };
      const old = moved.get(t.id);
      if (old) for (const k of Object.keys(old)) if (!(MANAGED_FIELDS as readonly string[]).includes(k) && k !== "id") add[k] = old[k];
      for (const k of MANAGED_FIELDS) if (k in t) add[k] = t[k];
      for (const k of Object.keys(t)) if (!(k in add)) add[k] = t[k]; // initial user fields (schedule, paused, catchUpMinutes)
      list.push(add);
    }
  }
  // a folder we only created to hold nothing is not worth a change
  if (!list.length && !(spec.folder in JSON.parse(before ?? "{}").folders ?? {})) delete next.folders[spec.folder];
  return { store: next, changed: JSON.stringify(next) !== before };
}

/** Atomic write of the store (tmp + rename), as setPaused does. */
export function writeStore(file: string, store: any) {
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, JSON.stringify(store, null, 2) + "\n");
  renameSync(tmp, file);
}

/** CLI side of `own`: read the store (or start one), sync, write only if something changed. Returns whether it wrote. */
export function applyOwned(file: string, owner: string, spec: OwnSpec): boolean {
  const store = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : { version: 1, folders: {} };
  const { store: next, changed } = syncOwned(store, owner, spec);
  if (!changed) return false;
  writeStore(file, next);
  return true;
}
