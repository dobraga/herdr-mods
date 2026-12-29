// Tasks: helpers shared by two or more of main.js, list.js, detail.js, editor.js and polling.js.

import { div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { shared } from "herdr";
import { profileNameFor } from "./scope.js";
import { highlight } from "./highlight.js";
import { hookText } from "./graph.js";

export const PRESETS = [
  ["Hourly", "0 * * * *"],
  ["Every morning", "0 9 * * *"],
  ["Weekdays 9:00", "0 9 * * 1-5"],
  ["Mondays 9:00", "0 9 * * 1"],
  ["Fridays 17:00", "0 17 * * 5"],
];

export const FINISHED = new Set(["done", "failed", "cancelled", "waiting"]);

export const tint = (c, a) => (/^#[0-9a-f]{6}$/i.test(c ?? "") ? c + a : c);
export const WC = "mods/workspace-chrome/";

export const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const human = (cron) => PRESETS.find(([, c]) => c === cron)?.[0] ?? cron;
export const pad2 = (n) => String(n).padStart(2, "0");
// An ISO time as "YYYY-MM-DD HH:mm" (local time), the form the editor's `at` field takes.
export const atText = (iso) => { const d = new Date(iso); return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`; };

// The trigger of a scheduled task in words: the preset name or the cron, "Once at YYYY-MM-DD HH:mm" (local time), or a hook's event.
export function scheduleText(r) {
  if (r.schedule?.on) return hookText(r.schedule.on);
  if (!r.schedule?.at) return human(r.schedule?.cron);
  return `Once at ${atText(r.schedule.at)}`;
}

export function ago(iso) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
export function until(iso) {
  const s = (Date.parse(iso) - Date.now()) / 1000;
  if (!Number.isFinite(s)) return "—";
  if (s < 3600) return `in ${Math.max(1, Math.round(s / 60))}m`;
  const d = new Date(iso), hm = d.toTimeString().slice(0, 5);
  if (s < 86400 && d.getDate() === new Date().getDate()) return `today ${hm}`;
  return `${DAYS[d.getDay()]} ${hm}`;
}
export const duration = (sec) => (!Number.isFinite(sec) ? "—" : sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.round(sec / 60)}m` : `${Math.floor(sec / 3600)}h${String(Math.round((sec % 3600) / 60)).padStart(2, "0")}`);

// The selected space profile (space-folders' shared state): null when none.
export const activeProfile = () => shared("space-folders.profile") || null;
export const profileName = (id) => profileNameFor(shared("space-folders"), shared("space-folders.machine"), id);

// Read-only colored view of a shell command (the textarea itself cannot color runs of text).
export function colored(command, t) {
  const color = { cmd: t.ansi6, flag: t.ansi4, string: t.ansi2, var: t.ansi5, op: t.ansi3, comment: t.dim, plain: t.foreground };
  return v_flex().children(highlight(command).map((line) =>
    h_flex().flex_wrap().min_h(16).children(line.map((tok) => div().text_color(color[tok.kind]).child(tok.text)))));
}
