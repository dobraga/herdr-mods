import { test } from "node:test";
import assert from "node:assert/strict";
import { hiddenBy } from "../mods/dg-files/ignore.js";

test("hides listed names and globs, keeps others", () => {
  const h = hiddenBy({ ignoreEverywhere: true, quickOpenIgnore: ["node_modules", "*.pyc"] });
  assert.equal(h("node_modules"), true);
  assert.equal(h("a.pyc"), true);
  assert.equal(h("src"), false);
});

test("toggle off hides nothing", () => {
  const h = hiddenBy({ ignoreEverywhere: false, quickOpenIgnore: ["node_modules"] });
  assert.equal(h("node_modules"), false);
});

test("undefined settings: toggle on with the default list", () => {
  const h = hiddenBy(undefined);
  assert.equal(h("node_modules"), true);
  assert.equal(h(".git"), true);
  assert.equal(h("x.pyc"), true);
  assert.equal(h("src"), false);
});

test("quickOpenIgnore not an array falls back to the default list", () => {
  const h = hiddenBy({ quickOpenIgnore: "node_modules" });
  assert.equal(h("__pycache__"), true);
  assert.equal(h("src"), false);
});

test("empty list hides nothing", () => {
  const h = hiddenBy({ quickOpenIgnore: [] });
  assert.equal(h("node_modules"), false);
  assert.equal(h(".git"), false);
});

test("trailing slash and whitespace are stripped", () => {
  const h = hiddenBy({ quickOpenIgnore: [" build/ "] });
  assert.equal(h("build"), true);
  assert.equal(h("rebuild"), false);
});

test(".git is still hidden by the default list", () => {
  assert.equal(hiddenBy({})(".git"), true);
});

test("a literal ? in an ignore entry is not a regex quantifier", () => {
  const hidden = hiddenBy({ ignoreEverywhere: true, quickOpenIgnore: ["*.py?"] });
  assert.equal(hidden("x.py"), false);
  assert.equal(hidden("x.py?"), true);
});
