import { test } from "node:test";
import assert from "node:assert/strict";
import {
  newId, setRequest, markAsked, gridColumns, askPrompt, askUpdate, sendMessage, sendArgs,
  DEFAULT_REQUEST, WAITING, NO_AGENT,
  parseStore, serializeStore, bindCards, orderCards, layoutRows, toggleExpanded, labelOf, STATE_LABEL,
} from "../mods/dg-dashboard/cards.js";

const NOW = 1_700_000_000_000;
const card1 = () => ({ id: "c-1", space: "sp1", spaceName: "space 1", label: "tab", request: DEFAULT_REQUEST, expanded: false, updatedAt: NOW });
const three = () => ["c-1", "c-2", "c-3"].map((id) => ({ ...card1(), id }));
const ids = (cards) => cards.map((c) => c.id);

test("setRequest and markAsked touch one card and leave the input alone", () => {
  const cards = three();
  const [a, , c] = ids(cards);
  const r = setRequest(cards, a, "  Status of the migration?  ", NOW + 9);
  assert.equal(r[0].request, "Status of the migration?");
  assert.equal(r[0].updatedAt, NOW + 9);
  assert.equal(setRequest(cards, a, "   "), cards, "a blank request is ignored");
  const asked = markAsked(cards, c, NOW + 7);
  assert.equal(asked[2].askedAt, NOW + 7);
  assert.equal(cards[2].askedAt, undefined);
});

test("newId: bumps the time until the id is free", () => {
  assert.equal(newId([{ id: `c-${NOW.toString(36)}` }], NOW), `c-${(NOW + 1).toString(36)}`);
});

test("gridColumns: floor(width / 320) clamped to 1..4", () => {
  assert.equal(gridColumns(300), 1);
  assert.equal(gridColumns(700), 2);
  assert.equal(gridColumns(1400), 4);
  assert.equal(gridColumns(0), 1);
  assert.equal(gridColumns(5000), 4);
  assert.equal(gridColumns(undefined), 1);
});

test("askPrompt holds the title, id, request and path, word for word", () => {
  const card = { ...card1(), title: "agent 1", request: "Report progress" };
  const path = "/home/u/.config/herdr-app/data/dashboard/cards/c-1.md";
  assert.equal(askPrompt(card, path),
    `Dashboard card "agent 1" (${card.id}): Report progress. Write the answer as short Markdown, at most 12 lines, to ${path}, replacing the file. Reply "done" in chat.`);
});

test("askUpdate: sends (address, prompt) once, never with a force flag; ok on exit 0", async () => {
  const card = card1();
  const calls = [];
  const send = async (...args) => { calls.push(args); return { code: 0, stdout: "", stderr: "" }; };
  const r = await askUpdate(card, "/tmp/x.md", "t1", send);
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(calls, [["t1", askPrompt(card, "/tmp/x.md")]], "exactly two arguments: no flag added");
});

test("askUpdate: a refusal (blocked agent) is Agent is waiting for you", async () => {
  const send = async () => ({ code: 1, stdout: "", stderr: "status_mismatch: blocked" });
  assert.deepEqual(await askUpdate(card1(), "/p", "t1", send), { ok: false, error: WAITING });
});

test("askUpdate: a null address is No agent and sends nothing; a failed start reports its message", async () => {
  let called = false;
  const send = async () => { called = true; return { code: 0 }; };
  assert.deepEqual(await askUpdate(card1(), "/p", null, send), { ok: false, error: NO_AGENT });
  assert.equal(NO_AGENT, "No agent");
  assert.equal(called, false);
  const boom = async () => { throw new Error("hc not found"); };
  assert.deepEqual(await askUpdate(card1(), "/p", "t1", boom), { ok: false, error: "hc not found" });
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
const saved = (id, label, extra = {}) => ({ id, space: "sp1", spaceName: "alpha", label, request: DEFAULT_REQUEST, expanded: false, updatedAt: NOW - 5000, ...extra });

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
  assert.deepEqual([r.bound[0].card.space, r.bound[0].card.spaceName, r.bound[0].card.label, r.bound[0].card.expanded], ["sp1", "alpha", "tab1", false]);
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
  assert.deepEqual(r.cards, [{ id: "c-1", space: "sp1", spaceName: "", label: "", request: "Report", expanded: false, updatedAt: 9, askedAt: 5 }]);
  assert.deepEqual(parseStore("{oops"), { version: 2, cards: [] });
  assert.deepEqual(parseStore(null).cards, []);
  const again = parseStore(serializeStore(r.cards));
  assert.deepEqual(again, r);
  assert.equal(JSON.parse(serializeStore([])).version, 2);
});

test("layoutRows: an expanded card takes a row of its own", () => {
  assert.deepEqual(layoutRows(["a", "b", "c", "d", "e"], 2, ["c"]), [["a", "b"], ["c"], ["d", "e"]]);
  assert.deepEqual(layoutRows(["a", "b", "c"], 2, ["a"]), [["a"], ["b", "c"]]);
  assert.deepEqual(layoutRows(["a", "b", "c"], 0, []), [["a"], ["b"], ["c"]]);
  assert.deepEqual(layoutRows([], 3, []), []);
});

test("toggleExpanded: adds an id, removes it again and returns a new array", () => {
  const a = ["x"];
  const b = toggleExpanded(a, "y");
  assert.deepEqual(b, ["x", "y"]);
  assert.notEqual(a, b);
  assert.deepEqual(toggleExpanded(b, "x"), ["y"]);
  assert.deepEqual(a, ["x"]);
});

test("labelOf: pane name, else tab name, else empty", () => {
  assert.equal(labelOf({ pane_name: "p", tab_name: "t" }), "p");
  assert.equal(labelOf({ pane_name: null, tab_name: "t" }), "t");
  assert.equal(labelOf({}), "");
});
