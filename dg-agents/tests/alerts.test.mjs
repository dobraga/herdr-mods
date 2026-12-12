import { test } from "node:test";
import assert from "node:assert/strict";
import { buildAlerts, allAlerts, liveAlerts, alertKey, diskState, attentionOf } from "../mods/dg-agents/alerts.js";

const GB = 2 ** 30;
const MIN = 60000;
const now = 1_000_000_000_000;
const sig = (over = {}) => ({ machine: "", usage: [], disk: null, at: now, ...over });
const ag = (address, status, minutes, name = address) => ({ address, name, status, since: now - minutes * MIN });

test("disk low below min(10%, 5 GB), full below min(2%, 1 GB)", () => {
  assert.equal(diskState({ free: 6 * GB, total: 512 * GB }), null);
  assert.equal(diskState({ free: 4.9 * GB, total: 512 * GB }), "low");
  assert.equal(diskState({ free: 0.9 * GB, total: 512 * GB }), "full");
  // a small disk: the percentage wins
  assert.equal(diskState({ free: 9 * GB, total: 100 * GB }), null);
  assert.equal(diskState({ free: 1.5 * GB, total: 20 * GB }), "low");
  assert.equal(diskState({ free: 0.3 * GB, total: 20 * GB }), "full");
  assert.equal(diskState(null), null);
});

test("usage: only level critical makes a card, and it opens Usage", () => {
  const s = sig({ usage: [{ label: "Claude 5h", pct: 94, pace: 61, level: "critical", reset: "r1" }, { label: "Claude 7d", pct: 50, pace: 40, level: "warn", reset: "r2" }] });
  const { cards } = buildAlerts(s, [], now, []);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].kind, "usage");
  assert.equal(cards[0].go, "usage");
  assert.match(cards[0].text, /Claude 5h at 94%/);
});

test("agent kinds and minute thresholds", () => {
  const list = [ag("a", "blocked", 9), ag("b", "blocked", 10), ag("c", "idle", 179), ag("d", "done", 180), ag("e", "working", 44), ag("f", "working", 45), ag("g", "idle", 0), ag("h", "idle", 1440)];
  const kinds = allAlerts(sig(), list, now).map((c) => `${c.kind}:${c.id}`);
  assert.deepEqual(kinds, ["waiting:b", "idle:d", "long run:f"]);
  const wait = allAlerts(sig(), [ag("b", "blocked", 14, "demo-api")], now)[0];
  assert.equal(wait.terminal, "b");
  assert.equal(wait.go, "terminals");
  assert.match(wait.sub, /blocked 14m/);
});

test("an agent without a known since never alerts", () => {
  assert.deepEqual(allAlerts(sig(), [{ address: "x", name: "x", status: "blocked", since: 0 }], now), []);
});

test("at most 3 cards, the rest counted", () => {
  const s = sig({ disk: { free: 0.5 * GB, total: 512 * GB }, usage: [{ label: "Claude 5h", pct: 99, pace: 50, level: "critical", reset: "r" }] });
  const list = [ag("a", "blocked", 20), ag("b", "idle", 200), ag("c", "working", 50)];
  const r = buildAlerts(s, list, now, []);
  assert.deepEqual(r.cards.map((c) => c.kind), ["usage", "disk", "waiting"]);
  assert.equal(r.more, 2);
  assert.equal(r.cards[1].go, null);
});

test("a dismissed card stays hidden until its key changes", () => {
  const list = [ag("a", "blocked", 20)];
  const first = buildAlerts(sig(), list, now, []).cards[0];
  assert.deepEqual(buildAlerts(sig(), list, now, [first.key]).cards, []);
  assert.deepEqual(buildAlerts(sig(), list, now, new Set([first.key])).cards, []);
  // the agent went on and blocked again: a new since, a new key
  const again = [{ ...list[0], since: now - 11 * MIN }];
  assert.equal(buildAlerts(sig(), again, now, [first.key]).cards.length, 1);
  assert.notEqual(alertKey(first), alertKey(allAlerts(sig(), again, now)[0]));
});

const many = () => ({
  s: sig({ disk: { free: 0.5 * GB, total: 512 * GB }, usage: [{ label: "Claude 5h", pct: 99, pace: 50, level: "critical", reset: "r" }] }),
  list: [ag("a", "blocked", 20), ag("b", "idle", 200), ag("c", "working", 50)],
});

test("liveAlerts: every undismissed card, uncapped, as {id, kind, text, sub, action}", () => {
  const { s, list } = many();
  const { cards, kept } = liveAlerts(s, list, now, []);
  assert.deepEqual(cards.map((c) => c.kind), ["usage", "disk", "waiting", "idle", "long run"]);
  assert.deepEqual(kept, []);
  assert.equal(cards[0].id, alertKey(allAlerts(s, list, now)[0]));
  assert.deepEqual(cards[0].action, { go: "usage", terminal: null });
  assert.deepEqual(cards[1].action, { go: null, terminal: null });
  assert.deepEqual(cards[2].action, { go: "terminals", terminal: "a" });
  assert.match(cards[2].sub, /blocked 20m/);
  assert.deepEqual(JSON.parse(JSON.stringify(cards)), cards);
});

test("liveAlerts: a dismissed id is dropped, a list or a Set both work", () => {
  const { s, list } = many();
  const id = liveAlerts(s, list, now, []).cards[2].id;
  for (const d of [[id], new Set([id])]) {
    const r = liveAlerts(s, list, now, d);
    assert.equal(r.cards.length, 4);
    assert.ok(!r.cards.some((c) => c.id === id));
    assert.deepEqual(r.kept, [id]);
  }
});

test("liveAlerts: a stale dismissed id is pruned from kept", () => {
  const { s, list } = many();
  const id = liveAlerts(s, list, now, []).cards[2].id;
  const r = liveAlerts(s, list.slice(1), now, [id, "waiting:gone:1"]);
  assert.deepEqual(r.kept, []);
  assert.equal(r.cards.length, 4);
});

test("attentionOf counts blocked, error and done; idle and working do not", () => {
  const r = (status) => ({ status });
  assert.deepEqual(attentionOf([]), { blocked: 0, done: 0, count: 0 });
  assert.deepEqual(attentionOf(null), { blocked: 0, done: 0, count: 0 });
  assert.deepEqual(attentionOf([r("blocked"), r("error"), r("done"), r("done"), r("idle"), r("working")]), { blocked: 2, done: 2, count: 4 });
});

import { liveAlerts as _live } from "../mods/dg-agents/alerts.js";
test("a missing source does not erase dismissals", () => {
  const now = 1e12;
  const sig = { usage: [{ label: "5h", level: "critical", pct: 99, reset: "r" }] };
  const ag = [{ address: "t1", name: "a", status: "blocked", since: now - 3600_000 }];
  const first = _live(sig, ag, now, []);
  const dismissed = first.cards.map((c) => c.id);
  assert.equal(dismissed.length, 2);
  assert.deepEqual(_live(null, [], now, dismissed).kept.sort(), dismissed.sort());
  assert.equal(_live(sig, ag, now, dismissed).cards.length, 0);
});
