import { test } from "node:test";
import assert from "node:assert/strict";
import { lastLine, parseShortstat, prFor, forgeOf, taskCounts, usageOf, prRows, summary } from "../mods/dg-dashboard/live.js";
import { prAttention } from "../../dg-status-bar/mods/dg-status-bar/pr-attention.js";

const RULE = "─".repeat(40);
const NOW = 1_700_000_000_000;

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

test("parseShortstat: files, additions and deletions; empty is zeros", () => {
  assert.deepEqual(parseShortstat(" 3 files changed, 10 insertions(+), 2 deletions(-)\n"), { files: 3, add: 10, del: 2 });
  assert.deepEqual(parseShortstat(" 1 file changed, 1 insertion(+)\n"), { files: 1, add: 1, del: 0 });
  assert.deepEqual(parseShortstat(" 1 file changed, 4 deletions(-)"), { files: 1, add: 0, del: 4 });
  assert.deepEqual(parseShortstat(""), { files: 0, add: 0, del: 0 });
  assert.deepEqual(parseShortstat(undefined), { files: 0, add: 0, del: 0 });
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

test("taskCounts: the latest run per task; stale or missing is null", () => {
  const runs = [
    { task: "t1", name: "One", status: "failed", started: "s1" },
    { task: "t1", status: "failed" },
    { task: "t2", status: "done" },
    { task: "t2", status: "failed" },
    { task: "t3", status: "waiting" },
    { task: "t4", status: "running" },
  ];
  const c = taskCounts({ at: NOW - 1000, runs }, NOW);
  assert.deepEqual([c.failing, c.waiting, c.running], [1, 1, 1]);
  assert.deepEqual(c.rows.map((r) => [r.task, r.name, r.status]), [["t1", "One", "failed"], ["t3", "t3", "waiting"], ["t4", "t4", "running"]]);
  assert.equal(taskCounts({ at: NOW - 90001, runs }, NOW), null);
  assert.notEqual(taskCounts({ at: NOW - 90000, runs }, NOW), null);
  assert.equal(taskCounts(undefined, NOW), null);
  assert.equal(taskCounts({ at: NOW, runs: "x" }, NOW), null);
  const many = Array.from({ length: 9 }, (_, i) => ({ task: `k${i}`, status: "failed" }));
  const m = taskCounts({ at: NOW, runs: many }, NOW);
  assert.equal(m.failing, 9);
  assert.equal(m.rows.length, 5);
});

test("usageOf: an updatedAt over 10 minutes old gives null", () => {
  const d = (u) => ({ updatedAt: u, claude: { fiveHour: { utilization: 40 }, sevenDay: { utilization: 70 } } });
  assert.deepEqual(usageOf(d(NOW - 1000), NOW, ""), { fiveHour: 40, sevenDay: 70 });
  assert.equal(usageOf(d(NOW - 600001), NOW, ""), null);
  assert.equal(usageOf(null, NOW, ""), null);
  assert.deepEqual(usageOf({ updatedAt: NOW, claude: {} }, NOW, ""), { fiveHour: null, sevenDay: null });
});

test("usageOf: another machine gives null; the empty machine is local", () => {
  const d = { updatedAt: NOW, machine: "box", claude: { fiveHour: { utilization: 1 }, sevenDay: { utilization: 2 } } };
  assert.equal(usageOf(d, NOW, ""), null);
  assert.notEqual(usageOf(d, NOW, "box"), null);
  assert.notEqual(usageOf({ ...d, machine: undefined }, NOW, ""), null);
});

const fixture = {
  prs: [
    { key: "1", title: "rev", repoShort: "r", number: 1, isReviewRequested: true, isMine: false },
    { key: "2", title: "mine", repoShort: "r", number: 2, isReviewRequested: true, isMine: true },
    { key: "3", title: "ci", repoShort: "r", number: 3, ciState: "failure" },
    { key: "4", title: "chg", repoShort: "r", number: 4, reviewState: "changes_requested", ciState: "failure" },
    { key: "5", title: "ok", repoShort: "r", number: 5, ciState: "success" },
  ],
};

test("prRows: keeps the PRs that pr-attention counts, on one fixture", () => {
  const rows = prRows(fixture);
  assert.deepEqual(rows.map((r) => r.key), ["1", "3", "4"]);
  assert.equal(rows.length, prAttention(fixture).attention);
  assert.deepEqual(rows[0], { key: "1", title: "rev", repoShort: "r", number: 1, reason: "review" });
  assert.equal(prRows(fixture, 2).length, 2);
  assert.deepEqual(prRows(null), []);
});

test("summary: missing keys give null, never 0", () => {
  const empty = summary({ now: NOW });
  for (const v of Object.values(empty)) assert.equal(v, null);
  const agents = [{ status: "blocked" }, { status: "done" }, { status: "working" }, { status: "working" }];
  const s = summary({
    agents, now: NOW,
    tasks: { at: NOW, runs: [{ task: "a", status: "failed" }, { task: "b", status: "waiting" }] },
    prs: { attention: 4 }, inbox: { needsYou: 2 }, usage: { fiveHour: 30, sevenDay: 80 },
  });
  assert.deepEqual(s, { blocked: 1, waiting: 1, working: 2, idle: 0, failing: 1, approvals: 1, prs: 4, inbox: 2, usage: 80 });
  assert.equal(summary({ agents: [], tasks: { at: NOW - 100000, runs: [] }, now: NOW }).failing, null, "stale tasks");
  assert.equal(summary({ agents: [], now: NOW }).idle, 0, "no agents is a real 0");
});
