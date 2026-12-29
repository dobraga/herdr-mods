// The event mailbox and the queue of hook runs. One file per event, `<events>/<sha>.json`, created exclusively, so a
// repeated key is refused in any process; `<sha>.routed` beside it marks that the daemon has queued it. The queue and each
// hook's start times are in `queue.json`, written by the daemon only. A crash may lose a run but never repeats one.

import { createHash, randomUUID } from "node:crypto";
import { linkSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { HookEvent, Task } from "./tasks.ts";

export type EventInput = Omit<HookEvent, "id" | "at">;
export interface Queue { queue: { taskId: string; eventId: string }[]; starts: Record<string, number[]> }
export interface Due { task: Task; event: HookEvent }
export type Skipped = Due & { reason: string };

const BODY_MAX = 20_000;
const TITLE_MAX = 300;
const PER_HOUR = 10;
const HOUR_MS = 3_600_000;
const WAIT_MS = 24 * HOUR_MS;
const KEEP_MS = 30 * 24 * HOUR_MS;
const EVENT_FILE = /^([0-9a-f]{64})\.json$/;

const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const names = (dir: string): string[] => { try { return readdirSync(dir); } catch { return []; } };
const read = <T>(file: string): T | null => { try { return JSON.parse(readFileSync(file, "utf8")); } catch { return null; } };
const byAge = (a: HookEvent, b: HookEvent) => String(a.at).localeCompare(String(b.at)) || a.id.localeCompare(b.id);

export const loadEvent = (dir: string, id: string) => read<HookEvent>(join(dir, `${id}.json`));

/** What history keeps about the event of a run. */
export const summary = (e: HookEvent) => ({ id: e.id, source: e.source, kind: e.kind, title: e.title });

/** Puts an event in the mailbox. Without a key, the same fields within one minute are the same event. */
export function accept(dir: string, input: EventInput, now = Date.now()): { id: string; duplicate: boolean } {
  const { source, kind = "", title = "", body = "", url = "", ref = "", folder = "" } = input;
  const key = input.key || sha(JSON.stringify([source, kind, title, body, url, ref, folder, Math.floor(now / 60_000)]));
  const id = sha(JSON.stringify([source, key]));
  // Leading dashes go: a title is passed to commands, where it would read as an option.
  const event: HookEvent = { id, source, kind, key, title: title.replace(/^[\s-]+/, "").slice(0, TITLE_MAX), body: body.slice(0, BODY_MAX), url, ref, folder, at: new Date(now).toISOString() };
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `${id}.${randomUUID()}.tmp`);
  writeFileSync(tmp, JSON.stringify(event));
  // A link is an exclusive create that appears with its whole content, so the daemon never reads half an event.
  try { linkSync(tmp, join(dir, `${id}.json`)); return { id, duplicate: false }; }
  catch (e: any) { if (e?.code !== "EEXIST") throw e; return { id, duplicate: true }; }
  finally { rmSync(tmp, { force: true }); }
}

/** Whether a task is a hook for this event. No source means every `emit` source, never Herdr. */
export function matches(task: Task, event: HookEvent): boolean {
  const on = task.schedule?.on;
  if (!on) return false;
  if (on.source ? event.source !== on.source : event.source === "herdr") return false;
  if (on.kinds?.length && !on.kinds.includes(event.kind ?? "")) return false;
  const text = on.contains?.toLowerCase();
  return !text || [event.title, event.body, event.folder].some((v) => String(v ?? "").toLowerCase().includes(text));
}

export function loadQueue(dir: string): Queue {
  const j = read<Partial<Queue>>(join(dir, "queue.json"));
  return { queue: Array.isArray(j?.queue) ? j.queue : [], starts: j?.starts ?? {} };
}

export function saveQueue(dir: string, q: Queue): void {
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "queue.json");
  writeFileSync(`${file}.tmp`, JSON.stringify(q));
  renameSync(`${file}.tmp`, file);
}

/** Queues each new event for every hook that matches it, saves the queue, then marks the event. Paused hooks ignore events. */
export function route(dir: string, tasks: Task[], paused = false): { queue: Queue; skipped: Skipped[] } {
  const queue = loadQueue(dir);
  const skipped: Skipped[] = [];
  const all = names(dir);
  const done = new Set(all);
  const fresh = all.flatMap((n) => {
    const id = EVENT_FILE.exec(n)?.[1];
    const event = id && !done.has(`${id}.routed`) ? loadEvent(dir, id) : null;
    return event ? [event] : [];
  }).sort(byAge);
  if (!fresh.length) return { queue, skipped };
  const marks = fresh.map((event) => {
    const hooks: string[] = [];
    for (const task of tasks.filter((t) => !t.paused && matches(t, event))) {
      if (paused) { skipped.push({ task, event, reason: "all tasks are paused" }); continue; }
      // Already queued when a daemon died between saving the queue and marking the event.
      if (!queue.queue.some((q) => q.taskId === task.id && q.eventId === event.id)) queue.queue.push({ taskId: task.id, eventId: event.id });
      hooks.push(task.id);
    }
    return { id: event.id, hooks };
  });
  saveQueue(dir, queue);
  for (const m of marks) writeFileSync(join(dir, `${m.id}.routed`), JSON.stringify(m.hooks));
  return { queue, skipped };
}

/**
 * What the queue gives now: at most one start per hook, none while it runs or past its hourly limit. Items that waited over
 * a day, or that meet a global pause, are dropped with a reason. The returned queue is to be saved before anything starts.
 */
export function take(q: Queue, o: { now: number; tasks: Task[]; load(id: string): HookEvent | null; busy(taskId: string): boolean; paused?: boolean }): { queue: Queue; start: Due[]; skipped: Skipped[] } {
  const byId = new Map(o.tasks.map((t) => [t.id, t]));
  const starts: Queue["starts"] = {};
  for (const [id, times] of Object.entries(q.starts)) {
    const recent = times.filter((t) => o.now - t < HOUR_MS);
    if (recent.length) starts[id] = recent;
  }
  const queue: Queue["queue"] = [], start: Due[] = [], skipped: Skipped[] = [];
  const claimed = new Set<string>();
  for (const item of q.queue) {
    const task = byId.get(item.taskId);
    const event = o.load(item.eventId);
    if (!event || !task?.schedule?.on || task.paused) continue;
    const max = task.schedule.maxPerHour;
    if (o.paused) skipped.push({ task, event, reason: "all tasks are paused" });
    else if (o.now - Date.parse(event.at ?? "") > WAIT_MS) skipped.push({ task, event, reason: "the event waited more than 24 hours" });
    else if (claimed.has(task.id) || o.busy(task.id) || (starts[task.id]?.length ?? 0) >= (max && max > 0 ? max : PER_HOUR)) queue.push(item);
    else {
      claimed.add(task.id);
      (starts[task.id] ??= []).push(o.now);
      start.push({ task, event });
    }
  }
  return { queue: { queue, starts }, start, skipped };
}

/** Forgets events after 30 days, longer than any sender retries. */
export function prune(dir: string, now = Date.now()): void {
  const all = names(dir);
  const have = new Set(all);
  const old = (n: string) => { try { return now - statSync(join(dir, n)).mtimeMs > KEEP_MS; } catch { return false; } };
  const drop = (n: string) => rmSync(join(dir, n), { force: true });
  for (const n of all) {
    const id = EVENT_FILE.exec(n)?.[1];
    // The mark goes first: a mark left without its event would hide that key if it came again.
    if (id && old(n)) { drop(`${id}.routed`); drop(n); }
    else if (n.endsWith(".tmp") && old(n)) drop(n);
    else if (n.endsWith(".routed") && !have.has(n.replace(/routed$/, "json"))) drop(n);
  }
}

/** The mailbox, newest first, with the hooks each event was queued for. */
export function recentEvents(dir: string, limit = 20) {
  return names(dir).flatMap((n) => {
    const id = EVENT_FILE.exec(n)?.[1];
    const event = id ? loadEvent(dir, id) : null;
    return event ? [event] : [];
  }).sort((a, b) => byAge(b, a)).slice(0, limit)
    .map((e) => ({ id: e.id, at: e.at, source: e.source, kind: e.kind, title: e.title, hooks: read<string[]>(join(dir, `${e.id}.routed`)) ?? [] }));
}
