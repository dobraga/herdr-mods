// signals.js: what the status bar publishes as shared("status.signals") for dg-agents' alert cards. Pure.
// { machine, usage: [{label, pct, pace, level, reset}], disk: {free, total} | null, at }
import { WINDOW_MS, paceOf, paceLevel } from "./pace.js";
import { bucketUsed } from "./segments/usage.js";

export const DISK_SAMPLE_MS = 10 * 60000;

// Every usage window of Claude, Antigravity (worst group per window) and OpenCode Go, with its pace level.
export function usageWindows(data) {
  const out = [];
  const add = (label, pct, reset, ms) => {
    if (!Number.isFinite(pct)) return;
    out.push({ label, pct: Math.round(pct), reset: reset ?? null, ms });
  };
  const cl = data?.claude;
  if (cl?.fiveHour) add("Claude 5h", cl.fiveHour.utilization ?? 0, cl.fiveHour.resets_at, WINDOW_MS["5h"]);
  if (cl?.sevenDay) add("Claude 7d", cl.sevenDay.utilization ?? 0, cl.sevenDay.resets_at, WINDOW_MS["7d"]);
  const buckets = (data?.agy?.groups ?? []).flatMap((g) => g.buckets ?? []);
  for (const [window, label, ms] of [["5h", "Antigravity 5h", WINDOW_MS["5h"]], ["weekly", "Antigravity W", WINDOW_MS.weekly]]) {
    const bs = buckets.filter((b) => b.window === window && bucketUsed(b) !== null);
    if (!bs.length) continue;
    const b = bs.reduce((m, x) => (bucketUsed(x) > bucketUsed(m) ? x : m));
    add(label, bucketUsed(b), b.resetTime, ms);
  }
  const go = data?.opencode?.go;
  for (const [m, label, ms] of [[go?.rolling, "OpenCode 5h", WINDOW_MS["5h"]], [go?.weekly, "OpenCode W", WINDOW_MS.weekly], [go?.monthly, "OpenCode M", WINDOW_MS.monthly]]) {
    if (m) add(label, Number(m.percent ?? 0), m.resetsAt, ms);
  }
  return out;
}

export function buildSignals(usageData, cfg, disk, machine, now) {
  const usage = usageWindows(usageData).map(({ ms, ...w }) => {
    const pace = paceOf(w.reset, ms);
    return { ...w, pace, level: paceLevel(w.pct, pace, cfg) };
  });
  const d = disk && Number.isFinite(disk.free) && Number.isFinite(disk.total) && disk.total > 0 ? { free: disk.free, total: disk.total } : null;
  return { machine: machine ?? "", usage, disk: d, at: now };
}
