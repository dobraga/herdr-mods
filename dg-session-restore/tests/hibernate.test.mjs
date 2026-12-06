import { test } from "node:test";
import assert from "node:assert/strict";
import { blocker, parseSettings, parseAutoResume, parseActivity, parseHibernated, wakeTargets, childBlocks } from "../mods/dg-session-restore/hibernate.js";

const SID = "11111111-2222-3333-4444-555555555555";
const FG = 9001; // Claude pid
const SH = 4000; // shell pid
const CWD = "/home/u/src/proj";
const MIN = 60000;
const NOW = 10_000_000_000;

const settings = { enabled: true, idleMinutes: 30 };
const row = (o = {}) => ({ address: "tAAA", agent: "claude-code", state: "live", status: "idle", ...o });
const info = (o = {}) => ({
  address: "tAAA", cwd: CWD, pid: SH, state: "live",
  foreground: { argv: ["claude"], cwd: CWD, name: "claude", pid: FG },
  labels: { "herdr.space": "spX", "herdr.tab": "tbX", where: "proj / 1" },
  ...o,
});
const session = (o = {}) => ({ cwd: CWD, pid: FG, sessionId: SID, status: "idle", statusUpdatedAt: NOW - 45 * MIN, ...o });
const MCP = [
  "bun run /home/u/.claude/plugins/revu/src/cli.ts mcp",
  "node -e require('x')",
].join("\n");
const input = (o = {}) => ({
  settings, row: row(), info: info(), session: session(), focusedTab: "tbY",
  lastFocusedAt: NOW - 45 * MIN, now: NOW, children: MCP, subagentRecent: false, ...o,
});

test("off by default", () => {
  const off = { enabled: false, idleMinutes: 30 };
  assert.deepEqual(parseSettings(null), off);
  assert.deepEqual(parseSettings("{not json"), off);
  assert.deepEqual(parseSettings("{}"), off);
  assert.deepEqual(parseSettings('{"hibernate":{"enabled":"yes"}}'), off);
  assert.deepEqual(parseSettings('{"hibernate":{"enabled":true,"idleMinutes":7}}'), { enabled: true, idleMinutes: 30 });
  assert.deepEqual(parseSettings('{"hibernate":{"enabled":true,"idleMinutes":10},"other":1}'), { enabled: true, idleMinutes: 10 });
  assert.equal(blocker(input({ settings: parseSettings(null) })), "off");
});

test("auto-resume is on unless switched off", () => {
  assert.equal(parseAutoResume(null), true);
  assert.equal(parseAutoResume("{not json"), true);
  assert.equal(parseAutoResume("{}"), true);
  assert.equal(parseAutoResume('{"autoResume":"no"}'), true);
  assert.equal(parseAutoResume('{"autoResume":false,"hibernate":{"enabled":true}}'), false);
});

test("eligible idle unfocused session", () => {
  assert.equal(blocker(input()), null);
  assert.equal(blocker(input({ children: "" })), null);
});

test("focused tab blocks", () => {
  assert.equal(blocker(input({ focusedTab: "tbX" })), "focused");
  assert.equal(blocker(input({ focusedTab: null })), "focused");
  assert.equal(blocker(input({ focusedTab: undefined })), "focused");
});

test("recently focused blocks", () => {
  assert.equal(blocker(input({ lastFocusedAt: NOW - 5 * MIN })), "recently-focused");
  assert.equal(blocker(input({ lastFocusedAt: NOW - 30 * MIN })), null);
});

test("working or unseen done blocks", () => {
  assert.equal(blocker(input({ row: row({ status: "working" }) })), "not-idle");
  assert.equal(blocker(input({ row: row({ status: "done" }) })), "not-idle");
});

test("busy or recently idle session blocks", () => {
  assert.equal(blocker(input({ session: session({ status: "busy" }) })), "busy");
  assert.equal(blocker(input({ session: session({ statusUpdatedAt: NOW - 5 * MIN }) })), "busy");
  assert.equal(blocker(input({ session: session({ pid: FG + 1 }) })), "busy");
  assert.equal(blocker(input({ session: session({ cwd: null }) })), "busy");
  assert.equal(blocker(input({ session: null })), "busy");
});

test("running shell or monitor blocks", () => {
  const sh = "/usr/bin/zsh -c source /home/u/.claude/shell-snapshots/snapshot-zsh-1-x.sh && eval 'sleep 10'";
  assert.equal(childBlocks(`${MCP}\n${sh}`), true);
  assert.equal(childBlocks(MCP), false);
  assert.equal(blocker(input({ children: `${MCP}\n${sh}` })), "running-shell");
  assert.equal(blocker(input({ children: null })), "running-shell");
});

test("recent subagent blocks", () => {
  assert.equal(blocker(input({ subagentRecent: true })), "subagent");
  assert.equal(blocker(input({ subagentRecent: undefined })), "subagent");
  assert.equal(blocker(input({ subagentRecent: null })), "subagent");
});

test("no tab label blocks", () => {
  assert.equal(blocker(input({ info: info({ labels: { "herdr.space": "spX" } }) })), "no-tab");
  assert.equal(blocker(input({ info: info({ labels: { "herdr.tab": "tbX" } }) })), "no-tab");
  assert.equal(blocker(input({ info: info({ labels: undefined }) })), "no-tab");
});

test("not claude blocks", () => {
  const shell = info({ foreground: { argv: ["/usr/bin/zsh"], cwd: CWD, name: "zsh", pid: SH } });
  assert.equal(blocker(input({ info: shell })), "not-claude");
  const sameAsShell = info({ foreground: { argv: ["claude"], cwd: CWD, name: "claude", pid: SH } });
  assert.equal(blocker(input({ info: sameAsShell })), "not-claude");
  assert.equal(blocker(input({ info: null })), "not-claude");
});

test("parseActivity and parseHibernated tolerate junk", () => {
  assert.equal(parseActivity(null), null);
  assert.equal(parseActivity("{nope"), null);
  assert.equal(parseActivity("[]"), null);
  assert.equal(parseActivity('{"sessionId":"a"}'), null);
  assert.equal(parseActivity('{"pid":1,"sessionId":"a","status":"idle","statusUpdatedAt":"x"}'), null);
  assert.deepEqual(
    parseActivity(JSON.stringify({ pid: FG, sessionId: SID, cwd: CWD, status: "idle", statusUpdatedAt: 5, updatedAt: 6 })),
    { pid: FG, sessionId: SID, status: "idle", statusUpdatedAt: 5 },
  );
  const empty = { version: 1, entries: {} };
  assert.deepEqual(parseHibernated(null), empty);
  assert.deepEqual(parseHibernated("{nope"), empty);
  assert.deepEqual(parseHibernated('{"version":2,"entries":{}}'), empty);
  assert.deepEqual(parseHibernated('{"version":1,"entries":[]}'), empty);
  const good = { sessionId: SID, cwd: CWD, where: "w", space: "s", tab: "t", at: 1 };
  assert.deepEqual(parseHibernated(JSON.stringify({ version: 1, entries: { a: good, b: null, c: { x: 1 } } })), { version: 1, entries: { a: good } });
});

test("wakeTargets matches tab", () => {
  const hib = { version: 1, entries: { a: { sessionId: "1", tab: "t1" }, b: { sessionId: "2", tab: "t2" }, c: { sessionId: "3", tab: "t1" } } };
  assert.deepEqual(wakeTargets(hib, "t1").sort(), ["a", "c"]);
  assert.deepEqual(wakeTargets(hib, "t2"), ["b"]);
  assert.deepEqual(wakeTargets(hib, "t9"), []);
  assert.deepEqual(wakeTargets(hib, null), []);
  assert.deepEqual(wakeTargets(null, "t1"), []);
});
