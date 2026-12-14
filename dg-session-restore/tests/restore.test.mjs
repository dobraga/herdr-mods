import { test } from "node:test";
import assert from "node:assert/strict";
import { parseSession, isClaude, next, projectDir, shellQuote, resumeLine, nuQuote, isNu, canSend, candidates } from "../mods/dg-session-restore/restore.js";

const SID = "11111111-2222-3333-4444-555555555555";
const FG = 9001; // Claude pid
const SH = 4000; // shell pid
const CWD = "/home/u/src/proj";

const row = (o = {}) => ({ address: "tAAA", agent: "claude-code", cwd: CWD, state: "live", status: "done", turn: 1, where: "proj / 1", ...o });
const get = (o = {}) => ({
  address: "tAAA", cwd: CWD, pid: SH, state: "live", keep: true,
  foreground: { argv: ["claude"], cwd: CWD, name: "claude", pid: FG },
  labels: { "herdr.space": "spX", "herdr.tab": "tbX", where: "proj / 1" },
  status: { app: "claude-code", state: "working" },
  ...o,
});
const idle = (pid = SH) => get({ pid, foreground: { argv: ["/usr/bin/zsh"], cwd: CWD, name: "zsh", pid } });
const sess = { [String(FG)]: { sessionId: SID, cwd: CWD } };
const tick = (prev, r, g, s, boot, now = 1) => next(prev, { rows: [r], gets: { tAAA: g }, sessions: s }, boot, now);
const rec = () => tick(null, row(), get(), sess, "boot1", 10).snapshot;

test("records a Claude candidate", () => {
  const { snapshot, lost } = tick(null, row(), get(), sess, "boot1", 10);
  assert.deepEqual(lost, []);
  assert.deepEqual(snapshot, {
    version: 1,
    sessions: { tAAA: { sessionId: SID, cwd: CWD, shellPid: SH, bootId: "boot1", where: "proj / 1", savedAt: 10 } },
  });
});

test("unchanged entry keeps savedAt (no needless rewrite)", () => {
  const a = rec();
  assert.deepEqual(tick(a, row(), get(), sess, "boot1", 99).snapshot, a);
});

test("reboot: new bootId, idle shell, same address -> lost", () => {
  const { snapshot, lost } = tick(rec(), row(), idle(SH + 1), {}, "boot2");
  assert.deepEqual(lost, [{ address: "tAAA", sessionId: SID, cwd: CWD, where: "proj / 1" }]);
  assert.ok(snapshot.sessions.tAAA);
});

test("server stop/start: same boot, new shellPid, idle -> lost", () => {
  const { lost } = tick(rec(), row(), idle(5555), {}, "boot1");
  assert.equal(lost.length, 1);
});

test("resume: Claude running again -> updated, not lost", () => {
  const g = get({ pid: 5555, foreground: { argv: ["claude"], cwd: CWD, name: "claude", pid: 9002 } });
  const { snapshot, lost } = tick(rec(), row(), g, { 9002: { sessionId: "new-id", cwd: CWD } }, "boot2", 50);
  assert.deepEqual(lost, []);
  assert.equal(snapshot.sessions.tAAA.sessionId, "new-id");
  assert.equal(snapshot.sessions.tAAA.shellPid, 5555);
  assert.equal(snapshot.sessions.tAAA.bootId, "boot2");
  assert.equal(snapshot.sessions.tAAA.savedAt, 50);
});

test("Claude quit in same boot and shell -> dropped", () => {
  const { snapshot, lost } = tick(rec(), row(), idle(), {}, "boot1");
  assert.deepEqual(snapshot.sessions, {});
  assert.deepEqual(lost, []);
});

test("same boot, reused pid, idle shell -> not lost", () => {
  const { lost } = tick(rec(), row(), idle(SH), {}, "boot1");
  assert.deepEqual(lost, []);
});

test("new boot with the same pid -> lost", () => {
  const { lost } = tick(rec(), row(), idle(SH), {}, "boot2");
  assert.equal(lost.length, 1);
});

test("terminal finished or absent -> dropped", () => {
  const a = rec();
  assert.deepEqual(tick(a, row({ state: "finished" }), idle(), {}, "boot2").snapshot.sessions, {});
  const r = next(a, { rows: [], gets: {}, sessions: {} }, "boot2", 1);
  assert.deepEqual(r.snapshot.sessions, {});
  assert.deepEqual(r.lost, []);
});

test("terminal not live and not finished (unknown state) -> kept, not lost", () => {
  const a = rec();
  for (const state of ["restarting", "pending", "parked"]) {
    const { snapshot, lost } = tick(a, row({ state }), idle(SH + 1), {}, "boot2");
    assert.deepEqual(snapshot.sessions, a.sessions);
    assert.deepEqual(lost, []);
  }
});

test("new shell busy with another program -> kept, not lost", () => {
  const g = get({ pid: 5555, foreground: { argv: ["vim"], cwd: CWD, name: "vim", pid: 7777 } });
  const { snapshot, lost } = tick(rec(), row(), g, {}, "boot2");
  assert.deepEqual(lost, []);
  assert.ok(snapshot.sessions.tAAA);
});

test("foreground Claude without a sessions file -> not recorded", () => {
  assert.deepEqual(tick(null, row(), get(), {}, "boot1").snapshot.sessions, {});
  assert.deepEqual(tick(null, row(), get(), { [String(FG)]: parseSession("{}") }, "boot1").snapshot.sessions, {});
});

test("herdr-chat-host terminal (agent claude, foreground node) -> not recorded", () => {
  const g = get({ foreground: { argv: ["node", "herdr-chat-host"], cwd: CWD, name: "node", pid: FG } });
  assert.deepEqual(tick(null, row({ agent: "claude" }), g, sess, "boot1").snapshot.sessions, {});
});

test("candidate without herdr.space label or non-claude agent -> not recorded", () => {
  assert.deepEqual(tick(null, row(), get({ labels: { where: "x" } }), sess, "b").snapshot.sessions, {});
  assert.deepEqual(tick(null, row({ agent: "zsh" }), get(), sess, "b").snapshot.sessions, {});
});

test("where falls back to hc ls where; cwd falls back to live cwd", () => {
  const g = get({ labels: { "herdr.space": "spX" } });
  const e = tick(null, row({ cwd: "/live" }), g, { [String(FG)]: { sessionId: SID, cwd: null } }, "b").snapshot.sessions.tAAA;
  assert.equal(e.where, "proj / 1");
  assert.equal(e.cwd, "/live");
});

test("null bootId (previous or current) decides on shellPid alone", () => {
  const prevNull = tick(null, row(), get(), sess, null).snapshot;
  assert.equal(prevNull.sessions.tAAA.bootId, null);
  assert.deepEqual(tick(prevNull, row(), idle(SH), {}, "boot2").lost, []);
  assert.equal(tick(prevNull, row(), idle(SH + 1), {}, "boot2").lost.length, 1);
  assert.deepEqual(tick(rec(), row(), idle(SH), {}, null).lost, []);
  assert.equal(tick(rec(), row(), idle(SH + 1), {}, null).lost.length, 1);
});

test("isClaude", () => {
  assert.equal(isClaude(get()), true);
  assert.equal(isClaude({ foreground: { argv: ["/usr/bin/claude"], name: "x" } }), true);
  assert.equal(isClaude(idle()), false);
  assert.equal(isClaude({}), false);
  assert.equal(isClaude(null), false);
});

test("parseSession", () => {
  assert.equal(parseSession("not json"), null);
  assert.equal(parseSession("{}"), null);
  assert.equal(parseSession("null"), null);
  assert.deepEqual(parseSession(JSON.stringify({ pid: 1, sessionId: SID, cwd: CWD })), { sessionId: SID, cwd: CWD });
});

test("projectDir, shellQuote, resumeLine", () => {
  assert.equal(projectDir("/home/u/src/a.b"), "-home-u-src-a-b");
  assert.equal(shellQuote("it's"), "'it'\\''s'");
  assert.equal(resumeLine({ cwd: "/a b", sessionId: "x" }), "cd '/a b' && command claude --resume x");
  assert.equal(resumeLine({ cwd: "/a'b", sessionId: "x" }), "cd '/a'\\''b' && command claude --resume x");
});

test("canSend", () => {
  assert.equal(canSend(idle()), true);
  assert.equal(canSend(get()), false); // Claude in the foreground
  assert.equal(canSend({ ...idle(), state: "finished" }), false);
  assert.equal(canSend({ ...idle(), foreground: null }), false);
  assert.equal(canSend(null), false);
});

test("candidates", () => {
  const rows = [row(), row({ address: "tB" }), row({ address: "tC", agent: "zsh" }), row({ address: "tD", state: "finished" })];
  const gets = { tAAA: get(), tB: get({ labels: {} }) };
  assert.deepEqual(candidates(rows, null, gets), ["tAAA"]); // label rule, as in next
  assert.deepEqual(candidates(rows, null), ["tAAA", "tB"]); // no gets: live Claude rows
  assert.deepEqual(candidates(rows, rec(), gets), ["tAAA"]);
  assert.deepEqual(candidates([], { sessions: { tX: {} } }, {}), ["tX"]);
});

test("nushell: nuQuote, isNu, resumeLine", () => {
  assert.equal(nuQuote("/a b"), "r'/a b'");
  assert.equal(nuQuote("/a'b"), "r#'/a'b'#");
  assert.equal(nuQuote("/a'#b"), "r##'/a'#b'##");
  assert.equal(isNu({ foreground: { name: "nu" } }), true);
  assert.equal(isNu({ foreground: { name: "nu.exe" } }), true);
  assert.equal(isNu({ foreground: { name: "zsh" } }), false);
  assert.equal(resumeLine({ cwd: "/a b", sessionId: "x" }, "nu"), "cd r'/a b'; claude --resume x");
  assert.equal(resumeLine({ cwd: "/a'b", sessionId: "x y" }, "nu"), "cd r#'/a'b'#; claude --resume r'x y'");
});
