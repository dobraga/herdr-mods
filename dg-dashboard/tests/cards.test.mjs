import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseCards, serializeCards, newId, addCard, seedCards, agentsWithoutCard, moveCard, resizeCard, removeCard,
  setRequest, markAsked, sizeOf, gridColumns, packGrid, askPrompt, bodyPreview, askUpdate,
  DEFAULT_REQUEST, NO_ANSWER, WAITING,
} from "../mods/dg-dashboard/cards.js";

const NOW = 1_700_000_000_000;
const agent = (n, extra = {}) => ({ address: `t${n}`, space: `sp${n}`, space_name: `space ${n}`, tab_name: "tab", title: `agent ${n}`, status: "idle", ...extra });
const three = () => seedCards([agent(1), agent(2), agent(3)], NOW);
const ids = (cards) => cards.map((c) => c.id);
const terms = (cards) => cards.map((c) => c.terminal);

test("addCard: a 1x1 card at the end, title and space from the agent, id c-<base36 time>", () => {
  const cards = addCard([], agent(1), NOW);
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0], { id: `c-${NOW.toString(36)}`, space: "sp1", terminal: "t1", title: "agent 1", request: DEFAULT_REQUEST, cols: 1, rows: 1, updatedAt: NOW });
  const two = addCard(cards, agent(2), NOW);
  assert.deepEqual(terms(two), ["t1", "t2"]);
  assert.notEqual(two[0].id, two[1].id, "same millisecond still gives distinct ids");
});

test("addCard: an agent that already has a card, or no address, changes nothing", () => {
  const cards = addCard([], agent(1), NOW);
  assert.equal(addCard(cards, agent(1), NOW + 5), cards);
  assert.equal(addCard(cards, { title: "x" }, NOW), cards);
});

test("addCard: an empty terminal title falls back to space · tab", () => {
  assert.equal(addCard([], agent(1, { title: "" }), NOW)[0].title, "space 1 · tab");
});

test("seedCards: one card per agent with distinct ids; skips agents that already have a card", () => {
  const seeded = three();
  assert.deepEqual(terms(seeded), ["t1", "t2", "t3"]);
  assert.equal(new Set(ids(seeded)).size, 3);
  const again = seedCards([agent(2), agent(4), agent(4)], NOW, seeded);
  assert.deepEqual(terms(again), ["t1", "t2", "t3", "t4"]);
  assert.deepEqual(seedCards([], NOW), []);
  assert.deepEqual(agentsWithoutCard([agent(1), agent(5)], seeded).map((a) => a.address), ["t5"]);
});

test("moveCard: swaps with a neighbour; both edges give the same array", () => {
  const cards = three();
  const [a, b, c] = ids(cards);
  assert.deepEqual(ids(moveCard(cards, b, -1)), [b, a, c]);
  assert.deepEqual(ids(moveCard(cards, b, 1)), [a, c, b]);
  assert.equal(moveCard(cards, a, -1), cards, "first card left");
  assert.equal(moveCard(cards, c, 1), cards, "last card right");
  assert.equal(moveCard(cards, "nope", 1), cards);
});

test("resizeCard: S, M, L are 1x1, 2x1, 2x2; an unknown size changes nothing", () => {
  const cards = three();
  const id = cards[1].id;
  const m = resizeCard(cards, id, "M", NOW + 1);
  assert.deepEqual([m[1].cols, m[1].rows, m[1].updatedAt, sizeOf(m[1])], [2, 1, NOW + 1, "M"]);
  const l = resizeCard(m, id, "L", NOW + 2);
  assert.deepEqual([l[1].cols, l[1].rows, sizeOf(l[1])], [2, 2, "L"]);
  const s = resizeCard(l, id, "S", NOW + 3);
  assert.deepEqual([s[1].cols, s[1].rows, sizeOf(s[1])], [1, 1, "S"]);
  assert.equal(resizeCard(cards, id, "XL"), cards);
  assert.equal(cards[1].cols, 1, "the input is not mutated");
});

test("removeCard, setRequest, markAsked", () => {
  const cards = three();
  const [a, b, c] = ids(cards);
  assert.deepEqual(ids(removeCard(cards, b)), [a, c]);
  assert.deepEqual(ids(removeCard(cards, "nope")), [a, b, c]);
  const r = setRequest(cards, a, "  Status of the migration?  ", NOW + 9);
  assert.equal(r[0].request, "Status of the migration?");
  assert.equal(r[0].updatedAt, NOW + 9);
  assert.equal(setRequest(cards, a, "   "), cards, "a blank request is ignored");
  const asked = markAsked(cards, c, NOW + 7);
  assert.equal(asked[2].askedAt, NOW + 7);
  assert.equal(cards[2].askedAt, undefined);
});

test("parseCards/serializeCards round trip; broken input gives what can be kept", () => {
  const cards = markAsked(resizeCard(three(), three()[0].id, "L", NOW), three()[1].id, NOW);
  const text = serializeCards(cards);
  assert.equal(JSON.parse(text).version, 1);
  assert.deepEqual(parseCards(text), cards);
  assert.deepEqual(parseCards(null), []);
  assert.deepEqual(parseCards("{oops"), []);
  assert.deepEqual(parseCards('{"cards": 3}'), []);
  const odd = parseCards(JSON.stringify({ cards: [{ id: "c-1", cols: 7, rows: "2" }, { id: "c-1" }, { nope: 1 }, null] }));
  assert.deepEqual(odd, [{ id: "c-1", space: "", terminal: "", title: "", request: DEFAULT_REQUEST, cols: 1, rows: 1, updatedAt: 0 }]);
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

test("packGrid: array order, first free spot; a wide card is 1 wide in one column", () => {
  const cards = [{ id: "a", cols: 2, rows: 2 }, { id: "b", cols: 1, rows: 1 }, { id: "c", cols: 2, rows: 1 }, { id: "d", cols: 1, rows: 1 }];
  const g3 = packGrid(cards, 3);
  assert.deepEqual(g3.cells.map((x) => [x.id, x.col, x.row, x.cols, x.rows]), [["a", 0, 0, 2, 2], ["b", 2, 0, 1, 1], ["c", 0, 2, 2, 1], ["d", 2, 1, 1, 1]]);
  assert.equal(g3.rows, 3);
  const g1 = packGrid(cards, 1);
  assert.deepEqual(g1.cells.map((x) => [x.id, x.col, x.row, x.cols]), [["a", 0, 0, 1], ["b", 0, 2, 1], ["c", 0, 3, 1], ["d", 0, 4, 1]]);
  assert.deepEqual(packGrid([], 2), { cells: [], rows: 0 });
});

test("askPrompt holds the title, id, request and path, word for word", () => {
  const card = { ...three()[0], request: "Report progress" };
  const path = "/home/u/.config/herdr-app/data/dashboard/cards/c-1.md";
  assert.equal(askPrompt(card, path),
    `Dashboard card "agent 1" (${card.id}): Report progress. Write the answer as short Markdown, at most 12 lines, to ${path}, replacing the file. Reply "done" in chat.`);
});

test("bodyPreview: first 12 lines then …; missing or empty is No answer yet", () => {
  assert.equal(bodyPreview(null), NO_ANSWER);
  assert.equal(bodyPreview(""), NO_ANSWER);
  assert.equal(bodyPreview("  \n\n"), NO_ANSWER);
  assert.equal(bodyPreview("# Done\r\n- a\n"), "# Done\n- a");
  const twelve = Array.from({ length: 12 }, (_, i) => `l${i + 1}`).join("\n");
  assert.equal(bodyPreview(twelve), twelve);
  const out = bodyPreview(twelve + "\nl13\nl14").split("\n");
  assert.equal(out.length, 13);
  assert.equal(out[11], "l12");
  assert.equal(out[12], "…");
});

test("askUpdate: sends (terminal, prompt) once, never with a force flag; ok on exit 0", async () => {
  const card = three()[0];
  const calls = [];
  const send = async (...args) => { calls.push(args); return { code: 0, stdout: "", stderr: "" }; };
  const r = await askUpdate(card, "/tmp/x.md", [agent(1)], send);
  assert.deepEqual(r, { ok: true });
  assert.deepEqual(calls, [["t1", askPrompt(card, "/tmp/x.md")]], "exactly two arguments: no flag added");
});

test("askUpdate: a refusal (blocked agent) is Agent is waiting for you", async () => {
  const send = async () => ({ code: 1, stdout: "", stderr: "status_mismatch: blocked" });
  assert.deepEqual(await askUpdate(three()[0], "/p", [agent(1)], send), { ok: false, error: WAITING });
});

test("askUpdate: a gone agent is not sent to; a failed start reports its message", async () => {
  let called = false;
  const send = async () => { called = true; return { code: 0 }; };
  assert.deepEqual(await askUpdate(three()[0], "/p", [agent(2)], send), { ok: false, error: "agent gone" });
  assert.equal(called, false);
  const boom = async () => { throw new Error("hc not found"); };
  assert.deepEqual(await askUpdate(three()[0], "/p", [agent(1)], boom), { ok: false, error: "hc not found" });
});
