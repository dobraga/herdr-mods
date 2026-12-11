// The layout file is the contract dg-nav drives: these checks read it as JSON only,
// so they pass whether or not the mods it names (dg-usage, dg-dashboard) are installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { ITEMS, PAGE_IDS, panelOf, SIDE_IDS, DEFAULT_WIDTH } from "../mods/dg-nav/nav.js";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const text = readFileSync(`${repo}setup/main-folders.json`, "utf8");
const root = JSON.parse(text);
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

test("work is the views stack above the status bar", () => {
  const work = find("work");
  assert.equal(work.type, "column");
  assert.deepEqual(childIds(work), ["views", "status"]);
  assert.equal(find("status").content?.mod, "dg-status-bar");
});

test("views: terminals then the pages, each page with its mod", () => {
  const views = find("views");
  assert.equal(views.type, "stack");
  assert.equal(views.active, "terminals");
  assert.deepEqual(childIds(views), ["terminals", ...PAGE_IDS]);
  const mods = Object.fromEntries(views.children.filter((c) => c.type === "block").map((c) => [c.id, c.content?.mod]));
  assert.deepEqual(mods, { dashboard: "dg-dashboard", usage: "dg-usage", skills: "dg-skills" });
});

test("terminals: the dg-tabs bar over work-body, which holds only the terminal pane", () => {
  const terminals = find("terminals");
  assert.equal(terminals.type, "column");
  assert.deepEqual(childIds(terminals), ["tabs", "work-body"]);
  assert.equal(find("tabs").content?.mod, "dg-tabs");
  assert.equal(find("tabs").window_drag, true);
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

test("keys: ctrl-space 1..9 in rail order, 0 folds the side bar, no Terminals key", () => {
  ITEMS.forEach((item) => assert.equal(keys.global[`ctrl-space ${item.key}`], `dg-nav.view:${item.id}`));
  assert.equal(keys.global["ctrl-space 0"], "dg-nav.toggle-side");
  assert.ok(!Object.values(keys.global).includes("dg-nav.view:terminals"));
  assert.equal(keys.global["ctrl-shift-e"], "pane.split:down");
  assert.equal(keys.global["ctrl-shift-f"], "dg-tabs.search");
});

test("the gallery copies match setup/ (tools/sync-layout.sh)", () => {
  assert.equal(readFileSync(`${repo}dg-workbench-layout/layouts/dg-workbench-layout.json`, "utf8"), text);
  const k = readFileSync(`${repo}setup/keys.json`, "utf8").replace(/"layout:main-folders"/g, '"layout:dg-workbench-layout"');
  assert.equal(readFileSync(`${repo}dg-workbench-layout/keys.json`, "utf8"), k);
});
