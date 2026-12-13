import { test } from "node:test";
import assert from "node:assert/strict";
import { lastLine, prFor, forgeOf } from "../mods/dg-herd/live.js";

const RULE = "─".repeat(40);

test("lastLine: the last line above the input box", () => {
  const screen = ["some text", "more text", "✻ Worked for 3s", "", RULE, "❯ ", RULE, "  ? for shortcuts", "  model: x"].join("\n");
  assert.equal(lastLine(screen), "✻ Worked for 3s");
});

test("lastLine: a screen without rules gives its last non-blank line", () => {
  assert.equal(lastLine("a\n  b  \n\n\n"), "b");
  assert.equal(lastLine(""), "");
  assert.equal(lastLine(null), "");
  assert.equal(lastLine("x".repeat(20), 10), "x".repeat(9) + "…");
  assert.equal(lastLine(`a\n${RULE}\nb`), "b", "one rule does not cut");
});

const prs = [
  { key: "a", sourceBranch: "feat/x", localPath: "/home/u/repo", number: 1 },
  { key: "b", sourceBranch: "feat/x", localPath: "/home/u/other", number: 2 },
  { key: "c", sourceBranch: "main", localPath: "/home/u/repo", number: 3 },
];

test("prFor: same branch and a checkout under the folder", () => {
  assert.equal(prFor(prs, "feat/x", "/home/u/repo").key, "a");
  assert.equal(prFor(prs, "feat/x", "/home/u/repo/sub/dir").key, "a");
  assert.equal(prFor(prs, "feat/x", "/home/u/repo2"), null, "a sibling prefix is not a parent");
  assert.equal(prFor(prs, "feat/x", "/elsewhere"), null, "no fallback to a single match");
  assert.equal(prFor(prs, "feat/y", "/home/u/repo"), null);
});

test("prFor: no branch or a default branch gives null", () => {
  for (const b of [null, "", "main", "master", "HEAD", "(detached)"]) assert.equal(prFor(prs, b, "/home/u/repo"), null);
  assert.equal(prFor(undefined, "feat/x", "/home/u/repo"), null);
});

test("forgeOf: a forge state of another machine gives null; the empty machine is local", () => {
  const st = { machine: "box", prs: [] };
  assert.equal(forgeOf(st, "box"), st);
  assert.equal(forgeOf(st, ""), null);
  assert.equal(forgeOf({ prs: [] }, "") !== null, true);
  assert.equal(forgeOf({ machine: "" }, "") !== null, true);
  assert.equal(forgeOf(null, ""), null);
});
