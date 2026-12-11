// The layout file is the contract dg-nav drives: these checks read it as JSON only,
// so they pass whether or not the mods it names (dg-usage, dg-dashboard) are installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { VIEW_IDS, defaults, navHeight } from "../mods/dg-nav/nav.js";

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

test("the old right panel is gone: no node id starts with panel", () => {
  const panelIds = all(root).map((n) => n.id).filter((id) => /^panel/.test(id));
  assert.deepEqual(panelIds, []);
});

test("a nav block with mod dg-nav sits right after brand, sized for the default nav", () => {
  const sidebar = find("sidebar");
  assert.deepEqual(childIds(sidebar), ["brand", "nav", "sidebar-lists", "sidebar-footer"]);
  const nav = find("nav");
  assert.equal(nav.type, "block");
  assert.equal(nav.content?.mod, "dg-nav");
  assert.equal(nav.size?.px, navHeight(defaults()));
  assert.equal(nav.window_drag, true, "a drag area on every view (the tab bar's goes with the Terminals view)");
});

test("work is the views stack above the status bar", () => {
  const work = find("work");
  assert.equal(work.type, "column");
  assert.deepEqual(childIds(work), ["views", "status"]);
  assert.equal(find("status").content?.mod, "dg-status-bar");
});

test("views: a stack of decision 2's children, in order, each with its mod", () => {
  const views = find("views");
  assert.equal(views.type, "stack");
  assert.equal(views.active, "terminals");
  assert.deepEqual(childIds(views), VIEW_IDS);
  const mods = Object.fromEntries(views.children.filter((c) => c.type === "block").map((c) => [c.id, c.content?.mod]));
  assert.deepEqual(mods, {
    changes: "dg-changes", prs: "dg-prs", tasks: "dg-tasks", inbox: "dg-inbox",
    dashboard: "dg-dashboard", usage: "dg-usage", skills: "dg-skills",
  });
  for (const c of views.children.filter((c) => c.id !== "terminals")) assert.equal(c.content?.props, undefined, c.id);
});

test("terminals: the dg-tabs bar over work-body (the terminal pane and the side split)", () => {
  const terminals = find("terminals");
  assert.equal(terminals.type, "column");
  assert.deepEqual(childIds(terminals), ["tabs", "work-body"]);
  assert.equal(find("tabs").content?.mod, "dg-tabs");
  assert.equal(find("tabs").window_drag, true);
  assert.deepEqual(childIds(find("work-body")), ["main", "side"]);
  assert.equal(find("main").content?.tab, "active");
});

test("side: hidden 368 px column holding dg-changes with props.side === true", () => {
  const side = find("side");
  assert.equal(side.type, "column");
  assert.equal(side.hidden, true);
  assert.equal(side.size?.px, 368);
  assert.equal(side.children.length, 1);
  assert.equal(side.children[0].content?.mod, "dg-changes");
  assert.equal(side.children[0].content?.props?.side, true);
});

test("each layout node id is unique", () => {
  const ids = all(root).map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("keys: ctrl-space 1..8 open the views in the default order; ctrl-shift-e stays a split", () => {
  VIEW_IDS.forEach((id, i) => assert.equal(keys.global[`ctrl-space ${i + 1}`], `dg-nav.view:${id}`));
  assert.equal(keys.global["ctrl-shift-e"], "pane.split:down");
  assert.equal(keys.global["ctrl-shift-f"], "dg-tabs.search");
});

test("the gallery copies match setup/ (tools/sync-layout.sh)", () => {
  assert.equal(readFileSync(`${repo}dg-workbench-layout/layouts/dg-workbench-layout.json`, "utf8"), text);
  const k = readFileSync(`${repo}setup/keys.json`, "utf8").replace(/"layout:main-folders"/g, '"layout:dg-workbench-layout"');
  assert.equal(readFileSync(`${repo}dg-workbench-layout/keys.json`, "utf8"), k);
});
