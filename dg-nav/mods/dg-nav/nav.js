// The nav model, pure (tested in Node): which views exist, how the person grouped them into
// sections, and the commands that change it. main.js draws it and drives the layout.
//
// Model: { sections: [{ id, name, folded, items: [viewId] }] }, stored as { version: 1, sections }.

// The views, in the order of the `views` stack in the layout (and of the ctrl-space 1..8 keys).
// Icons are assets of other mods, by path; a missing icon draws nothing.
export const VIEWS = [
  { id: "terminals", label: "Terminals", icon: "mods/workspace-chrome/terminal.svg" },
  { id: "changes", label: "Changes", icon: "mods/dg-changes/changes.svg" },
  { id: "prs", label: "PRs", icon: "mods/dg-prs/pull-request.svg" },
  { id: "tasks", label: "Tasks", icon: "mods/dg-tasks/tasks.svg" },
  { id: "inbox", label: "Inbox", icon: "mods/dg-inbox/inbox.svg" },
  { id: "dashboard", label: "Dashboard", icon: "mods/workspace-chrome/layers.svg" },
  { id: "usage", label: "Usage", icon: "mods/workspace-chrome/clock.svg" },
  { id: "skills", label: "Skills", icon: "mods/dg-skills/loadout.svg" },
];
export const VIEW_IDS = VIEWS.map((v) => v.id);
export const viewInfo = (id) => VIEWS.find((v) => v.id === id) ?? null;

export const DEFAULT_SECTIONS = [
  { id: "work", name: "Work", folded: false, items: ["terminals", "changes", "prs", "tasks"] },
  { id: "agents", name: "Agents", folded: false, items: ["inbox", "dashboard"] },
  { id: "insights", name: "Insights", folded: false, items: ["usage", "skills"] },
];

const copy = (sections) => sections.map((s) => ({ ...s, items: [...s.items] }));
export const defaults = () => ({ sections: copy(DEFAULT_SECTIONS) });

// Any input to a valid model: unknown and repeated views dropped, sections without an id
// dropped, every missing view (terminals included) appended to the last section.
export function normalize(raw) {
  const list = Array.isArray(raw?.sections) ? raw.sections : [];
  const seen = new Set();
  const ids = new Set();
  const sections = [];
  for (const s of list) {
    if (!s || typeof s !== "object" || typeof s.id !== "string" || !s.id || ids.has(s.id)) continue;
    ids.add(s.id);
    const items = (Array.isArray(s.items) ? s.items : []).filter((v) => VIEW_IDS.includes(v) && !seen.has(v) && seen.add(v));
    const name = typeof s.name === "string" && s.name.trim() ? s.name.trim() : "Section";
    sections.push({ id: s.id, name, folded: s.folded === true, items });
  }
  if (!sections.length) return defaults();
  const missing = VIEW_IDS.filter((v) => !seen.has(v));
  sections[sections.length - 1].items.push(...missing);
  return { sections };
}

export function parseNav(text) {
  try { return normalize(JSON.parse(text ?? "")); } catch { return defaults(); }
}
export const serializeNav = (model) => JSON.stringify({ version: 1, sections: model.sections }, null, 2) + "\n";

const at = (model, id) => model.sections.findIndex((s) => s.id === id);
const withSections = (sections) => ({ sections });

export function toggleFold(model, id) {
  return withSections(model.sections.map((s) => (s.id === id ? { ...s, folded: !s.folded } : s)));
}

export function moveSection(model, id, dir) {
  const i = at(model, id), j = i + Math.sign(dir);
  if (i < 0 || j < 0 || j >= model.sections.length) return model;
  const sections = [...model.sections];
  [sections[i], sections[j]] = [sections[j], sections[i]];
  return withSections(sections);
}

// The view goes to the end of the target section.
export function moveItem(model, view, to) {
  const from = model.sections.find((s) => s.items.includes(view));
  if (!from || at(model, to) < 0 || from.id === to) return model;
  return withSections(model.sections.map((s) => {
    if (s.id === from.id) return { ...s, items: s.items.filter((v) => v !== view) };
    if (s.id === to) return { ...s, items: [...s.items, view] };
    return s;
  }));
}

export function renameSection(model, id, name) {
  const n = String(name ?? "").trim();
  if (!n || at(model, id) < 0) return model;
  return withSections(model.sections.map((s) => (s.id === id ? { ...s, name: n } : s)));
}

// An empty section right after `after` (at the end when `after` is unknown), id s1, s2, ...
export function addSection(model, after, name) {
  let n = 1;
  while (model.sections.some((s) => s.id === `s${n}`)) n++;
  const section = { id: `s${n}`, name: String(name ?? "").trim() || "New section", folded: false, items: [] };
  const i = at(model, after);
  const sections = [...model.sections];
  sections.splice(i < 0 ? sections.length : i + 1, 0, section);
  return withSections(sections);
}

// Its views join the section above (below, for the first). The last section stays, so no view
// is ever lost: Terminals always has a row.
export function deleteSection(model, id) {
  const i = at(model, id);
  if (i < 0 || model.sections.length < 2) return model;
  const gone = model.sections[i];
  const j = i > 0 ? i - 1 : 1;
  const sections = model.sections.map((s, k) => (k === j ? { ...s, items: i > 0 ? [...s.items, ...gone.items] : [...gone.items, ...s.items] } : s));
  sections.splice(i, 1);
  return withSections(sections);
}

// Rows as drawn. Wide: a header per section, then its items unless folded. Narrow (icons only):
// every item, with a thin separator between sections.
export function rows(model, narrow = false) {
  const out = [];
  model.sections.forEach((s, i) => {
    if (narrow) {
      if (i > 0 && s.items.length) out.push({ kind: "sep", id: `sep-${s.id}` });
      for (const v of s.items) out.push({ kind: "item", id: v, section: s.id });
      return;
    }
    out.push({ kind: "section", id: s.id, name: s.name, folded: s.folded, count: s.items.length });
    if (!s.folded) for (const v of s.items) out.push({ kind: "item", id: v, section: s.id });
  });
  return out;
}

export const ROW_H = 28, HEAD_H = 24, SEP_H = 9, PAD = 12;
const heightOf = (r) => (r.kind === "item" ? ROW_H : r.kind === "section" ? HEAD_H : SEP_H);
export const navHeight = (model, narrow = false) => PAD + rows(model, narrow).reduce((sum, r) => sum + heightOf(r), 0);

// A command from nextCommand() or run("dg-nav.<cmd>"): op and args, split on the first two colons
// (a section name may hold colons). The "dg-nav." prefix is optional.
export function parseCommand(cmd) {
  const s = String(cmd ?? "").replace(/^dg-nav\./, "");
  const i = s.indexOf(":");
  if (i < 0) return { op: s, args: [] };
  const op = s.slice(0, i), rest = s.slice(i + 1);
  const j = rest.indexOf(":");
  return { op, args: j < 0 ? [rest] : [rest.slice(0, j), rest.slice(j + 1)] };
}

export function viewOfCommand(cmd) {
  const { op, args } = parseCommand(cmd);
  return op === "view" && VIEW_IDS.includes(args[0]) ? args[0] : null;
}

// The model ops behind the menus (they reach the main copy as commands). Null: not a model op.
export function applyCommand(model, cmd) {
  const { op, args: [a, b] } = parseCommand(cmd);
  switch (op) {
    case "fold": return toggleFold(model, a);
    case "section-up": return moveSection(model, a, -1);
    case "section-down": return moveSection(model, a, 1);
    case "rename": return renameSection(model, a, b);
    case "add-section": return addSection(model, a, b);
    case "delete-section": return deleteSection(model, a);
    case "move-item": return moveItem(model, a, b);
    default: return null;
  }
}

export const viewOrder = (model) => model.sections.flatMap((s) => s.items);

// next-view / prev-view: the nav order, wrapping; an unknown current starts at the first.
export function stepView(model, current, dir) {
  const order = viewOrder(model);
  const i = order.indexOf(current);
  if (i < 0) return order[0];
  return order[(i + Math.sign(dir) + order.length) % order.length];
}

// Badges. Inbox: shared("inbox.count").needsYou. Usage: a red dot when a status.signals usage
// item is critical (status.signals is published by the status bar; absent before that).
export const inboxBadge = (count) => (Number.isFinite(count?.needsYou) && count.needsYou > 0 ? count.needsYou : 0);
export const usageCritical = (signals) => Array.isArray(signals?.usage) && signals.usage.some((u) => u?.level === "critical");
