// The rail model, pure (tested in Node): which items the rail lists, the state they drive and the
// layout commands that reach it. main.js draws the rail and runs the commands.
//
// State: { side, page, collapsed, focus }.
// - side: the side panel picked on the rail (spaces, files, changes, prs, tasks, inbox). Files and
//   Changes share one panel (`changes`, the one dg-changes); the layout can't tell them apart, so
//   the rail keeps which of the two was picked.
// - page: the page covering the main area (dashboard, usage, skills), or null for Terminals.
// - collapsed: the side bar is hidden.
// - focus: the {space, tab} seen when the page was shown; a change of either returns to Terminals.

// In rail order; `key` is the n of `ctrl-space <n>`. Side icons are other mods' assets, by path.
export const ITEMS = [
  { id: "spaces", label: "Spaces", kind: "side", key: 1, icon: "mods/workspace-chrome/layers.svg" },
  { id: "files", label: "Files", kind: "side", key: 2, icon: "mods/workspace-chrome/files.svg" },
  { id: "changes", label: "Changes", kind: "side", key: 3, icon: "mods/dg-changes/changes.svg" },
  { id: "prs", label: "PRs", kind: "side", key: 4, icon: "mods/dg-prs/pull-request.svg" },
  { id: "tasks", label: "Tasks", kind: "side", key: 5, icon: "mods/dg-tasks/tasks.svg" },
  { id: "inbox", label: "Inbox", kind: "side", key: 6, icon: "mods/dg-inbox/inbox.svg" },
  { id: "dashboard", label: "Dashboard", kind: "page", key: 7, icon: "mods/dg-nav/icons/dashboard.svg" },
  { id: "usage", label: "Usage", kind: "page", key: 8, icon: "mods/dg-nav/icons/usage.svg" },
  { id: "skills", label: "Skills", kind: "page", key: 9, icon: "mods/dg-nav/icons/skills.svg" },
];
export const SIDE_IDS = ITEMS.filter((i) => i.kind === "side").map((i) => i.id);
export const PAGE_IDS = ITEMS.filter((i) => i.kind === "page").map((i) => i.id);
export const itemOf = (id) => ITEMS.find((i) => i.id === id) ?? null;

// How the layout shows the side bar (verdicts of docs/research/rail-spike.md): its panels are the
// children of the stack `sidebar-body` (layout.select), and collapsing hides `sidebar`
// (layout.hide / layout.show; Herdr keeps its width).
export const CAPS = { show: "select", collapse: "hide" };
export const DEFAULT_WIDTH = 280;

// The `sidebar-body` child that shows a side id.
export const panelOf = (id) => (id === "files" ? "changes" : id);

export const initialState = () => ({ side: "spaces", page: null, collapsed: false, focus: null });

// A command from nextCommand() or run("dg-nav.<cmd>") as an action; null when it is none.
export function parseCommand(cmd) {
  const s = String(cmd ?? "").replace(/^dg-nav\./, "");
  if (s === "toggle-side") return { type: "toggle-side" };
  if (s.startsWith("view:")) return { type: "view", id: s.slice(5) };
  return null;
}

// Actions: {type: "view", id, focus?}, {type: "click", id, focus?}, {type: "toggle-side"},
// {type: "focus-change"}. `focus` is the {space, tab} to keep when the action shows a page.
// The same object comes back when nothing changes.
export function reduce(state, action) {
  const s = state ?? initialState();
  const id = action?.id;
  switch (action?.type) {
    case "view":
      if (SIDE_IDS.includes(id)) return { ...s, side: id, page: null, collapsed: false, focus: null };
      if (PAGE_IDS.includes(id)) return s.page === id ? s : { ...s, page: id, focus: action.focus ?? null };
      if (id === "terminals") return s.page === null ? s : { ...s, page: null, focus: null };
      return s;
    case "click":
      // The current side icon, with Terminals shown, folds the side bar or opens it again.
      if (SIDE_IDS.includes(id) && s.page === null && s.side === id) return { ...s, collapsed: !s.collapsed };
      if (SIDE_IDS.includes(id) || PAGE_IDS.includes(id)) return reduce(s, { ...action, type: "view" });
      return s;
    case "toggle-side":
      return { ...s, collapsed: !s.collapsed };
    case "focus-change":
      return s.page === null ? s : { ...s, page: null, focus: null };
    default:
      return s;
  }
}

// The layout commands that take the window from `prev` to `next`, as [command, args] pairs.
// Only CAPS' branch exists: select in `sidebar-body`, hide and show `sidebar`.
export function layoutOps(prev, next, caps = CAPS) {
  const ops = [];
  if (caps.show !== "select" || caps.collapse !== "hide") return ops;
  if (panelOf(next.side) !== panelOf(prev.side)) ops.push(["layout.select", { stack: "sidebar-body", child: panelOf(next.side) }]);
  if (next.collapsed !== prev.collapsed) ops.push([next.collapsed ? "layout.hide" : "layout.show", { id: "sidebar" }]);
  if (next.page !== prev.page) ops.push(["layout.select", { stack: "views", child: next.page ?? "terminals" }]);
  return ops;
}

// A change of space or tab since the page was shown. Nothing known on either side: no change.
export function focusChanged(a, b) {
  if (!a || !b) return false;
  return a.space !== b.space || a.tab !== b.tab;
}

export function findNode(node, id) {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return node;
  for (const child of node.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

// The state the window shows, read from layout() (Herdr keeps picks and hidden across switches
// and restarts). `prev` breaks the one tie the layout can't: the `changes` panel is Files when
// Files was picked, else Changes. A `views` pick that is not a page (Terminals, or an old view
// id such as `changes`) is Terminals. The width is not state: Herdr keeps it (absent in `.state`
// when it equals the file's value, DEFAULT_WIDTH).
export function stateFromLayout(tree, prev = null) {
  const active = findNode(tree, "sidebar-body")?.active;
  const side = prev?.side && panelOf(prev.side) === active ? prev.side
    : SIDE_IDS.includes(active) ? active
      : prev?.side ?? "spaces";
  const pick = findNode(tree, "views")?.active;
  const page = PAGE_IDS.includes(pick) ? pick : null;
  const collapsed = Boolean(findNode(tree, "sidebar")?.hidden);
  const focus = page !== null && prev?.page === page ? prev.focus ?? null : null;
  return { side, page, collapsed, focus };
}

// What dg-nav shares as nav.view: `id` keeps its old meaning for pages (Terminals when none).
export const navView = (state, at) => ({ id: state.page ?? "terminals", side: state.side, collapsed: state.collapsed, at });
export const sameView = (a, b) => Boolean(a && b) && a.id === b.id && a.side === b.side && a.collapsed === b.collapsed;

export const tooltipOf = (item) => `${item.label} (Ctrl+Space ${item.key})`;

// Badges. Inbox: needsYou + alerts of shared("inbox.count"). Usage: a red dot when a
// status.signals usage item is critical (published by the status bar; absent before that).
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
export const inboxBadge = (count) => n(count?.needsYou) + n(count?.alerts);
export const usageCritical = (signals) => Array.isArray(signals?.usage) && signals.usage.some((u) => u?.level === "critical");
