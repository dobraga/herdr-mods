// Builds the dg-workbench-layout tree from a plain "placements" object, and reads one back.
// Pure: no imports, so node tests load it. This file is byte-copied into
// dg-settings/mods/dg-settings/compose.js (dg-settings/tests/compose-copy.test.mjs guards the
// copy); edit it here only.
//
// Placements:
//   { nav: "rail" | "railR" | "top" | "off", list: "spaces" | "chat", header: boolean,
//     selector: "top" | "foot" | "rail", buttons: "foot" | "rail", leftStart: "show" | "hide",
//     place: { home, git, tasks, inbox, notes, skills, usage, dashboard } }
// `selector` places the server and profile pickers, `buttons` Settings and Add machine. An old
// `switcher` key ("rail" | "head" | "foot" | "sidebar") still reads: normalize turns it into the two.
// The fragments below are copied from today's setup/main-folders*.json (the fixtures in
// dg-nav/tests/fixtures); the presets rebuild those files exactly.

export const LAYOUT_NAME = "dg-workbench-layout";

// Old layout names and the preset each one becomes.
export const LEGACY = {
  "dg-workbench-layout-rail": "rail",
  "dg-workbench-layout-chat": "chat",
  "dg-workbench-layout-panel": "workbench",
};

// Where each panel may sit.
export const PANELS = {
  home: ["left", "right"],
  git: ["left", "right", "off"],
  tasks: ["left", "right", "off"],
  inbox: ["left", "right", "off"],
  notes: ["left", "right", "off"],
  skills: ["left", "right", "main", "off"],
  usage: ["main", "off"],
  dashboard: ["main", "off"],
};

export const PRESETS = {
  workbench: {
    nav: "railR", list: "spaces", header: true, selector: "top", buttons: "rail", leftStart: "show",
    place: { home: "left", git: "right", tasks: "right", inbox: "right", notes: "right", skills: "right", usage: "main", dashboard: "off" },
  },
  rail: {
    nav: "rail", list: "spaces", header: true, selector: "top", buttons: "rail", leftStart: "show",
    place: { home: "left", git: "left", tasks: "left", inbox: "left", notes: "left", skills: "main", usage: "main", dashboard: "main" },
  },
  chat: {
    nav: "rail", list: "chat", header: false, selector: "rail", buttons: "rail", leftStart: "show",
    place: { home: "left", git: "left", tasks: "left", inbox: "off", notes: "off", skills: "off", usage: "off", dashboard: "off" },
  },
};

const NAVS = ["rail", "railR", "top", "off"];
const LISTS = ["spaces", "chat"];
const SELECTORS = ["top", "foot", "rail"];
const BUTTONS = ["foot", "rail"];
const LEFT_STARTS = ["show", "hide"];

const clone = (x) => JSON.parse(JSON.stringify(x));

// ---- repair rules -------------------------------------------------------------------------

const pick = (v, allowed, dflt) => (allowed.includes(v) ? v : dflt);

export function normalize(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const rp = r.place && typeof r.place === "object" ? r.place : {};
  const d = PRESETS.workbench;
  const nav = pick(r.nav, NAVS, d.nav);
  const list = pick(r.list, LISTS, d.list);
  const header = typeof r.header === "boolean" ? r.header : true;
  // An old `switcher` key reads as the two options; a valid new key wins over it.
  const legacy = r.switcher === "sidebar" ? "foot" : ["rail", "head", "foot"].includes(r.switcher) ? r.switcher : null;
  let buttons = pick(r.buttons, BUTTONS, legacy ? (legacy === "rail" ? "rail" : "foot") : d.buttons);
  let selector = pick(r.selector, SELECTORS,
    legacy && list === "chat" ? (legacy === "head" ? "top" : legacy) : d.selector);
  if (nav !== "rail" && nav !== "railR") {
    if (selector === "rail") selector = "foot";
    if (buttons === "rail") buttons = "foot";
  }
  let leftStart = pick(r.leftStart, LEFT_STARTS, d.leftStart);
  const side = (v, dflt) => (v === "main" ? "left" : pick(v, ["left", "right", "off"], dflt));
  const place = {
    home: pick(rp.home, ["left", "right"], "left"),
    git: side(rp.git, d.place.git),
    tasks: side(rp.tasks, d.place.tasks),
    inbox: side(rp.inbox, d.place.inbox),
    notes: side(rp.notes, d.place.notes),
    skills: pick(rp.skills, PANELS.skills, d.place.skills),
    usage: pick(rp.usage, ["main", "off"], "main"),
    dashboard: pick(rp.dashboard, ["main", "off"], d.place.dashboard),
  };
  const anyLeft = [place.home, place.git, place.tasks, place.inbox, place.notes, place.skills].includes("left");
  if (leftStart === "hide" && !anyLeft) leftStart = "show";
  return { nav, list, header, selector, buttons, leftStart, place };
}

// ---- fragments (verbatim from today's layout files) --------------------------------------

const ROOT = {
  id: "root",
  toast: "dg-desktop-toast",
  cloned_from: { name: "main", version: "0.1.10" },
  type: "row",
  titlebar: "none",
  traffic_lights: [12, 16],
  background: "canvas",
  terminal_padding: [14, 12],
  divider: { width: 1, color: "border" },
  children: [],
  terminal_menu: "chat-menu",
  floating: [
    {
      id: "new-chat-commands", edge: "bottom", align: "start",
      content: { mod: "new-chat", props: { role: "commands" } },
    },
    {
      id: "session-restore", edge: "bottom", align: "end",
      content: { mod: "dg-session-restore" },
    },
  ],
};

const RAIL = {
  id: "rail", type: "block", size: { px: 44 }, min: 44, max: 44, window_drag: true,
  content: { mod: "dg-nav" },
};

// A head or foot row of dg-nav with its marks (see sideBar); no marks is the old reading.
const row = (base, part, props) => {
  const node = clone(base);
  node.content.props = { part, ...props };
  return node;
};

const BRAND = {
  id: "brand", type: "block", size: { px: 46 }, window_drag: true,
  content: { mod: "dg-workspace-chrome" },
};

const SIDEBAR_LISTS = {
  id: "sidebar-lists", type: "column",
  children: [
    { id: "spaces", type: "block", size: { weight: 1 }, min: 90, content: { mod: "dg-spaces" } },
    { id: "agents", type: "block", size: { weight: 1 }, min: 90, content: { mod: "dg-agents" } },
  ],
};

const CHAT = {
  id: "chat", type: "block",
  content: { mod: "dg-herd", props: { role: "list" } },
};

const SIDEBAR_FOOT = {
  id: "sidebar-foot", type: "block", size: { px: 36 },
  content: { mod: "dg-nav", props: { part: "foot" } },
};

const SIDEBAR_HEAD = {
  id: "sidebar-head", type: "block", size: { px: 36 },
  content: { mod: "dg-nav", props: { part: "head" } },
};

const NAV = {
  id: "nav", type: "block", size: { px: 300 }, window_drag: true,
  content: { mod: "dg-nav" },
};

const WINCTL = {
  id: "winctl", type: "block", size: { px: 88 }, window_drag: true,
  content: { mod: "dg-nav", props: { part: "window" } },
};

const TERMINALS = {
  id: "terminals", type: "column",
  children: [
    {
      id: "work-body", type: "row", padding: 8, gap: 8,
      children: [
        {
          id: "main", type: "block",
          content: {
            tab: "active",
            pane: {
              gap: 8, radius: 10, background: "background", lone: true,
              border: { width: 1, color: "border" },
              focus: { width: 1, color: "accent" },
              header: { content: { mod: "pane" }, height: 30, position: "top", reveal: "always" },
            },
          },
        },
      ],
    },
  ],
};

const STATUS_ROW = {
  id: "status-row", type: "row", size: { px: 28 },
  children: [
    { id: "status", type: "block", size: { weight: 1 }, content: { mod: "dg-status-bar" } },
    { id: "ports", type: "block", size: { px: 56 }, content: { mod: "dg-ports" } },
  ],
};

const MODS = {
  changes: "dg-changes", prs: "dg-prs", tasks: "dg-tasks", inbox: "dg-inbox", notes: "dg-notes", skills: "dg-skills",
  usage: "dg-usage", dashboard: "dg-dashboard",
};
const panelBlock = (id) => ({ id, type: "block", content: { mod: MODS[id] } });

// ---- tree building ------------------------------------------------------------------------

function homeNode(o) {
  if (o.list === "chat") {
    if (!o.header) return clone(CHAT);
    return { id: "chat", type: "column", children: [clone(BRAND), { ...clone(CHAT), id: "herd" }] };
  }
  const children = [];
  if (o.header) children.push(clone(BRAND));
  children.push(clone(SIDEBAR_LISTS));
  return { id: "spaces", type: "column", children };
}

// One side bar ("left" = id sidebar, "right" = id panel), or null when nothing sits in it.
function sideBar(o, side, home) {
  const pl = o.place;
  const nodes = [];
  if (pl.home === side) nodes.push(home);
  if (pl.git === side) nodes.push(panelBlock("changes"), panelBlock("prs"));
  if (pl.tasks === side) nodes.push(panelBlock("tasks"));
  if (pl.inbox === side) nodes.push(panelBlock("inbox"));
  if (pl.notes === side) nodes.push(panelBlock("notes"));
  if (pl.skills === side) nodes.push(panelBlock("skills"));
  if (!nodes.length) return null;
  const isHome = pl.home === side;
  const left = side === "left";
  const stackId = left ? "sidebar-body" : "panel-body";
  const stack = () => ({
    id: stackId, type: "stack", active: isHome ? home.id : nodes[0].id, children: nodes,
  });
  let children = left && nodes.length === 1 ? [nodes[0]] : [stack()];
  if (isHome) {
    // Marks on the rows only where they differ from the old reading (see hostsOf): a head row
    // holds the pickers in a Chat home (never in a Spaces home, whose top is dg-spaces' pills);
    // a foot row holds the buttons, and the pickers in a Chat home.
    const chat = o.list === "chat";
    const head = chat && o.selector === "top" ? [row(SIDEBAR_HEAD, "head", { buttons: false })] : [];
    let foot = [];
    if (o.buttons === "foot" || o.selector === "foot") {
      const props = {};
      if (o.buttons !== "foot") props.buttons = false;
      if (o.selector === "foot" && !chat) props.selector = true;
      if (o.selector !== "foot" && chat) props.selector = false;
      foot = [row(SIDEBAR_FOOT, "foot", props)];
    }
    if (left && nodes.length === 1 && home.type === "column") {
      home.children = [...head, ...home.children, ...foot];
    } else {
      children = [...head, ...children, ...foot];
    }
  }
  const bar = { id: left ? "sidebar" : "panel", type: "column" };
  const hidden = left ? o.leftStart === "hide" : !isHome;
  if (hidden) bar.hidden = true;
  if (isHome) {
    bar.size = { px: o.list === "chat" ? 300 : 280 };
    bar.min = 220;
    bar.max = 480;
    bar.background = "chrome";
  } else {
    bar.size = { px: 368 };
    bar.min = 280;
    bar.max = 900;
  }
  bar.resizable = true;
  bar.children = children;
  return bar;
}

export function compose(options) {
  const o = normalize(options);
  const pl = o.place;
  const home = homeNode(o);
  const leftBar = sideBar(o, "left", home);
  const rightBar = sideBar(o, "right", home);

  const tabsProps = {};
  if (o.nav === "top") tabsProps.window = false;
  if (o.list === "chat") tabsProps.newMenu = "dg-herd";
  const tabsContent = { mod: "dg-tabs" };
  if (Object.keys(tabsProps).length) tabsContent.props = tabsProps;

  const work = [];
  if (o.nav === "top") {
    work.push({
      id: "topbar", type: "row", size: { px: 42 },
      children: [
        { id: "tabs", type: "block", size: { weight: 1 }, window_drag: true, content: tabsContent },
        clone(NAV),
        clone(WINCTL),
      ],
    });
  } else {
    work.push({ id: "tabs", type: "block", size: { px: 42 }, window_drag: true, content: tabsContent });
  }

  const pages = ["dashboard", "usage", "skills"].filter((id) => pl[id] === "main").map(panelBlock);
  const views = {
    id: "views", type: "stack", active: "terminals", size: { weight: 1 },
    children: [clone(TERMINALS), ...pages],
  };
  work.push(rightBar
    ? { id: "body", type: "row", size: { weight: 1 }, children: [views, rightBar] }
    : views);
  work.push(clone(STATUS_ROW));

  const children = [];
  const rail = clone(RAIL);
  if (o.selector === "rail" && o.list !== "chat") rail.content.props = { selector: true };
  if (o.nav === "rail") children.push(rail);
  if (leftBar) children.push(leftBar);
  children.push({ id: "work", type: "column", resizable: false, children: work });
  if (o.nav === "railR") children.push(rail);

  const root = clone(ROOT);
  root.children = children;
  return root;
}

export function layoutText(o) {
  return JSON.stringify(compose(o), null, 2) + "\n";
}

// ---- reading back -------------------------------------------------------------------------

// First node with this id in document order, with the ids of its ancestors; null when absent.
function find(node, id, path = []) {
  if (!node || typeof node !== "object") return null;
  if (node.id === id) return { node, path };
  if (!Array.isArray(node.children)) return null;
  const next = [...path, node.id];
  for (const c of node.children) {
    const hit = find(c, id, next);
    if (hit) return hit;
  }
  return null;
}

function slotOf(tree, ids) {
  for (const id of ids) {
    const hit = find(tree, id);
    if (!hit) continue;
    if (hit.path.includes("views")) return "main";
    if (hit.path.includes("panel")) return "right";
    if (hit.path.includes("sidebar")) return "left";
  }
  return "off";
}

// Where a layout tree draws the pickers (server and profile) and the buttons (Settings and Add
// machine): { selector: "head" | "foot" | "rail" | "list", buttons: "head" | "foot" | "rail" }.
// The old reading, which a host without marks follows: a head or foot row holds the buttons, and
// the pickers in a Chat home; the rail holds the buttons when no row does, and the pickers in a
// Chat home when no row does; `"list"` is a Spaces home, whose pills dg-spaces draws. Marks
// override it: `buttons: false` on a row, `selector: true | false` on a row or on the rail.
export function hostsOf(tree) {
  const chat = find(tree, "chat") !== null;
  const node = (id) => find(tree, id)?.node ?? null;
  const p = (n) => n?.content?.props ?? {};
  const head = node("sidebar-head");
  const foot = node("sidebar-foot");
  const rail = node("rail");
  const buttons = head && p(head).buttons !== false ? "head"
    : foot && p(foot).buttons !== false ? "foot" : "rail";
  const selector = head && (p(head).selector ?? chat) ? "head"
    : foot && (p(foot).selector ?? chat) ? "foot"
    : rail && (p(rail).selector ?? chat) ? "rail" : "list";
  return { selector, buttons };
}

// The placements a layout tree holds, or null when it is not a dg-workbench-layout tree
// (Herdr's own and personal layouts are left alone). Read the file, not layout(): layout()
// carries clicks such as a folded side bar.
export function optionsOf(tree) {
  if (!tree || typeof tree !== "object") return null;
  const has = (id) => find(tree, id) !== null;
  if (!has("work") || !has("views")) return null;
  if (!(has("rail") || has("nav") || has("sidebar-head") || has("sidebar-foot"))) return null;
  const kids = Array.isArray(tree.children) ? tree.children : [];
  let nav = "off";
  if (has("rail")) nav = kids.length && kids[kids.length - 1].id === "rail" ? "railR" : "rail";
  else if (has("nav")) nav = "top";
  const sidebar = find(tree, "sidebar");
  const hosts = hostsOf(tree);
  return normalize({
    nav,
    list: has("chat") ? "chat" : "spaces",
    header: has("brand"),
    selector: hosts.selector === "head" || hosts.selector === "list" ? "top" : hosts.selector,
    buttons: hosts.buttons === "head" ? "foot" : hosts.buttons,
    leftStart: sidebar && sidebar.node.hidden === true ? "hide" : "show",
    place: {
      home: slotOf(tree, ["spaces", "chat"]),
      git: slotOf(tree, ["changes"]),
      tasks: slotOf(tree, ["tasks"]),
      inbox: slotOf(tree, ["inbox"]),
      notes: slotOf(tree, ["notes"]),
      skills: slotOf(tree, ["skills"]),
      usage: slotOf(tree, ["usage"]),
      dashboard: slotOf(tree, ["dashboard"]),
    },
  });
}

function same(a, b) {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => k in b && same(a[k], b[k]));
}

// The preset name equal to these placements, else null.
export function presetOf(o) {
  for (const name of Object.keys(PRESETS)) if (same(PRESETS[name], o)) return name;
  return null;
}
