import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutShape, layoutTarget } from "../mods/dg-settings/layout-pick.js";

const rail = { id: "root", children: [{ id: "rail" }, { id: "sidebar" }] };
const panel = { id: "root", children: [{ id: "work", children: [{ id: "nav" }, { id: "panel", children: [{ id: "panel-body" }] }] }] };

test("layoutShape reads the tree", () => {
  assert.equal(layoutShape(rail), "rail");
  assert.equal(layoutShape(panel), "panel");
  assert.equal(layoutShape({}), null);
  assert.equal(layoutShape(null), null);
  assert.equal(layoutShape({ children: [{ id: "panel-body" }] }), null);
});

test("layoutTarget maps names between shapes", () => {
  assert.equal(layoutTarget("dg-workbench-layout", "panel"), "dg-workbench-layout-panel");
  assert.equal(layoutTarget("dg-workbench-layout-panel", "rail"), "dg-workbench-layout");
  assert.equal(layoutTarget("main-folders", "panel"), "main-folders-panel");
  assert.equal(layoutTarget("dg-workbench-layout", "rail"), "dg-workbench-layout");
  assert.equal(layoutTarget("dg-workbench-layout-panel", "panel"), "dg-workbench-layout-panel");
  assert.equal(layoutTarget(null, "panel"), "dg-workbench-layout-panel");
});
