import { test } from "node:test";
import assert from "node:assert/strict";
import { rule, reach, deepest } from "../mods/dg-spaces/rules.js";

test("rule: ~, absolute, bare name at any depth, * is one folder name, trailing slash ignored", () => {
  assert.ok(rule("~/code").test("/home/ana/code/app"));
  assert.ok(rule("~/code").test("/Users/bo/code"));
  assert.ok(!rule("~/code").test("/home/ana/codebase"));
  assert.ok(rule("/srv/x/").test("/srv/x/y"));
  assert.ok(rule("wbso-ai").test("/a/b/wbso-ai/c"));
  assert.ok(!rule("wbso-ai").test("/a/xwbso-ai"));
  assert.ok(rule("~/work/*/api").test("/home/u/work/acme/api"));
  assert.ok(!rule("~/work/*/api").test("/home/u/work/a/b/api"));
  assert.equal(rule("  "), null);
  assert.equal(rule("~/code"), rule("~/code")); // memoized
});

test("reach/deepest: the deeper rule wins, the first on a tie, none matches 0", () => {
  const shallow = { id: "s", match: "~/code" }, deep = { id: "d", match: "~/code/client" }, other = { id: "o", match: "~/docs" };
  const path = "/home/u/code/client/app";
  assert.ok(reach(deep, path) > reach(shallow, path));
  assert.equal(reach(other, path), 0);
  assert.equal(reach(shallow, ""), 0);
  assert.equal(deepest([shallow, deep, other], (f) => reach(f, path)), "d");
  assert.equal(deepest([other], (f) => reach(f, path)), null);
  assert.equal(deepest([{ id: "a", match: "~/code" }, { id: "b", match: "~/code" }], (f) => reach(f, path)), "a");
});
