// The layout file is the contract dg-nav drives: these checks read it as JSON only,
// so they pass whether or not the mods it names (dg-usage, dg-dashboard) are installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ITEMS, PAGE_IDS, panelOf, SIDE_IDS, DEFAULT_WIDTH } from "../mods/dg-nav/nav.js";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const text = readFileSync(`${repo}setup/main-folders-rail.json`, "utf8");
const root = JSON.parse(text);
const textB = readFileSync(`${repo}setup/main-folders.json`, "utf8");
const rootB = JSON.parse(textB);
const keys = JSON.parse(readFileSync(`${repo}setup/keys.json`, "utf8"));

function all(node, out = []) {
  if (!node || typeof node !== "object") return out;
  out.push(node);
  for (const c of node.children ?? []) all(c, out);
  return out;
}
const find = (id) => all(root).find((n) => n.id === id);
const childIds = (n) => (n?.children ?? []).map((c) => c.id);

test("root: rail, sidebar, work in order", () => {
  assert.deepEqual(childIds(root), ["rail", "sidebar", "work"]);
});

test("rail: a 44 px dg-nav block with window_drag, pinned so a drag can't widen it", () => {
  const rail = find("rail");
  assert.equal(rail.type, "block");
  assert.equal(rail.size?.px, 44);
  assert.equal(rail.min, 44);
  assert.equal(rail.max, 44);
  assert.equal(rail.window_drag, true);
  assert.equal(rail.content?.mod, "dg-nav");
});

test("sidebar: a resizable column, 280 px, min 220, max 480, holding the stack sidebar-body", () => {
  const sidebar = root.children[1];
  assert.equal(sidebar.id, "sidebar");
  assert.equal(sidebar.type, "column");
  assert.equal(sidebar.size?.px, DEFAULT_WIDTH);
  assert.equal(sidebar.min, 220);
  assert.equal(sidebar.max, 480);
  assert.equal(sidebar.resizable, true);
  assert.equal(sidebar.hidden, undefined);
  assert.deepEqual(childIds(sidebar), ["sidebar-body"]);
});

test("sidebar-body: a stack of one panel per side id, each with its mod", () => {
  const body = find("sidebar-body");
  assert.equal(body.type, "stack");
  assert.equal(body.active, "spaces");
  assert.deepEqual(childIds(body), ["spaces", "changes", "prs", "tasks", "inbox"]);
  assert.deepEqual([...new Set(SIDE_IDS.map(panelOf))], childIds(body));
  const mods = Object.fromEntries(body.children.filter((c) => c.type === "block").map((c) => [c.id, c.content?.mod]));
  assert.deepEqual(mods, { changes: "dg-changes", prs: "dg-prs", tasks: "dg-tasks", inbox: "dg-inbox" });
  for (const c of body.children) assert.equal(c.content?.props, undefined, c.id);
});

test("the spaces panel: brand (dg-workspace-chrome) over sidebar-lists (dg-spaces, dg-agents)", () => {
  const spaces = find("sidebar-body").children[0];
  assert.equal(spaces.type, "column");
  assert.deepEqual(childIds(spaces), ["brand", "sidebar-lists"]);
  const brand = spaces.children[0];
  assert.equal(brand.content?.mod, "dg-workspace-chrome");
  assert.equal(brand.content?.props, undefined);
  assert.equal(brand.window_drag, true);
  assert.deepEqual(spaces.children[1].children.map((c) => [c.id, c.content?.mod]), [["spaces", "dg-spaces"], ["agents", "dg-agents"]]);
});

test("exactly one dg-changes block", () => {
  assert.equal(all(root).filter((n) => n.content?.mod === "dg-changes").length, 1);
});

test("work is the tab bar, the views stack, then the status bar", () => {
  const work = find("work");
  assert.equal(work.type, "column");
  assert.deepEqual(childIds(work), ["tabs", "views", "status-row"]);
  assert.deepEqual(childIds(find("status-row")), ["status", "ports"]);
  assert.equal(find("status").content?.mod, "dg-status-bar");
  assert.equal(find("ports").content?.mod, "dg-ports");
});

test("tabs: a 42 px dg-tabs block with window_drag, above every view (pages are drawn under it)", () => {
  const tabs = find("work").children[0];
  assert.equal(tabs.id, "tabs");
  assert.equal(tabs.type, "block");
  assert.equal(tabs.size?.px, 42);
  assert.equal(tabs.window_drag, true);
  assert.equal(tabs.content?.mod, "dg-tabs");
});

test("views: terminals then the pages, each page with its mod", () => {
  const views = find("views");
  assert.equal(views.type, "stack");
  assert.equal(views.active, "terminals");
  assert.deepEqual(childIds(views), ["terminals", ...PAGE_IDS]);
  const mods = Object.fromEntries(views.children.filter((c) => c.type === "block").map((c) => [c.id, c.content?.mod]));
  assert.deepEqual(mods, { dashboard: "dg-dashboard", usage: "dg-usage", skills: "dg-skills" });
});

test("terminals: only work-body, which holds only the terminal pane", () => {
  const terminals = find("terminals");
  assert.equal(terminals.type, "column");
  assert.deepEqual(childIds(terminals), ["work-body"]);
  assert.deepEqual(childIds(find("work-body")), ["main"]);
  assert.equal(find("main").content?.tab, "active");
});

test("old nodes are gone: nav, side, side-changes, sidebar-footer, panel*", () => {
  const ids = all(root).map((n) => n.id);
  for (const id of ["nav", "side", "side-changes", "sidebar-footer"]) assert.ok(!ids.includes(id), id);
  assert.deepEqual(ids.filter((id) => /^panel/.test(id)), []);
});

// The spaces panel (a sidebar-body child, named after its side id) holds the dg-spaces block,
// also `spaces`, as the spike's tree did. Any other repeated id is a mistake.
test("node ids are unique except the spaces panel and its dg-spaces block", () => {
  const ids = all(root).map((n) => n.id);
  const dup = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
  assert.deepEqual(dup, ["spaces"]);
  assert.equal(ids.filter((id) => id === "spaces").length, 2);
});

test("keys: ctrl-space 1..8 in rail order, 9 is Git on PRs, 0 folds the side bar, no Terminals key", () => {
  ITEMS.forEach((item) => assert.equal(keys.global[`ctrl-space ${item.key}`], `dg-nav.view:${item.id}`));
  assert.deepEqual(ITEMS.map((i) => i.key), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(keys.global["ctrl-space 3"], "dg-nav.view:git");
  assert.equal(keys.global["ctrl-space 9"], "dg-nav.view:prs");
  assert.equal(keys.global["ctrl-space 0"], "dg-nav.toggle-side");
  assert.ok(!Object.values(keys.global).includes("dg-nav.view:terminals"));
  assert.equal(keys.global["ctrl-shift-e"], "pane.split:down");
  assert.equal(keys.global["ctrl-shift-f"], "dg-tabs.search");
});

test("keys: ctrl-w and ctrl-shift-w run dg-nav.close (the shown page tab, else the terminal tab)", () => {
  assert.equal(keys.global["ctrl-w"], "dg-nav.close");
  assert.equal(keys.global["ctrl-shift-w"], "dg-nav.close");
});

test("the gallery copies match setup/ (tools/sync-layout.sh)", () => {
  assert.equal(readFileSync(`${repo}dg-workbench-layout/layouts/dg-workbench-layout-rail.json`, "utf8"), text);
  assert.equal(readFileSync(`${repo}dg-workbench-layout/layouts/dg-workbench-layout.json`, "utf8"), textB);
  const k = readFileSync(`${repo}setup/keys.json`, "utf8").replace(/"layout:main-folders"/g, '"layout:dg-workbench-layout"').replace(/"layout:main-folders-rail"/g, '"layout:dg-workbench-layout-rail"').replace(/"layout:main-folders-chat"/g, '"layout:dg-workbench-layout-chat"');
  assert.equal(readFileSync(`${repo}dg-workbench-layout/keys.json`, "utf8"), k);
});

// Layout B: Spaces on the left, tools in a right panel, dg-nav as a strip in the tab bar.
const findB = (id) => all(rootB).find((n) => n.id === id);
const modsOf = (r) => all(r).map((n) => n.content?.mod).filter(Boolean);

test("layout B: root sidebar + work, no rail; sidebar holds brand and the lists", () => {
  assert.deepEqual(childIds(rootB), ["sidebar", "work"]);
  assert.equal(findB("rail"), undefined);
  assert.deepEqual(childIds(findB("sidebar")), ["spaces"]);
  const lists = all(findB("sidebar")).find((n) => n.id === "sidebar-lists");
  assert.deepEqual(childIds(findB("sidebar").children[0]), ["brand", "sidebar-lists", "sidebar-foot"]);
  const foot = findB("sidebar-foot");
  assert.equal(foot.content.mod, "dg-nav");
  assert.equal(foot.content.props.part, "foot");
  assert.deepEqual(lists.children.map((c) => c.content.mod), ["dg-spaces", "dg-agents"]);
});

test("layout B: work = topbar (tabs + 264 px nav strip), body (views + hidden panel), status", () => {
  assert.deepEqual(childIds(findB("work")), ["topbar", "body", "status-row"]);
  const top = findB("topbar");
  assert.deepEqual(childIds(top), ["tabs", "nav", "winctl"]);
  assert.equal(findB("winctl").content.props.part, "window");
  assert.equal(findB("tabs").content.props.window, false);
  const tabs = findB("tabs");
  assert.equal(tabs.content.mod, "dg-tabs");
  assert.equal(tabs.window_drag, true);
  const nav = findB("nav");
  assert.equal(nav.content.mod, "dg-nav");
  assert.equal(nav.size.px, 264);
  assert.equal(nav.window_drag, true);
  assert.deepEqual(childIds(findB("body")), ["views", "panel"]);
  assert.deepEqual(childIds(findB("views")), ["terminals", "dashboard", "usage"]);
});

test("layout B: the panel is hidden, 368 px, 280..900, with the five tool blocks", () => {
  const panel = findB("panel");
  assert.equal(panel.hidden, true);
  assert.equal(panel.size.px, 368);
  assert.equal(panel.min, 280);
  assert.equal(panel.max, 900);
  const pb = findB("panel-body");
  assert.equal(pb.type, "stack");
  assert.equal(pb.active, "changes");
  assert.deepEqual(childIds(pb), ["changes", "prs", "tasks", "inbox", "skills"]);
  assert.deepEqual(pb.children.map((c) => c.content.mod), ["dg-changes", "dg-prs", "dg-tasks", "dg-inbox", "dg-skills"]);
});

test("layout B: block ids are unique, no new mod, views (without Skills), skills and status equal A's", () => {
  const ids = all(rootB).filter((n) => n.type === "block").map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length);
  const modsA = new Set(modsOf(root));
  for (const m of modsOf(rootB)) assert.ok(modsA.has(m), `${m} is not a mod of layout A`);
  const viewsA = find("views");
  assert.deepEqual(findB("views"), { ...viewsA, children: viewsA.children.filter((c) => c.id !== "skills") });
  assert.deepEqual(findB("skills"), find("skills"));
  assert.deepEqual(findB("status-row"), find("status-row"));
  for (const r of [root, rootB]) assert.equal(modsOf(r).filter((m) => m === "dg-skills").length, 1);
});

test("keys: layout:main-folders-rail has the same entries in the same order as layout:main-folders", () => {
  const a = keys["layout:main-folders"];
  const b = keys["layout:main-folders-rail"];
  assert.ok(a && b);
  assert.deepEqual(Object.entries(b), Object.entries(a));
});
