import { test } from "node:test";
import assert from "node:assert/strict";
import { sameTarget, retarget } from "../mods/dg-changes/slots.js";

const base = { root: "/r", path: "a.js", kind: "diff", on: "main", stage: null };

test("same root/path/kind/on/stage without commit matches (today's behaviour)", () => {
  assert.equal(sameTarget({ ...base }, { ...base }), true);
  assert.equal(sameTarget({ ...base, path: "b.js" }, { ...base }), false);
});

test("staged vs changes do not match", () => {
  const staged = { ...base, stage: "staged" };
  const changes = { ...base, stage: "changes" };
  assert.equal(sameTarget(staged, changes), false);
  assert.equal(sameTarget(staged, { ...staged }), true);
});

test("two commit targets with different sha do not match", () => {
  const a = { ...base, stage: "commit", commit: { sha: "aaa", from: null, title: "x" } };
  const b = { ...base, stage: "commit", commit: { sha: "bbb", from: null, title: "x" } };
  assert.equal(sameTarget(a, b), false);
  assert.equal(sameTarget(a, { ...a, commit: { sha: "aaa" } }), true);
});

test("on undefined equals null", () => {
  const slot = { root: "/r", path: "a.js", kind: "diff", stage: null };
  assert.equal(sameTarget(slot, { ...base, on: null }), true);
  assert.equal(sameTarget({ ...base, on: undefined }, { ...base, on: null }), true);
});

test("retarget of a non-commit target sets commit: null", () => {
  const out = retarget({ ...base, name: "a.js" });
  assert.equal(out.commit, null);
  assert.deepEqual(out, { kind: "diff", path: "a.js", root: "/r", on: "main", stage: null, name: "a.js", commit: null });
});

test("retarget keeps the commit of a commit target", () => {
  const commit = { sha: "abc", from: null, title: "t" };
  assert.deepEqual(retarget({ ...base, stage: "commit", commit }).commit, commit);
});
