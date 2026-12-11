// pace.js: the usage pace rule, shared by the status bar (gauges, card) and dg-usage (Usage page). Pure, no imports.
// dg-usage keeps a byte copy (dg-usage/mods/dg-usage/pace.js); edit this one, then copy it over (V6 checks with cmp).

const H = 3600000;
export const WINDOW_MS = { "5h": 5 * H, "7d": 168 * H, weekly: 168 * H, monthly: 30 * 24 * H };

// Percent of the window already elapsed, or null when unknown.
export function paceOf(resetIso, windowMs) {
  const ms = Date.parse(resetIso ?? "") - Date.now();
  if (!windowMs || !Number.isFinite(ms) || ms <= 0 || ms > windowMs) return null;
  return Math.round((100 * (windowMs - ms)) / windowMs);
}

// Pace mode: ok at/below the tick, warn above it, critical well above it or near the limit.
// Falls back to the fixed thresholds when the window position is unknown or the mode is "threshold".
export const PACE_MARGIN = 15;
export function paceLevel(pct, pace, { colorMode = "pace", warn = 60, critical = 90 } = {}) {
  if (colorMode !== "pace" || pace == null) return pct >= critical ? "critical" : pct >= warn ? "warn" : "ok";
  if (pct >= 90 || pct > pace + PACE_MARGIN) return "critical";
  return pct > pace ? "warn" : "ok";
}
