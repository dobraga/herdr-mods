import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutShape, layoutTarget } from "../mods/dg-settings/layout-pick.js";

const rail = { id: "root", children: [{ id: "rail" }, { id: "sidebar" }] };
const panel = { id: "root", children: [{ id: "work", children: [{ id: "nav" }, { id: "panel", children: [{ id: "panel-body" }] }] }] };
const chat = { id: "root", children: [{ id: "rail" }, { id: "sidebar", children: [{ id: "sidebar-body", children: [{ id: "chat" }] }] }, { id: "work" }] };

test("layoutShape reads the tree", () => {
  assert.equal(layoutShape(rail), "rail");
  assert.equal(layoutShape(panel), "panel");
  assert.equal(layoutShape(chat), "chat");
  assert.equal(layoutShape({}), null);
  assert.equal(layoutShape(null), null);
  assert.equal(layoutShape({ children: [{ id: "panel-body" }] }), null);
});

test("layoutTarget maps names between shapes", () => {
  assert.equal(layoutTarget("dg-workbench-layout", "rail"), "dg-workbench-layout-rail");
  assert.equal(layoutTarget("dg-workbench-layout-rail", "panel"), "dg-workbench-layout");
  assert.equal(layoutTarget("main-folders", "rail"), "main-folders-rail");
  assert.equal(layoutTarget("dg-workbench-layout", "panel"), "dg-workbench-layout");
  assert.equal(layoutTarget("dg-workbench-layout-rail", "rail"), "dg-workbench-layout-rail");
  assert.equal(layoutTarget("dg-workbench-layout-rail", "chat"), "dg-workbench-layout-chat");
  assert.equal(layoutTarget("dg-workbench-layout-chat", "panel"), "dg-workbench-layout");
  assert.equal(layoutTarget("dg-workbench-layout-chat", "rail"), "dg-workbench-layout-rail");
  assert.equal(layoutTarget("dg-workbench-layout-chat", "chat"), "dg-workbench-layout-chat");
});

test("layoutTarget edge: legacy -panel names and no name", () => {
  assert.equal(layoutTarget("dg-workbench-layout-panel", "rail"), "dg-workbench-layout-rail");
  assert.equal(layoutTarget("dg-workbench-layout-panel", "panel"), "dg-workbench-layout");
  assert.equal(layoutTarget(null, "rail"), "dg-workbench-layout-rail");
  assert.equal(layoutTarget(null, "panel"), "dg-workbench-layout");
});
