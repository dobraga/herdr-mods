// The rail model, pure (tested in Node): which items the rail lists, the state they drive and the
// layout commands that reach it. main.js draws the rail and runs the commands.
//
// The layout is read as features (featuresOf): where the icons sit (`nav`), the home list
// (`home`), where the pickers and the buttons sit, and for each panel the stack that shows it and the column
// that folds (`where`). Any placement compose.js builds works: a left side bar `sidebar` (stack
// `sidebar-body`, or a lone node), a right one `panel` (stack `panel-body`), or both.
// The older shape names still work everywhere a features object does: `rail` (the icon rail at the
// left, the side bar `sidebar` with its stack `sidebar-body`), `panel` (Spaces fixed at the left,
// an icon strip `nav` in the tab bar, the tools in the right panel `panel` with its stack
// `panel-body`) and `chat` (the rail's nodes, with the agents by project, dg-herd, as the side
// bar's `chat` panel and no pages) map to the features of the presets rail, workbench and chat.
// SHAPES keeps their stack, fold, side ids and page ids. Every function defaults to `rail`.
//
// State: { side, git, page, pages, collapsed, focus }.
// - side: the side panel shown in the side bar (spaces, files, changes, prs, tasks, inbox; skills
//   in `panel`, where it sits in the right panel and is no page; chat in `chat`). Files
//   and Changes share one panel (`changes`, the one dg-changes); the layout can't tell them apart,
//   so the rail keeps which of the two was picked.
// - git: the last Git side id (changes or prs); the Git icon and `view:git` open it.
// - page: the page shown in the main area under the tab bar (dashboard, usage, skills), or null
//   for Terminals.
// - pages: the open pages, in open order; dg-tabs draws one page tab each.
// - collapsed: the side bar is hidden.
// - focus: the {space, tab} seen when the shown page was opened or re-shown; a change of either
//   returns to Terminals. null while Terminals is shown.

import { compose, hostsOf, optionsOf, presetOf, PRESETS } from "./compose.js";

// In rail order; `key` is the n of `ctrl-space <n>`. Side icons are other mods' assets, by path.
// Git is a rail item, not a side id: it groups the side ids `changes` and `prs` (groupOf).
export const ITEMS = [
  { id: "spaces", label: "Spaces", kind: "side", key: 1, icon: "mods/workspace-chrome/layers.svg" },
  { id: "files", label: "Files", kind: "side", key: 2, icon: "mods/workspace-chrome/files.svg" },
  { id: "git", label: "Git", kind: "side", key: 3, icon: "mods/dg-prs/pull-request.svg" },
  { id: "tasks", label: "Tasks", kind: "side", key: 4, icon: "mods/dg-tasks/tasks.svg" },
  { id: "inbox", label: "Inbox", kind: "side", key: 5, icon: "mods/dg-inbox/inbox.svg" },
  { id: "notes", label: "Notes", kind: "side", key: "n", icon: "mods/dg-notes/notes.svg" },
  { id: "dashboard", label: "Dashboard", kind: "page", key: 6, icon: "mods/dg-nav/icons/dashboard.svg" },
  { id: "usage", label: "Usage", kind: "page", key: 7, icon: "mods/dg-nav/icons/usage.svg" },
  { id: "skills", label: "Skills", kind: "page", key: 8, icon: "mods/dg-nav/icons/skills.svg" },
];
// The values of `side`: what the side bar can show.
export const SIDE_IDS = ["spaces", "files", "changes", "prs", "tasks", "inbox", "notes"];
export const GIT_IDS = ["changes", "prs"];
export const PAGE_IDS = ITEMS.filter((i) => i.kind === "page").map((i) => i.id);
export const itemOf = (id) => ITEMS.find((i) => i.id === id) ?? null;
// The chat shape's items (not in ITEMS, so the rail, the strip and Settings' switches are unchanged):
// Chat, then Files, Git and Tasks as on the rail.
export const CHAT_ITEMS = [
  { id: "chat", label: "Chat", kind: "side", key: 1, icon: "mods/dg-nav/icons/chat.svg" },
  ...ITEMS.filter((i) => ["files", "git", "tasks"].includes(i.id)),
];

// The rail item a side id belongs to: `git` for changes and prs, else the side itself.
export const groupOf = (side) => (GIT_IDS.includes(side) ? "git" : side);

// How the layout shows the side bar (verdicts of docs/research/rail-spike.md): its panels are the
// children of the stack `sidebar-body` (layout.select), and collapsing hides `sidebar`
// (layout.hide / layout.show; Herdr keeps its width).
export const CAPS = { show: "select", collapse: "hide" };
export const DEFAULT_WIDTH = 280;

// Per shape: the stack that shows a side id, the node that folds, the side ids it can show and the
// page ids it opens under the tab bar. In `panel` Spaces is not a side (it never leaves the left
// column), so `panel-body` has no `spaces`; Skills is a side there (the last child of `panel-body`),
// not a page. `chat` uses the rail's nodes; its side bar has no `spaces` or `inbox` and it opens
// no page (page ids, `view:spaces` and `view:inbox` are ignored there).
export const SHAPES = {
  rail: { stack: "sidebar-body", fold: "sidebar", sides: SIDE_IDS, pages: PAGE_IDS },
  panel: { stack: "panel-body", fold: "panel", sides: ["files", "changes", "prs", "tasks", "inbox", "notes", "skills"], pages: ["dashboard", "usage"] },
  chat: { stack: "sidebar-body", fold: "sidebar", sides: ["chat", "files", "changes", "prs", "tasks"], pages: [] },
};
const shapeKey = (shape) => (shape === "panel" || shape === "chat" ? shape : "rail");

// ---- features: what dg-nav needs to know of a layout tree ---------------------------------

// The home list's node ids, and the panel blocks that may sit in a side bar or in `views`.
const HOME_IDS = ["spaces", "chat"];
const BLOCK_IDS = ["changes", "prs", "tasks", "inbox", "notes", "skills"];

// The ids of the ancestors of the first node `id` (document order), or null when absent.
function pathOf(node, id, path = []) {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return path;
  for (const child of node.children ?? []) {
    const found = pathOf(child, id, [...path, node.id]);
    if (found) return found;
  }
  return null;
}

// Where a node sits: "page" in `views`; { stack, fold } in a side bar (stack null when the node is
// the side bar's only content); null elsewhere or absent.
function slotIn(path) {
  if (!path) return null;
  if (path.includes("views")) return "page";
  if (path.includes("panel-body")) return { stack: "panel-body", fold: "panel" };
  if (path.includes("sidebar-body")) return { stack: "sidebar-body", fold: "sidebar" };
  if (path.includes("panel")) return { stack: null, fold: "panel" };
  if (path.includes("sidebar")) return { stack: null, fold: "sidebar" };
  return null;
}

// The features of a layout tree, from its structure (ids and nesting), never from clicks:
// - nav: "rail" (a `rail` node), "railR" (that node is the root's last child), "top" (the strip
//   `nav` in the tab bar) or "off";
// - home: "chat" when a `chat` node exists, else "spaces";
// - server, profile: where each picker is drawn, "head" (`sidebar-head`), "foot"
//   (`sidebar-foot`), "rail" or "list" (a Spaces home: dg-spaces' pills); buttons: where Settings
//   and Add machine are, "head", "foot" or "rail" (both from hostsOf, which reads the marks);
// - where: per panel block (changes, prs, tasks, inbox, skills; the home list as `home`) the stack
//   that shows it and the column that folds, absent when it is not in a side bar;
// - sides / pages: the item ids in side bars / in `views`, in ITEMS order, the home item excluded;
// - homeKeys: the view ids that mean the home list (`view:spaces` and `view:chat` both);
// - leftStart: "hide" when `sidebar` is hidden, the one field a click changes (featuresKey leaves it
//   out); initialState reads it.
export function featuresOf(tree) {
  const kids = Array.isArray(tree?.children) ? tree.children : [];
  const nav = findNode(tree, "rail") ? (kids.at(-1)?.id === "rail" ? "railR" : "rail")
    : findNode(tree, "nav") ? "top" : "off";
  const home = findNode(tree, "chat") ? "chat" : "spaces";
  const { server, profile, buttons } = hostsOf(tree);
  const where = {};
  const homeSlot = slotIn(pathOf(tree, home));
  if (homeSlot && homeSlot !== "page") where.home = homeSlot;
  for (const id of BLOCK_IDS) {
    const slot = slotIn(pathOf(tree, id));
    if (slot && slot !== "page") where[id] = slot;
  }
  const sides = ["files", "git", "tasks", "inbox", "notes", "skills"].filter((id) => (id === "files" ? where.changes
    : id === "git" ? where.changes || where.prs : where[id]));
  const pages = PAGE_IDS.filter((id) => slotIn(pathOf(tree, id)) === "page");
  const leftStart = findNode(tree, "sidebar")?.hidden === true ? "hide" : "show";
  return { nav, home, server, profile, buttons, sides, pages, where, homeKeys: HOME_IDS, leftStart };
}

// What one host (`at`: "head", "foot" or "rail"; `many`: 2+ server choices) draws of Settings, the
// profile button, the server button and Add machine.
export function hostParts(f, at, many) {
  const settings = f.buttons === at;
  const profile = f.profile === at;
  const server = f.server === at && (f.home === "chat" || many);
  return { settings, profile, server, plus: settings && !server };
}

// Whether a head or foot row is the main instance (keys, layout commands, chat tick): only without
// icons, and then the row that holds the buttons.
export const rowActs = (f, at) => f.nav === "off" && f.buttons === at;

// What main.js compares to see the layout change: the features without leftStart (a fold click).
export const featuresKey = (f) => JSON.stringify({ ...f, leftStart: undefined });

// A shape name's features: its preset's, with today's page list and only its own home key (so
// `view:spaces` stays nothing in `chat`, as it always was).
const SHAPE_PRESET = { rail: "rail", panel: "workbench", chat: "chat" };
const shapeFeatures = {};
function featuresFor(shape) {
  if (shape && typeof shape === "object") return shape;
  const key = shapeKey(shape);
  if (!shapeFeatures[key]) {
    const f = featuresOf(compose(PRESETS[SHAPE_PRESET[key]]));
    shapeFeatures[key] = { ...f, pages: SHAPES[key].pages, homeKeys: [f.home] };
  }
  return shapeFeatures[key];
}

// What a tree is read as when no shape is given: its shape name, or its features when custom.
function shapeArg(tree) {
  const shape = shapeOf(tree);
  return shape === "custom" ? featuresOf(tree) : shape;
}

// Where a side id sits ({ stack, fold }), or null.
function whereOf(f, side) {
  if (side == null) return null;
  return (side === f.home ? f.where.home : f.where[panelOf(side)]) ?? null;
}

// The values `side` can take: the home list when it sits in a stack (a home that is its side
// bar's only node is no side: its key goes to Terminals), Files and Changes with Git, PRs, Tasks,
// Inbox and Skills where they sit in a side bar.
function sideIds(f) {
  const ids = [];
  if (f.where.home?.stack) ids.push(f.home);
  if (f.where.changes) ids.push("files", "changes");
  for (const id of ["prs", "tasks", "inbox", "notes", "skills"]) if (f.where[id]) ids.push(id);
  return ids;
}

// The columns that can show a side, the right one first: each with a stack, and a side bar whose
// only node is a panel (not the home list).
function foldsOf(f) {
  const out = [];
  for (const fold of ["panel", "sidebar"]) {
    const keys = Object.keys(f.where).filter((k) => f.where[k].fold === fold);
    const stack = keys.map((k) => f.where[k].stack).find(Boolean);
    if (stack) out.push({ fold, stack, lone: null });
    else if (keys.length === 1 && keys[0] !== "home") out.push({ fold, stack: null, lone: keys[0] });
  }
  return out;
}

// The page ids a shape opens in `views` (Skills is one only on the rail).
export function pagesOf(shape = "rail") {
  return featuresFor(shape).pages;
}

// A whole layout tree (its `views` holds `terminals`) is `rail`, `panel` or `chat` when it is that
// preset, else `custom`. Any other tree: `panel` when it has the panel stack and the strip node,
// else `chat` when `sidebar-body` has a child `chat`, else `rail`.
const PRESET_SHAPE = { rail: "rail", chat: "chat" }; // the Workbench preset has the right column: custom features
export function shapeOf(tree) {
  if (findNode(findNode(tree, "views"), "terminals")) {
    const o = optionsOf(tree);
    if (o) return PRESET_SHAPE[presetOf(o)] ?? "custom";
  }
  if (findNode(tree, "panel-body") && findNode(tree, "nav")) return "panel";
  const body = findNode(tree, "sidebar-body");
  return (body?.children ?? []).some((c) => c?.id === "chat") ? "chat" : "rail";
}

// The items a shape draws: all of them on the rail, all but Spaces on the strip, where Skills is
// a side (it opens in the panel), CHAT_ITEMS in `chat`. Features: the home item first (Chat's in a
// Chat home) only with an icon column, then the panels that sit somewhere, in ITEMS order, each a
// side or a page by where it sits.
export function itemsOf(shape = "rail") {
  if (shape && typeof shape === "object") {
    const f = shape;
    const rest = ITEMS.filter((i) => i.id !== "spaces" && (f.sides.includes(i.id) || f.pages.includes(i.id)))
      .map((i) => {
        const kind = f.sides.includes(i.id) ? "side" : "page";
        return kind === i.kind ? i : { ...i, kind };
      });
    const homeItem = f.home === "chat" ? CHAT_ITEMS[0] : ITEMS[0];
    // the home icon only where it picks among panels: the home shares its side bar with one of them
    return (f.nav === "rail" || f.nav === "railR") && f.where.home?.stack ? [homeItem, ...rest] : rest;
  }
  if (shapeKey(shape) === "chat") return CHAT_ITEMS;
  if (shapeKey(shape) !== "panel") return ITEMS;
  return ITEMS.filter((i) => i.id !== "spaces").map((i) => (i.id === "skills" ? { ...i, kind: "side" } : i));
}

// The item ids hidden in Settings > Style > Rail and strip (style.settings.navHidden), in ITEMS
// order; unknown ids (Settings is no item) are dropped. Hidden is not drawn only: keys still work.
export function hiddenOf(raw) {
  const list = Array.isArray(raw?.navHidden) ? raw.navHidden : [];
  return ITEMS.map((i) => i.id).filter((id) => list.includes(id));
}
// The items a shape draws with `hidden` left out.
export function visibleItems(shape = "rail", hidden = []) {
  return itemsOf(shape).filter((i) => !hidden.includes(i.id));
}
// The strip's width in the tab bar: 8 items of 36 px plus 6 px padding each side.
export const STRIP_WIDTH = 300;

// The `sidebar-body` child that shows a side id.
export const panelOf = (id) => (id === "files" ? "changes" : id);

// `panel` starts on Changes with the panel folded (the layout file hides it); `chat` on Chat, open.
// In general: on the home list when it sits in a stack (folded when the left side bar starts
// hidden there); when the home is its side bar's only node (Workbench), on the first panel of the
// other side bar, folded (the file hides a side bar without the home); else on the home, open.
export function initialState(shape = "rail") {
  const f = featuresFor(shape);
  const home = f.where.home;
  let side = f.home;
  let collapsed = false;
  if (home?.stack) {
    collapsed = home.fold === "sidebar" && f.leftStart === "hide";
  } else {
    const other = BLOCK_IDS.find((id) => f.where[id]?.stack && f.where[id].fold !== home?.fold);
    if (other) {
      side = other;
      collapsed = true;
    }
  }
  return { side, git: GIT_IDS.includes(side) ? side : "changes", page: null, pages: [], collapsed, focus: null };
}

// A command from nextCommand() or run("dg-nav.<cmd>") as an action; null when it is none.
// `close` is resolved by main.js (the shown page's close-page, else the active terminal tab).
export function parseCommand(cmd) {
  const s = String(cmd ?? "").replace(/^dg-nav\./, "");
  if (s === "toggle-side") return { type: "toggle-side" };
  if (s === "close") return { type: "close" };
  if (s.startsWith("view:")) return { type: "view", id: s.slice(5) };
  if (s.startsWith("close-page:")) return { type: "close-page", id: s.slice("close-page:".length) };
  if (s.startsWith("pin-page:")) return { type: "pin-page", id: s.slice("pin-page:".length) };
  return null;
}

// Actions: {type: "view", id, focus?}, {type: "click", id, focus?}, {type: "close-page", id},
// {type: "toggle-side"}, {type: "focus-change"}. `focus` is the {space, tab} to keep when the
// action shows a page. The same object comes back when nothing changes.
// A page opened from the rail is a preview (italic tab, like a file preview): the next page replaces
// it, until pin-page keeps it; leaving it does not close it. `preview` is absent when there is none.
const unpreview = (s) => { const { preview: _p, ...rest } = s; return rest; };
export const settle = (s) => s;

// `collapsed` is the fold of the shown side hidden (in `panel`, the right panel). `view:spaces` and
// `view:chat` mean the home list; when the home is its side bar's only node (`panel`: Spaces is
// always on screen there) its key and a click on it are Terminals. A panel placed off is no side
// and no page: its key changes nothing.
export const reduce = (state, action, shape = "rail") => settle(reduceBase(state, action, shape));

function reduceBase(state, action, shape) {
  const f = featuresFor(shape);
  const s = state ?? initialState(f);
  let id = action?.id;
  const pages = s.pages ?? [];
  const sides = sideIds(f);
  const pageIds = f.pages;
  if ((action?.type === "view" || action?.type === "click") && f.homeKeys.includes(id)) {
    if (!f.where.home?.stack) return reduceBase(s, { ...action, type: "view", id: "terminals" }, shape);
    id = f.home;
    action = { ...action, id };
  }
  switch (action?.type) {
    case "view":
      if (id === "git") return reduce(s, { ...action, id: GIT_IDS.includes(s.git) ? s.git : "changes" }, shape);
      if (sides.includes(id)) {
        return { ...s, side: id, git: GIT_IDS.includes(id) ? id : s.git, collapsed: false };
      }
      if (pageIds.includes(id)) {
        if (s.page === id) return s;
        if (pages.includes(id)) return { ...s, page: id, focus: action.focus ?? null };
        return { ...s, page: id, pages: [...pages.filter((p) => p !== s.preview), id], preview: id, focus: action.focus ?? null };
      }
      if (id === "terminals") return s.page === null ? s : { ...s, page: null, focus: null };
      return s;
    case "click": {
      // The current side icon folds the side bar or opens it again.
      const current = id === "git" ? groupOf(s.side) === "git" : sides.includes(id) && s.side === id;
      if (current) return { ...s, collapsed: !s.collapsed };
      if (id === "git" || sides.includes(id) || pageIds.includes(id)) return reduce(s, { ...action, type: "view" }, shape);
      return s;
    }
    case "close-page": {
      const at = pages.indexOf(id);
      if (at < 0) return s;
      const rest = pages.filter((p) => p !== id);
      if (s.page !== id) return { ...(s.preview === id ? unpreview(s) : s), pages: rest };
      // The shown page closes: its left neighbour, else its right one, else Terminals.
      const next = pages[at - 1] ?? pages[at + 1] ?? null;
      const base = s.preview === id ? unpreview(s) : s;
      return next ? { ...base, pages: rest, page: next } : { ...base, pages: rest, page: null, focus: null };
    }
    case "pin-page":
      return s.preview && s.preview === id ? unpreview(s) : s;
    case "toggle-side":
      return { ...s, collapsed: !s.collapsed };
    case "focus-change":
      return s.page === null ? s : { ...s, page: null, focus: null };
    default:
      return s;
  }
}

// The layout commands that take the window from `prev` to `next`, as [command, args] pairs.
// Only CAPS' branch exists: select in the stack of the shown side (`sidebar-body` or `panel-body`),
// hide and show its fold node (`sidebar` or `panel`), select in `views`. A side bar without the
// home starts hidden on a side the model may not have picked yet, so opening it also selects the
// side's child. A side on the other side bar selects it and shows that fold and leaves the first
// fold as is; a side bar's only node is opened by its fold alone.
export function layoutOps(prev, next, caps = CAPS, shape = "rail") {
  const ops = [];
  if (caps.show !== "select" || caps.collapse !== "hide") return ops;
  const f = featuresFor(shape);
  const from = whereOf(f, prev.side);
  const to = whereOf(f, next.side);
  if (to) {
    const moved = from?.fold !== to.fold;
    const opens = prev.collapsed && !next.collapsed && to.fold !== f.where.home?.fold;
    if (to.stack && (panelOf(next.side) !== panelOf(prev.side) || opens || (moved && !next.collapsed))) {
      ops.push(["layout.select", { stack: to.stack, child: panelOf(next.side) }]);
    }
    if (moved) {
      if (!next.collapsed) ops.push(["layout.show", { id: to.fold }]);
    } else if (next.collapsed !== prev.collapsed) {
      ops.push([next.collapsed ? "layout.hide" : "layout.show", { id: to.fold }]);
    }
  }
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
// and restarts). `prev` (the rail's last state, or rail.state after a restart) breaks the one tie
// the layout can't: the `changes` panel is Files when Files was picked, else Changes. It also
// keeps `git` and `pages`, which the layout doesn't hold. A `views` pick that is not a page
// (Terminals, or an old view id such as `changes`) is Terminals; a page picked outside the rail
// is appended to `pages`. The width is not state: Herdr keeps it (absent in `.state` when it
// equals the file's value, DEFAULT_WIDTH). The shape (or features) picks the stack and fold node
// read; a `prev.side` it can't show (Spaces in `panel`) is ignored. With two side bars, prev.side
// stays while its side bar is visible and still shows it; else the shown side comes from the
// visible one (the right one when both are, unless it shows the home list);
// with none visible, from the one that holds `prev.side`, else the start side. `collapsed` is the
// hidden of that side's fold.
export function stateFromLayout(tree, prev = null, shape = shapeArg(tree)) {
  const f = featuresFor(shape);
  const sides = sideIds(f);
  const prevSide = sides.includes(prev?.side) ? prev.side : null;
  const start = initialState(f).side;
  const folds = foldsOf(f);
  const shownIn = (x) => (x.stack ? findNode(tree, x.stack)?.active : x.lone);
  const holds = (side) => (x) => whereOf(f, side)?.fold === x.fold;
  const visible = folds.filter((x) => !findNode(tree, x.fold)?.hidden);
  // A visible side bar still showing prev.side keeps it (both side bars are on screen).
  const kept = visible.find((x) => holds(prevSide)(x) && shownIn(x) === panelOf(prevSide));
  const from = kept ?? (visible.length > 1
    ? visible.find((x) => x.fold === "panel" && shownIn(x) !== f.home) ?? visible.find((x) => x.fold === "sidebar")
    : visible[0]) ?? folds.find(holds(prevSide)) ?? folds.find(holds(start)) ?? folds[0];
  const active = from ? shownIn(from) : undefined;
  const side = prevSide && panelOf(prevSide) === active ? prevSide
    : sides.includes(active) ? active
      : prevSide ?? start;
  const git = GIT_IDS.includes(side) ? side : GIT_IDS.includes(prev?.git) ? prev.git : "changes";
  const pick = findNode(tree, "views")?.active;
  const pageIds = f.pages;
  const page = pageIds.includes(pick) ? pick : null;
  const known = Array.isArray(prev?.pages) ? prev.pages.filter((p) => pageIds.includes(p)) : [];
  const pages = page !== null && !known.includes(page) ? [...known, page] : known;
  const fold = whereOf(f, side)?.fold ?? from?.fold ?? "sidebar";
  const collapsed = Boolean(findNode(tree, fold)?.hidden);
  const focus = page !== null && prev?.page === page ? prev.focus ?? null : null;
  const state = { side, git, page, pages, collapsed, focus };
  return settle(pages.includes(prev?.preview) ? { ...state, preview: prev.preview } : state);
}

// What dg-nav shares as nav.view: `id` keeps its old meaning for pages (Terminals when none);
// `pages` lists the open page tabs, in open order.
export const navView = (state, at) => ({
  id: state.page ?? "terminals",
  side: state.side,
  collapsed: state.collapsed,
  pages: (state.pages ?? []).map(itemOf).filter(Boolean).map(({ id, label, icon }) => ({ id, label, icon, ...(id === state.preview ? { preview: true } : {}) })),
  at,
});
const pageIds = (v) => (Array.isArray(v?.pages) ? v.pages.map((p) => p?.id + (p?.preview ? "~" : "")).join(",") : "");
export const sameView = (a, b) => Boolean(a && b) && a.id === b.id && a.side === b.side && a.collapsed === b.collapsed
  && pageIds(a) === pageIds(b);

export const tooltipOf = (item) => `${item.label} (Ctrl+Space ${item.key})`;

// Badges.
// - Inbox: needsYou + alerts of shared("inbox.count").
// - Git: no badge; the open-PR count lives on the PRs chip (dg-prs, dg-changes).
// - Spaces: the agents that need you, shared("agents.attention").count (from dg-agents), hidden
//   while the Spaces panel itself is on screen (picked, side bar open, Terminals shown).
// - Usage: a red dot when a status.signals usage item is critical (published by the status bar;
//   absent before that).
const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);
export const inboxBadge = (count) => n(count?.needsYou) + n(count?.alerts);
export function spacesBadge(attention, state) {
  const seen = state?.side === "spaces" && !state?.collapsed && (state?.page ?? null) === null;
  return seen ? 0 : n(attention?.count);
}
export const usageCritical = (signals) => Array.isArray(signals?.usage) && signals.usage.some((u) => u?.level === "critical");
// Chat (chat shape): the blocked agents of shared("herd.blocked") ({"": n, vps: m}, from dg-herd);
// `sel` (space-folders.machine) null sums every machine, else that machine's count.
export function chatBadge(map, sel) {
  if (!map || typeof map !== "object") return 0;
  if (sel == null) return Object.values(map).reduce((sum, v) => sum + n(v), 0);
  return n(map[sel]);
}
