import { test } from "node:test";
import assert from "node:assert/strict";
import { spaceForPr, profilesOf, forgeFor } from "../mods/dg-prs/space-match.js";

const pr = { provider: "github", repo: "Owner/Repo", sourceBranch: "feat/x" };
const k = "github:owner/repo::feat/x";
const branches = { "3": { machine: "", keys: [k] }, "vps/4": { machine: "vps", keys: [k] } };

test("spaceForPr picks by machine and active id", () => {
  assert.equal(spaceForPr(pr, branches, "", undefined), "3");
  assert.equal(spaceForPr(pr, branches, "vps", undefined), "vps/4");
  assert.equal(spaceForPr(pr, branches, null, "vps/4"), "vps/4");
  assert.equal(spaceForPr(pr, branches, null, undefined), "3");
});

test("spaceForPr no match", () => {
  assert.equal(spaceForPr({ ...pr, sourceBranch: "other" }, branches, null, "3"), null);
});

test("profilesOf", () => {
  const L = [{ id: "l" }], R = [{ id: "r" }], D = [{ id: "d" }];
  const sf = { "": { profiles: L }, vps: { profiles: R } };
  assert.equal(profilesOf(sf, "vps", D), R);
  assert.equal(profilesOf(sf, "x", D), L);
  assert.equal(profilesOf({}, null, D), D);
});

test("forgeFor", () => {
  const s = { machine: "vps" };
  assert.equal(forgeFor(null, "vps"), null);
  assert.equal(forgeFor(s, null), s);
  assert.equal(forgeFor(s, "vps"), s);
  assert.equal(forgeFor(s, ""), null);
  const o = {};
  assert.equal(forgeFor(o, ""), o);
});
