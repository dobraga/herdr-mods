// Builds the dg-workbench-layout tree from a plain "placements" object, and reads one back.
// Pure: no imports, so node tests load it. This file is byte-copied into
// dg-settings/mods/dg-settings/compose.js (dg-settings/tests/compose-copy.test.mjs guards the
// copy); edit it here only.
//
// Placements:
//   { nav: "rail" | "railR" | "top" | "off", list: "spaces" | "chat", header: boolean,
//     server: "top" | "foot" | "rail", profile: "top" | "foot" | "rail", buttons: "foot" | "rail",
//     leftStart: "show" | "hide", place: { home, git, tasks, inbox, notes, skills, usage, dashboard } }
// `server` and `profile` place the two pickers, `buttons` Settings and Add machine. An old `selector`
// (both pickers) and an old `switcher` key ("rail" | "head" | "foot" | "sidebar") still read.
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
    nav: "railR", list: "spaces", header: true, server: "top", profile: "top", buttons: "rail", leftStart: "show",
    place: { home: "left", git: "right", tasks: "right", inbox: "right", notes: "right", skills: "right", usage: "main", dashboard: "off" },
  },
  rail: {
    nav: "rail", list: "spaces", header: true, server: "top", profile: "top", buttons: "rail", leftStart: "show",
    place: { home: "left", git: "left", tasks: "left", inbox: "left", notes: "left", skills: "main", usage: "main", dashboard: "main" },
  },
  chat: {
    nav: "rail", list: "chat", header: false, server: "rail", profile: "rail", buttons: "rail", leftStart: "show",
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

// Marks for a host that holds each picker or not (`want`: { server, profile } booleans): a picker
// needs one when `want` differs from the old reading `chat`. Both → `selector`, one → its own.
function marks(want, chat) {
  const s = want.server !== chat;
  const p = want.profile !== chat;
  if (s && p) return { selector: !chat };
  if (s) return { server: !chat };
  if (p) return { profile: !chat };
  return {};
}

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
  // An old `selector` moves both pickers; a valid `server` or `profile` wins over it.
  const both = pick(r.selector, SELECTORS,
    legacy && list === "chat" ? (legacy === "head" ? "top" : legacy) : d.server);
  let server = pick(r.server, SELECTORS, both);
  let profile = pick(r.profile, SELECTORS, both);
  if (nav !== "rail" && nav !== "railR") {
    if (server === "rail") server = "foot";
    if (profile === "rail") profile = "foot";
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
  return { nav, list, header, server, profile, buttons, leftStart, place };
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
    // a foot row holds the buttons, and the pickers in a Chat home. A picker that differs gets a
    // mark (see marks).
    const chat = o.list === "chat";
    const head = chat && (o.server === "top" || o.profile === "top")
      ? [row(SIDEBAR_HEAD, "head", { buttons: false, ...marks({ server: o.server === "top", profile: o.profile === "top" }, chat) })]
      : [];
    let foot = [];
    if (o.buttons === "foot" || o.server === "foot" || o.profile === "foot") {
      const props = {};
      if (o.buttons !== "foot") props.buttons = false;
      Object.assign(props, marks({ server: o.server === "foot", profile: o.profile === "foot" }, chat));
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
  const railMarks = marks({ server: o.server === "rail", profile: o.profile === "rail" }, o.list === "chat");
  if (o.list !== "chat" && Object.keys(railMarks).length) rail.content.props = railMarks;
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

// Where a layout tree draws each picker (server and profile) and the buttons (Settings and Add
// machine): { server, profile: "head" | "foot" | "rail" | "list", buttons: "head" | "foot" | "rail" }.
// The old reading, which a host without marks follows: a head or foot row holds the buttons, and
// the pickers in a Chat home; the rail holds the buttons when no row does, and the pickers in a
// Chat home when no row does; `"list"` is a Spaces home, whose pills dg-spaces draws. Marks
// override it: `buttons: false` on a row, `server` / `profile` / `selector` (both) `true | false`
// on a row or on the rail; a per-picker mark wins over `selector`.
export function hostsOf(tree) {
  const chat = find(tree, "chat") !== null;
  const node = (id) => find(tree, id)?.node ?? null;
  const p = (n) => n?.content?.props ?? {};
  const head = node("sidebar-head");
  const foot = node("sidebar-foot");
  const rail = node("rail");
  const buttons = head && p(head).buttons !== false ? "head"
    : foot && p(foot).buttons !== false ? "foot" : "rail";
  const hostOf = (k) => {
    const v = (n) => p(n)[k] ?? p(n).selector ?? chat;
    return head && v(head) ? "head" : foot && v(foot) ? "foot" : rail && v(rail) ? "rail" : "list";
  };
  return { server: hostOf("server"), profile: hostOf("profile"), buttons };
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
    server: hosts.server === "head" || hosts.server === "list" ? "top" : hosts.server,
    profile: hosts.profile === "head" || hosts.profile === "list" ? "top" : hosts.profile,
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
