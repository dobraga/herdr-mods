import { keys as segmentKeys } from "./segments/index.js";
import { PACE_MARGIN, paceLevel } from "./pace.js";

// User settings: <appHome>/data/workspace-status-usage/settings.json
//   { "style": "ring" | "bar" | "text", "warn": 60, "critical": 90, "showReset": false }
export const cfg = { style: "ring", warn: 60, critical: 90, showReset: false, showPace: true, colorMode: "pace", showPercent: true, ctxWarn: 60, ctxCritical: 90, showComputer: true, showBranch: true, showAgents: true, showPrs: true, showSystem: true, showCpu: true, showMem: true, showHerdr: true, showDisk: true, showGpu: true, showNet: true, showBattery: true, showUsage: true, showMedia: true, showProcs: true, showSpark: true, sysInterval: 3, diskInterval: 10, diskTop: 3 };

export function applySettings(raw) {
  let p = {};
  try { p = JSON.parse(raw || "{}"); } catch { /* keep defaults */ }
  if (!p || typeof p !== "object" || Array.isArray(p)) p = {}; // "null", "5", "[]" are valid JSON but not settings
  const num = (v) => (typeof v === "number" || (typeof v === "string" && /^\s*-?\d+(\.\d+)?\s*$/.test(v)) ? Number(v) : NaN); // Number(null) and Number("") are 0: not a threshold
  cfg.style = ["ring", "bar", "text"].includes(p.style) ? p.style : "ring";
  const warn = num(p.warn);
  const crit = num(p.critical);
  cfg.showReset = p.showReset === true;
  cfg.showPace = p.showPace !== false;
  cfg.colorMode = p.colorMode === "threshold" ? "threshold" : "pace";
  cfg.showPercent = p.showPercent !== false;
  for (const k of ["showComputer", "showBranch", "showAgents", "showPrs", "showSystem", "showHerdr", "showDisk", "showNet", "showMedia", "showProcs", "showSpark", ...segmentKeys()]) cfg[k] = p[k] !== false;
  cfg.sysInterval = [2, 3, 5, 10].includes(Number(p.sysInterval)) ? Number(p.sysInterval) : 3;
  cfg.diskInterval = [5, 10, 30, 60].includes(Number(p.diskInterval)) ? Number(p.diskInterval) : 10;
  cfg.diskTop = [3, 5, 10].includes(Number(p.diskTop)) ? Number(p.diskTop) : 3;
  const cw = num(p.ctxWarn);
  const cc = num(p.ctxCritical);
  cfg.ctxWarn = Number.isFinite(cw) ? cw : 60;
  cfg.ctxCritical = Number.isFinite(cc) ? cc : 90;
  cfg.warn = Number.isFinite(warn) ? warn : 60;
  cfg.critical = Number.isFinite(crit) ? crit : 90;
}

// The pace rule lives in pace.js (shared with dg-usage); this maps its level to a theme colour.
export { PACE_MARGIN };
export function usageColor(pct, pace, t, ok) {
  const level = paceLevel(pct, pace, cfg);
  return level === "critical" ? t.ansi1 : level === "warn" ? t.blocked : ok;
}
