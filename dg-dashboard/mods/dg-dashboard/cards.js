// The dashboard model, pure (tested with bun): the cards, their order and size, the grid they
// are packed into, the prompt that asks an agent for an update, and what a send's result means.
// main.js draws it, stores it and runs the send.
//
// Store: { version: 1, cards: [{ id, space, terminal, title, request, cols: 1|2, rows: 1|2, askedAt?, updatedAt }] }.
// `terminal` is the agent's address (agents()[i].address), the one `hc` takes.

export const MIN_CARD_PX = 320; // estimated minimum card width
export const MAX_COLUMNS = 4;
export const BODY_LINES = 12;
export const DEFAULT_REQUEST = "Summarize what you are working on and what is left";
export const NO_ANSWER = "No answer yet";
export const WAITING = "Agent is waiting for you";
export const SIZES = { S: { cols: 1, rows: 1 }, M: { cols: 2, rows: 1 }, L: { cols: 2, rows: 2 } };

const span = (n) => (n === 2 ? 2 : 1);
const str = (v) => (typeof v === "string" ? v : "");

function cleanCard(c) {
  if (!c || typeof c !== "object" || typeof c.id !== "string" || !c.id) return null;
  const out = {
    id: c.id,
    space: str(c.space),
    terminal: str(c.terminal),
    title: str(c.title),
    request: str(c.request) || DEFAULT_REQUEST,
    cols: span(c.cols),
    rows: span(c.rows),
    updatedAt: Number.isFinite(c.updatedAt) ? c.updatedAt : 0,
  };
  if (Number.isFinite(c.askedAt)) out.askedAt = c.askedAt;
  return out;
}

// Any text to a card list: broken JSON, a wrong shape or a bad card gives what can be kept.
export function parseCards(text) {
  let data;
  try { data = JSON.parse(text ?? ""); } catch { return []; }
  const list = Array.isArray(data?.cards) ? data.cards : [];
  const seen = new Set();
  const out = [];
  for (const c of list) {
    const card = cleanCard(c);
    if (!card || seen.has(card.id)) continue;
    seen.add(card.id);
    out.push(card);
  }
  return out;
}

export const serializeCards = (cards) => JSON.stringify({ version: 1, cards }, null, 2) + "\n";

// `c-` + the time in base 36; a later time when that id is taken (cards added in the same millisecond).
export function newId(cards, now) {
  const taken = new Set(cards.map((c) => c.id));
  let t = now;
  while (taken.has(`c-${t.toString(36)}`)) t += 1;
  return `c-${t.toString(36)}`;
}

const agentTitle = (a) => str(a.title) || [a.space_name, a.tab_name].filter(Boolean).join(" · ") || str(a.address);

// A new 1×1 card for an agent, at the end. An agent that already has a card gives the same array.
export function addCard(cards, agent, now) {
  if (!agent?.address || cards.some((c) => c.terminal === agent.address)) return cards;
  const card = { id: newId(cards, now), space: str(agent.space), terminal: agent.address, title: agentTitle(agent), request: DEFAULT_REQUEST, cols: 1, rows: 1, updatedAt: now };
  return [...cards, card];
}

// One card per agent that has none yet, in the agents' order.
export function seedCards(agents, now, cards = []) {
  return (agents ?? []).reduce((acc, a) => addCard(acc, a, now), cards);
}

// The agents "+ Card" offers: those without a card.
export const agentsWithoutCard = (agents, cards) => (agents ?? []).filter((a) => !cards.some((c) => c.terminal === a.address));

const touch = (cards, id, now, patch) => cards.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c));

// Swap with the neighbour on that side; at an edge (or an unknown id) the same array.
export function moveCard(cards, id, dir) {
  const i = cards.findIndex((c) => c.id === id);
  const j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= cards.length) return cards;
  const out = [...cards];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function resizeCard(cards, id, size, now = Date.now()) {
  const s = SIZES[size];
  if (!s) return cards;
  return touch(cards, id, now, s);
}

export const removeCard = (cards, id) => cards.filter((c) => c.id !== id);

export function setRequest(cards, id, request, now = Date.now()) {
  const text = String(request ?? "").trim();
  if (!text) return cards;
  return touch(cards, id, now, { request: text });
}

export const markAsked = (cards, id, now) => touch(cards, id, now, { askedAt: now });

export const sizeOf = (card) => (card.cols === 2 ? (card.rows === 2 ? "L" : "M") : "S");

export const gridColumns = (width) => Math.min(MAX_COLUMNS, Math.max(1, Math.floor((Number(width) || 0) / MIN_CARD_PX)));

// Places the cards in array order, each at the first free spot scanning rows top to bottom, left to
// right (a 2-wide card is 1 wide in a 1-column grid). Returns [{id, col, row, cols, rows}] and the row count.
export function packGrid(cards, columns) {
  const n = Math.max(1, columns | 0);
  const used = []; // used[row][col]
  const free = (r, c) => !used[r]?.[c];
  const mark = (r, c) => { (used[r] ??= [])[c] = true; };
  const cells = [];
  let height = 0;
  for (const card of cards) {
    const w = Math.min(card.cols, n), h = card.rows;
    let placed = null;
    for (let r = 0; !placed; r++) {
      for (let c = 0; c + w <= n && !placed; c++) {
        let ok = true;
        for (let dr = 0; dr < h && ok; dr++) for (let dc = 0; dc < w && ok; dc++) ok = free(r + dr, c + dc);
        if (ok) placed = { row: r, col: c };
      }
    }
    for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) mark(placed.row + dr, placed.col + dc);
    cells.push({ id: card.id, col: placed.col, row: placed.row, cols: w, rows: h });
    height = Math.max(height, placed.row + h);
  }
  return { cells, rows: height };
}

export const askPrompt = (card, path) =>
  `Dashboard card "${card.title}" (${card.id}): ${card.request}. Write the answer as short Markdown, at most ${BODY_LINES} lines, to ${path}, replacing the file. Reply "done" in chat.`;

// The card body as plain text: the first 12 lines, "…" when there are more, "No answer yet" when missing or empty.
export function bodyPreview(text) {
  const lines = String(text ?? "").replace(/\r\n/g, "\n").replace(/\s+$/, "").split("\n");
  if (lines.length === 1 && !lines[0].trim()) return NO_ANSWER;
  return lines.length > BODY_LINES ? [...lines.slice(0, BODY_LINES), "…"].join("\n") : lines.join("\n");
}

// Ask an agent for an update. `send(terminal, prompt)` is the program call (main.js passes one that runs
// hc send, which types only into an agent that is not blocked); it resolves to {code, stdout, stderr}.
// Returns {ok: true} or {ok: false, error}: a refused send (non-zero exit) is "Agent is waiting for you",
// unless the agent is gone or the program could not start.
export async function askUpdate(card, path, agents, send) {
  if (!(agents ?? []).some((a) => a.address === card.terminal)) return { ok: false, error: "agent gone" };
  let r;
  try { r = await send(card.terminal, askPrompt(card, path)); } catch (e) { return { ok: false, error: String(e?.message ?? e).slice(0, 200) }; }
  if (r?.code === 0) return { ok: true };
  return { ok: false, error: WAITING };
}
