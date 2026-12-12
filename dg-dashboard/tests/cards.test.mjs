import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newId, sendMessage, sendArgs, WAITING, NO_AGENT,
  parseStore, serializeStore, bindCards, orderCards, labelOf, STATE_LABEL,
  groupProjects, unreadCount, markSeen, seenKey,
} from "../mods/dg-dashboard/cards.js";

const NOW = 1_700_000_000_000;
const card1 = () => ({ id: "c-1", space: "sp1", spaceName: "space 1", label: "tab", seen: null, updatedAt: NOW });
const three = () => ["c-1", "c-2", "c-3"].map((id) => ({ ...card1(), id }));
const ids = (cards) => cards.map((c) => c.id);

test("newId: bumps the time until the id is free", () => {
  assert.equal(newId([{ id: `c-${NOW.toString(36)}` }], NOW), `c-${(NOW + 1).toString(36)}`);
});

test("sendMessage: sends the trimmed text once; blank text sends nothing", async () => {
  const calls = [];
  const send = async (...args) => { calls.push(args); return { code: 0 }; };
  assert.deepEqual(await sendMessage("t1", "  hello  ", send), { ok: true });
  assert.deepEqual(calls, [["t1", "hello"]]);
  assert.deepEqual(await sendMessage("t1", "   ", send), { ok: false, error: null });
  assert.equal(calls.length, 1);
});

test("sendMessage: a refusal is Agent is waiting for you; a null address is No agent", async () => {
  assert.deepEqual(await sendMessage("t1", "hi", async () => ({ code: 1 })), { ok: false, error: WAITING });
  assert.deepEqual(await sendMessage(null, "hi", async () => ({ code: 0 })), { ok: false, error: NO_AGENT });
  assert.deepEqual(await sendMessage("t1", "hi", async () => { throw new Error("boom"); }), { ok: false, error: "boom" });
});

test("sendArgs: the text goes after -- so a leading dash is never a flag", () => {
  assert.deepEqual(sendArgs("t1", "--force hello"), ["send", "t1", "--", "--force hello"]);
});

// ---- store v2 ----
const ag = (n, extra = {}) => ({ address: `t${n}`, space: "sp1", space_name: "alpha", tab_name: `tab${n}`, pane_name: null, status: "idle", since: NOW - n * 1000, ...extra });
const saved = (id, label, extra = {}) => ({ id, space: "sp1", spaceName: "alpha", label, seen: null, updatedAt: NOW - 5000, ...extra });

test("bindCards: an agent restarted in a new terminal keeps its card", () => {
  const cards = [saved("c-1", "tab1")];
  const r = bindCards(cards, [ag(1, { address: "t99" })], NOW);
  assert.equal(r.bound.length, 1);
  assert.equal(r.bound[0].card.id, "c-1");
  assert.equal(r.bound[0].agent.address, "t99");
  assert.equal(r.changed, false);
  assert.equal(r.saved.length, 1);
});

test("bindCards: a new agent adopts the card of its space whose agent is gone", () => {
  const cards = [saved("c-1", "old-tab"), saved("c-2", "tab1", { updatedAt: NOW - 1 })];
  const r = bindCards(cards, [ag(1)], NOW);
  assert.equal(r.bound[0].card.id, "c-2", "the exact key wins");
  const adopt = bindCards([saved("c-1", "old-tab"), saved("c-3", "older", { updatedAt: NOW - 9000 })], [ag(7)], NOW);
  assert.equal(adopt.bound[0].card.id, "c-3", "the oldest card of the space is adopted");
  assert.equal(adopt.bound[0].card.label, "tab7");
  assert.equal(adopt.changed, true);
  assert.equal(adopt.saved.length, 2);
  const other = bindCards([saved("c-1", "x", { space: "sp2" })], [ag(1)], NOW);
  assert.notEqual(other.bound[0].card.id, "c-1", "another space's card is never adopted");
});

test("bindCards: an agent with no card gets one; the store keeps at most 200", () => {
  const r = bindCards([], [ag(1), ag(2)], NOW);
  assert.equal(r.saved.length, 2);
  assert.equal(r.changed, true);
  assert.notEqual(r.bound[0].card.id, r.bound[1].card.id);
  assert.deepEqual([r.bound[0].card.space, r.bound[0].card.spaceName, r.bound[0].card.label, r.bound[0].card.seen], ["sp1", "alpha", "tab1", null]);
  const many = Array.from({ length: 200 }, (_, i) => saved(`u-${i}`, `gone${i}`, { space: "sp9", updatedAt: NOW - 100000 + i }));
  const big = bindCards(many, [ag(1)], NOW);
  assert.equal(big.saved.length, 200);
  assert.deepEqual(big.dropped, ["u-0"]);
  assert.equal(big.bound[0].card.label, "tab1");
  assert.equal(big.changed, true);
  assert.equal(many.length, 200, "the input is not mutated");
});

test("orderCards: blocked, waiting, working, idle; the longest wait first", () => {
  const b = (id, status, since, name = id) => ({ card: { id, spaceName: name, label: "" }, agent: { status, since } });
  const out = orderCards([b("i", "idle", 1), b("w2", "working", 50), b("d", "done", 10), b("w1", "working", 20), b("x", "weird", 0), b("bl", "blocked", 99), b("tie-b", "working", 20, "b"), b("tie-a", "working", 20, "a")]);
  assert.deepEqual(out.map((x) => x.card.id), ["bl", "d", "tie-a", "tie-b", "w1", "w2", "i", "x"]);
  assert.equal(STATE_LABEL.done, "Waiting");
});

test("parseStore: a version 1 store migrates", () => {
  const v1 = JSON.stringify({ version: 1, cards: [{ id: "c-1", space: "sp1", terminal: "t1", title: "x", request: "Report", cols: 2, rows: 2, askedAt: 5, updatedAt: 9 }, { id: "c-1" }, null] });
  const r = parseStore(v1);
  assert.equal(r.version, 2);
  assert.deepEqual(r.cards, [{ id: "c-1", space: "sp1", spaceName: "", label: "", seen: null, updatedAt: 9 }]);
  assert.deepEqual(parseStore("{oops"), { version: 2, cards: [] });
  assert.deepEqual(parseStore(null).cards, []);
  const again = parseStore(serializeStore(r.cards));
  assert.deepEqual(again, r);
  assert.equal(JSON.parse(serializeStore([])).version, 2);
});

test("labelOf: pane name, else tab name, else empty", () => {
  assert.equal(labelOf({ pane_name: "p", tab_name: "t" }), "p");
  assert.equal(labelOf({ pane_name: null, tab_name: "t" }), "t");
  assert.equal(labelOf({}), "");
});

test("parseStore: request, expanded and askedAt are dropped; seen is kept", () => {
  const old = { id: "c-1", space: "sp1", spaceName: "a", label: "t", request: "R", expanded: true, askedAt: 5, seen: "hello", updatedAt: 9 };
  assert.deepEqual(parseStore(JSON.stringify({ version: 2, cards: [old, { ...old, id: "c-2", seen: 7 }] })).cards, [
    { id: "c-1", space: "sp1", spaceName: "a", label: "t", seen: "hello", updatedAt: 9 },
    { id: "c-2", space: "sp1", spaceName: "a", label: "t", seen: null, updatedAt: 9 },
  ]);
});

// ---- projects and unread ----
test("groupProjects: one project per space in urgency order; its agents in urgency order", () => {
  const b = (id, space, spaceName, status, since) => ({ card: { id, space, spaceName, label: id }, agent: { status, since } });
  const ordered = orderCards([b("a1", "s1", "alpha", "idle", 100), b("b1", "s2", "beta", "blocked", 50), b("a2", "s1", "alpha", "working", 70)]);
  const out = groupProjects(ordered);
  assert.deepEqual(out.map((p) => [p.space, p.name, p.agents.map((x) => x.card.id)]), [["s2", "beta", ["b1"]], ["s1", "alpha", ["a2", "a1"]]]);
  assert.equal(out[1].latest.card.id, "a1", "the largest since");
  const tie = groupProjects([b("x", "s", "n", "idle", 5), b("y", "s", "n", "idle", 5)]);
  assert.equal(tie[0].latest.card.id, "x", "a tie gives the first");
  const none = groupProjects([b("x", "s", "n", "idle", undefined), b("y", "s", "n", "idle", NaN)]);
  assert.equal(none[0].latest.card.id, "x", "no finite since gives the first");
  const mixed = groupProjects([b("x", "s", "n", "idle", undefined), b("y", "s", "n", "idle", 3)]);
  assert.equal(mixed[0].latest.card.id, "y");
  assert.equal(groupProjects([b("x", "sp9", "", "idle", 1)])[0].name, "sp9", "an empty space name falls back to the id");
  assert.deepEqual(groupProjects([]), []);
});

test("unreadCount: agent messages after the seen one; null seen is 0; empty seen counts all; a seen text no longer on screen is 1", () => {
  const three = [{ role: "agent", text: "one" }, { role: "you", text: "q" }, { role: "agent", text: "two" }, { role: "tool", text: "Read(x)" }, { role: "agent", text: "three" }];
  assert.equal(unreadCount(three, null), 0);
  assert.equal(unreadCount(three, undefined), 0);
  assert.equal(unreadCount(three, ""), 3);
  assert.equal(unreadCount([{ role: "agent", text: "a" }, { role: "agent", text: "b" }], ""), 2);
  assert.equal(unreadCount(three, "three"), 0);
  assert.equal(unreadCount(three, "one"), 2);
  assert.equal(unreadCount(three, "two"), 1);
  assert.equal(unreadCount(three, "gone"), 1, "a seen text not on screen counts 1");
  assert.equal(unreadCount(three, "thr"), 0, "a prefix of a message counts as seen");
  assert.equal(unreadCount([{ role: "you", text: "x" }, { role: "tool", text: "y" }], ""), 0);
  assert.equal(unreadCount([], "x"), 0);
  assert.equal(unreadCount(undefined, ""), 0);
  const long = "x".repeat(300);
  assert.equal(unreadCount([{ role: "agent", text: long }], seenKey(long)), 0, "a stored 200 characters match the long message");
});

test("markSeen: keeps the first 200 characters, leaves the other cards and updatedAt alone", () => {
  const cards = [{ id: "a", seen: null, updatedAt: 1 }, { id: "b", seen: "keep", updatedAt: 2 }];
  const out = markSeen(cards, "a", "y".repeat(300));
  assert.equal(out[0].seen, "y".repeat(200));
  assert.equal(out[0].updatedAt, 1);
  assert.equal(out[1], cards[1]);
  assert.notEqual(out, cards);
  assert.equal(markSeen(out, "a", "y".repeat(300)), out, "the same text gives the same array");
  assert.equal(markSeen(cards, "nope", "t"), cards);
  assert.equal(markSeen(cards, "a", undefined).at(0).seen, "");
});
