import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { READ, logArgs, parseLog, refArgs, parseRefs, parseNumstat, parseNameStatus, ago, initials, when, hash, pills } from "../mods/dg-changes/git-log.js";

const dir = mkdtempSync(join(tmpdir(), "git-log-"));
const git = (...a) => execFileSync("git", [...a], { cwd: dir, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "Ada Lovelace", GIT_AUTHOR_EMAIL: "a@x", GIT_COMMITTER_NAME: "Ada Lovelace", GIT_COMMITTER_EMAIL: "a@x" } });
git("init", "-q", "-b", "main");
git("config", "commit.gpgsign", "false");
const commit = (file, msg) => { writeFileSync(join(dir, file), `${msg}\n`); git("add", "."); git("commit", "-q", "-m", msg); };
commit("a.txt", "first");
git("checkout", "-q", "-b", "feat");
commit("b.txt", "feat\tone é中");
git("checkout", "-q", "main");
commit("c.txt", "main two");
git("merge", "-q", "--no-ff", "-m", "merge feat", "feat");
git("tag", "v1");

test("parseLog reads real log output, newest first, with merge parents and odd subjects", () => {
  const commits = parseLog(git(...READ, ...logArgs(50)));
  assert.equal(commits.length, 4);
  assert.equal(commits[0].subject, "merge feat");
  assert.equal(commits[0].parents.length, 2);
  assert.equal(commits[0].author, "Ada Lovelace");
  assert.ok(commits.some((c) => c.subject === "feat\tone é中"));
  assert.equal(commits.at(-1).parents.length, 0);
});

test("parseRefs reads branches and tag", () => {
  const refs = parseRefs(git(...READ, ...refArgs));
  assert.deepEqual(refs.heads.map((h) => h.name).sort(), ["feat", "main"]);
  assert.deepEqual(refs.tags.map((t) => t.name), ["v1"]);
  const main = refs.heads.find((h) => h.name === "main");
  assert.equal(main.checkedOut, true);
  assert.equal(refs.tags[0].sha, main.sha);
});

test("parseNameStatus and parseNumstat read a merge-free commit's files", () => {
  const sha = parseLog(git(...READ, ...logArgs(50))).find((c) => c.subject === "main two").sha;
  const ns = parseNameStatus(git("diff-tree", "-r", "--no-commit-id", "--name-status", "-z", "--no-renames", sha));
  assert.deepEqual(ns, [{ mark: "A", path: "c.txt" }]);
  const num = parseNumstat(git("diff-tree", "-r", "--no-commit-id", "--numstat", "-z", "--no-renames", sha));
  assert.deepEqual(num, { "c.txt": { add: 1, del: 0, binary: false } });
});

test("pills: current head first, synced remote hidden, tag included", () => {
  const sha = "a".repeat(40);
  const refs = {
    heads: [{ name: "feat", sha, upstream: null }, { name: "main", sha, upstream: "origin/main" }],
    remotes: [{ name: "origin/main", sha }, { name: "origin/other", sha }],
    tags: [{ name: "v1", sha }],
  };
  const list = pills(refs, { branch: "main", head: sha }).get(sha);
  assert.deepEqual(list.map((p) => p.name), ["main", "feat", "origin/other", "v1"]);
  assert.equal(list[0].current, true);
  assert.equal(list[0].kind, "branch");
  assert.equal(list.find((p) => p.name === "v1").kind, "tag");
});

test("pills: detached HEAD gets a HEAD pill", () => {
  const sha = "b".repeat(40);
  const list = pills({ heads: [], remotes: [], tags: [] }, { branch: null, head: sha }).get(sha);
  assert.deepEqual(list, [{ kind: "detached", name: "HEAD", current: true }]);
});

test("edges", () => {
  assert.deepEqual(parseLog(""), []);
  assert.equal(initials("dependabot[bot]"), "DE");
  assert.equal(initials("Ada Lovelace"), "AL");
  assert.equal(ago(0), "");
  assert.equal(ago(1000, 1000 + 3 * 3600), "3h");
  assert.equal(when(0), "");
  assert.equal(typeof hash("x"), "string");
});
