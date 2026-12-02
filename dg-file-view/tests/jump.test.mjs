import test from "node:test";
import assert from "node:assert/strict";
import { jumpFromProps, pendingJump, lineStart, consumeJump } from "../mods/dg-file-view/jump.js";

test("jumpFromProps turns top-level line and query into a jump", () => {
  assert.deepEqual(jumpFromProps({ path: "a.js", line: 12, query: "x" }, 1000), {
    path: "a.js",
    line: 12,
    query: "x",
    seq: 1000,
  });
});

test("jumpFromProps: line only, query only, neither", () => {
  assert.deepEqual(jumpFromProps({ path: "a.js", line: "7" }, 1), { path: "a.js", line: 7, query: "", seq: 1 });
  assert.deepEqual(jumpFromProps({ path: "a.js", query: "foo" }, 2), { path: "a.js", line: 0, query: "foo", seq: 2 });
  assert.equal(jumpFromProps({ path: "a.js" }, 3), null);
  assert.equal(jumpFromProps({ path: "a.js", line: 0, query: "" }, 4), null);
  assert.equal(jumpFromProps({ line: 3, query: "x" }, 5), null);
  assert.equal(jumpFromProps(undefined, 6), null);
});

test("pendingJump returns the jump for a new seq", () => {
  const jump = { path: "a.js", line: 3, query: "x", seq: 2 };
  assert.equal(pendingJump({ path: "a.js", jump }, 1), jump);
  assert.equal(pendingJump({ path: "a.js", jump }, null), jump);
});

test("pendingJump: same seq gives null", () => {
  const jump = { path: "a.js", line: 3, query: "x", seq: 2 };
  assert.equal(pendingJump({ path: "a.js", jump }, 2), null);
});

test("pendingJump: jump for another path (retargeted preview) gives null", () => {
  const jump = { path: "a.js", line: 3, query: "x", seq: 2 };
  assert.equal(pendingJump({ path: "b.js", jump }, null), null);
});

test("pendingJump: no slot or no jump gives null", () => {
  assert.equal(pendingJump(null, null), null);
  assert.equal(pendingJump({ path: "a.js" }, null), null);
  assert.equal(pendingJump({ path: "a.js", jump: null }, null), null);
});

test("lineStart gives the UTF-16 offset of a 1-based line", () => {
  const text = "one\ntwo\nthree\n";
  const lines = text.split("\n");
  assert.equal(lineStart(lines, 1), 0);
  assert.equal(lineStart(lines, 3), 8);
  assert.equal(text.slice(lineStart(lines, 3)).startsWith("three"), true);
});

test("lineStart counts UTF-16 units, not bytes", () => {
  const text = "é😀\nnext";
  assert.equal(text.slice(lineStart(text.split("\n"), 2)), "next");
});

test("lineStart: line 0, negative, missing or NaN gives 0", () => {
  const lines = ["a", "b", "c"];
  assert.equal(lineStart(lines, 0), 0);
  assert.equal(lineStart(lines, -4), 0);
  assert.equal(lineStart(lines, undefined), 0);
  assert.equal(lineStart(lines, "x"), 0);
  assert.equal(lineStart([], 5), 0);
});

test("lineStart: past the end gives the start of the last line", () => {
  const lines = "a\nbb\nccc".split("\n");
  assert.equal(lineStart(lines, 99), 5);
  assert.equal(lineStart(lines, 3), 5);
});

test("lineStart: CRLF lines count the \\r", () => {
  const text = "ab\r\ncd\r\nef";
  const at = lineStart(text.split("\n"), 3);
  assert.equal(at, 8);
  assert.equal(text.slice(at), "ef");
});

test("consumeJump removes jump from that slot only", () => {
  const jump = { path: "a.js", line: 3, query: "x", seq: 2 };
  const other = { path: "b.js", jump: { path: "b.js", line: 1, query: "", seq: 9 } };
  const slots = { s1: { path: "a.js", tabId: "t1", jump }, s2: other };
  const next = consumeJump(slots, "s1");
  assert.notEqual(next, slots);
  assert.deepEqual(next.s1, { path: "a.js", tabId: "t1" });
  assert.equal(next.s2, other);
  assert.equal("jump" in slots.s1, true, "input is not mutated");
});

test("consumeJump returns the same object when there is no jump", () => {
  const slots = { s1: { path: "a.js" } };
  assert.equal(consumeJump(slots, "s1"), slots);
  assert.equal(consumeJump(slots, "missing"), slots);
  assert.equal(consumeJump(undefined, "s1"), undefined);
});

test("consumeJump with seq keeps a newer jump", () => {
  const slots = { s1: { path: "a.js", jump: { path: "a.js", line: 3, query: "x", seq: 5 } } };
  assert.equal(consumeJump(slots, "s1", 4), slots);
  assert.deepEqual(consumeJump(slots, "s1", 5), { s1: { path: "a.js" } });
});
