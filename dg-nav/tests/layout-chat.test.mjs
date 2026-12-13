// The Chat layout is a contract dg-nav and dg-tabs drive: these checks read it as JSON only,
// so they pass whether or not the mods it names are installed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { shapeOf } from "../mods/dg-nav/nav.js";
import { layoutShape } from "../../dg-settings/mods/dg-settings/layout-pick.js";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const text = readFileSync(`${repo}setup/main-folders-chat.json`, "utf8");
const root = JSON.parse(text);

function all(node, out = []) {
  if (!node || typeof node !== "object") return out;
  out.push(node);
  for (const c of node.children ?? []) all(c, out);
  return out;
}
const find = (id) => all(root).find((n) => n.id === id);
const childIds = (n) => (n?.children ?? []).map((c) => c.id);

test("root: rail, sidebar, work in order", () => {
  assert.equal(root.type, "row");
  assert.deepEqual(childIds(root), ["rail", "sidebar", "work"]);
});

test("rail: a 44 px dg-nav block, pinned, window drag", () => {
  const rail = find("rail");
  assert.equal(rail.type, "block");
  assert.deepEqual(rail.size, { px: 44 });
  assert.equal(rail.min, 44);
  assert.equal(rail.max, 44);
  assert.equal(rail.window_drag, true);
  assert.equal(rail.content.mod, "dg-nav");
});

test("sidebar: 300 px resizable column, chrome, one stack on chat", () => {
  const side = find("sidebar");
  assert.equal(side.type, "column");
  assert.deepEqual(side.size, { px: 300 });
  assert.equal(side.min, 220);
  assert.equal(side.max, 480);
  assert.equal(side.background, "chrome");
  assert.equal(side.resizable, true);
  assert.deepEqual(childIds(side), ["sidebar-body"]);
  const body = find("sidebar-body");
  assert.equal(body.type, "stack");
  assert.equal(body.active, "chat");
  assert.deepEqual(childIds(body), ["chat", "changes", "prs", "tasks"]);
  assert.deepEqual(body.children.map((c) => c.content.mod), ["dg-herd", "dg-changes", "dg-prs", "dg-tasks"]);
  assert.deepEqual(find("chat").content.props, { role: "list" });
});

test("work: tab bar, views, status row", () => {
  assert.equal(find("work").type, "column");
  assert.deepEqual(childIds(find("work")), ["tabs", "views", "status-row"]);
  const tabs = find("tabs");
  assert.deepEqual(tabs.size, { px: 42 });
  assert.equal(tabs.window_drag, true);
  assert.equal(tabs.content.mod, "dg-tabs");
  assert.deepEqual(tabs.content.props, { newMenu: "dg-herd" });
});

test("views: a stack on terminals with the single child terminals, showing the active tab's panes", () => {
  const views = find("views");
  assert.equal(views.type, "stack");
  assert.equal(views.active, "terminals");
  assert.deepEqual(views.size, { weight: 1 });
  assert.deepEqual(childIds(views), ["terminals"]);
  assert.deepEqual(childIds(find("terminals")), ["work-body"]);
  assert.deepEqual(childIds(find("work-body")), ["main"]);
  assert.equal(find("main").content.tab, "active");
});

test("status-row: 28 px, status (weight 1) and ports (56 px, no props)", () => {
  const row = find("status-row");
  assert.equal(row.type, "row");
  assert.deepEqual(row.size, { px: 28 });
  assert.deepEqual(childIds(row), ["status", "ports"]);
  assert.equal(find("status").content.mod, "dg-status-bar");
  assert.deepEqual(find("status").size, { weight: 1 });
  assert.equal(find("ports").content.mod, "dg-ports");
  assert.deepEqual(find("ports").size, { px: 56 });
  assert.equal(find("ports").content.props, undefined);
});

test("the mods named in the tree and in floating are exactly the Chat set", () => {
  const mods = new Set(all(root).map((n) => n.content?.mod).filter(Boolean));
  for (const f of root.floating ?? []) if (f.content?.mod) mods.add(f.content.mod);
  const header = find("main").content.pane?.header?.content?.mod;
  if (header) mods.add(header);
  assert.deepEqual([...mods].sort(), ["dg-changes", "dg-herd", "dg-nav", "dg-ports", "dg-prs", "dg-session-restore", "dg-status-bar", "dg-tabs", "dg-tasks", "new-chat", "pane"]);
});

test("shape: dg-nav reads it as chat, dg-settings reads it as chat", () => {
  assert.equal(shapeOf(root), "chat");
  assert.equal(layoutShape(root), "chat");
});

test("the gallery copy equals the setup file", () => {
  assert.equal(readFileSync(`${repo}dg-workbench-layout/layouts/dg-workbench-layout-chat.json`, "utf8"), text);
});

test("keys: the chat section exists in both keys files with the four bindings", () => {
  const want = {
    "ctrl-space 1": "dg-nav.view:chat",
    "ctrl-tab": "dg-tabs.next",
    "ctrl-shift-tab": "dg-tabs.prev",
    "ctrl-p": "dg-tabs.quickopen",
  };
  const setup = JSON.parse(readFileSync(`${repo}setup/keys.json`, "utf8"));
  const gallery = JSON.parse(readFileSync(`${repo}dg-workbench-layout/keys.json`, "utf8"));
  assert.deepEqual(setup["layout:main-folders-chat"], want);
  assert.deepEqual(gallery["layout:dg-workbench-layout-chat"], want);
});
