import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { diffArgs, countSpec, slotKey } from "../mods/dg-file-view/diff-args.js";

// The inline expression main.js used before diff-args.js existed.
const old = (slot, rel, whole, head) => ["--literal-pathspecs", "diff", "--full-index", "--src-prefix=a/", "--dst-prefix=b/", "--no-renames", ...(whole ? ["-U100000"] : []), ...(slot.stage === "staged" ? ["--cached"] : slot.stage === "changes" ? [] : head ? ["HEAD"] : []), "--no-ext-diff", "--no-textconv", "--no-color", "--", rel];

test("non-commit args equal the old inline arrays", () => {
  for (const stage of ["staged", "changes", null, undefined])
    for (const whole of [false, true])
      for (const hasHead of [false, true])
        assert.deepEqual(diffArgs({ stage }, "a b.txt", { whole, hasHead }), old({ stage }, "a b.txt", whole, hasHead));
  assert.deepEqual(diffArgs({ stage: "staged" }, "f", { whole: false, hasHead: true }).slice(6, 7), ["--cached"]);
  assert.ok(diffArgs({ stage: null }, "f", { hasHead: true }).includes("HEAD"));
});

test("slotKey for non-commit slots is the old format", () => {
  const s = { kind: "diff", root: "/r", path: "a.js", on: null, stage: "staged" };
  assert.equal(slotKey(s), "diff:/r:a.js::staged");
  assert.equal(slotKey({ ...s, on: "h", stage: undefined }), "diff:/r:a.js:h:");
  assert.equal(slotKey({ ...s, commit: { sha: "abc", from: "def" }, stage: "commit" }), "diff:/r:a.js::commit:abc");
});

test("countSpec", () => {
  assert.equal(countSpec({ stage: "staged" }, "a/b"), ":a/b");
  assert.equal(countSpec({ stage: "commit", commit: { sha: "abc", from: "d" } }, "a/b"), "abc:a/b");
  assert.equal(countSpec({ stage: "changes" }, "a/b"), null);
  assert.equal(countSpec({ stage: null }, "a/b"), null);
});

test("whole adds -U100000 for commit slots", () => {
  const slot = { stage: "commit", commit: { sha: "S", from: "F" } };
  const a = diffArgs(slot, "x", { whole: true });
  assert.deepEqual(a, ["--literal-pathspecs", "diff", "--full-index", "--src-prefix=a/", "--dst-prefix=b/", "--no-renames", "-U100000", "--no-ext-diff", "--no-textconv", "--no-color", "F", "S", "--", "x"]);
  assert.ok(!diffArgs(slot, "x", {}).includes("-U100000"));
});

const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8" }).trim();
function repo() {
  const d = mkdtempSync(join(tmpdir(), "fv-da-"));
  git(d, "init", "-q");
  git(d, "config", "user.email", "t@t");
  git(d, "config", "user.name", "t");
  git(d, "config", "commit.gpgsign", "false");
  writeFileSync(join(d, "a.txt"), "one\ntwo\n");
  writeFileSync(join(d, "b.txt"), "b\n");
  git(d, "add", ".");
  git(d, "commit", "-qm", "c1");
  const c1 = git(d, "rev-parse", "HEAD");
  writeFileSync(join(d, "a.txt"), "one\nTWO\n");
  git(d, "commit", "-qam", "c2");
  return { d, c1, c2: git(d, "rev-parse", "HEAD") };
}

test("commit args in a temp repo give that commit's hunk", () => {
  const { d, c1, c2 } = repo();
  const out = git(d, ...diffArgs({ stage: "commit", commit: { sha: c2, from: c1 } }, "a.txt", {}));
  assert.match(out, /^-two$/m);
  assert.match(out, /^\+TWO$/m);
});

test("root commit with empty-tree from shows the file as all added", () => {
  const { d, c1 } = repo();
  const empty = git(d, "hash-object", "-t", "tree", "/dev/null");
  const out = git(d, ...diffArgs({ stage: "commit", commit: { sha: c1, from: empty } }, "a.txt", {}));
  assert.match(out, /^\+one$/m);
  assert.match(out, /^\+two$/m);
  assert.doesNotMatch(out, /^-[^-]/m);
});

test("a file not changed in that commit gives empty output", () => {
  const { d, c1, c2 } = repo();
  assert.equal(git(d, ...diffArgs({ stage: "commit", commit: { sha: c2, from: c1 } }, "b.txt", {})), "");
});
