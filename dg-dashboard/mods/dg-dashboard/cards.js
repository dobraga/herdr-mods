// The dashboard model, pure (tested with bun): the saved cards and how they follow the agents, their order, the
// rows they are laid out in, the prompt that asks an agent for an update, the arguments of a send and what its result means.
// main.js draws it, stores it and runs the send.
//
// Store (dashboard.json): { version: 2, cards: [{ id, space, spaceName, label, request, expanded, askedAt?, updatedAt }] }.
// A card follows its agent by space and label (D1), not by terminal address; `hc` takes the agent's address, which
// main.js reads from the bound agent.

export const MIN_CARD_PX = 320; // estimated minimum card width
export const MAX_COLUMNS = 4;
export const BODY_LINES = 12;
export const DEFAULT_REQUEST = "Summarize what you are working on and what is left";
export const NO_ANSWER = "No answer yet";
export const WAITING = "Agent is waiting for you";
export const NO_AGENT = "No agent";

const str = (v) => (typeof v === "string" ? v : "");

// `c-` + the time in base 36; a later time when that id is taken (cards added in the same millisecond).
export function newId(cards, now) {
  const taken = new Set(cards.map((c) => c.id));
  let t = now;
  while (taken.has(`c-${t.toString(36)}`)) t += 1;
  return `c-${t.toString(36)}`;
}

const touch = (cards, id, now, patch) => cards.map((c) => (c.id === id ? { ...c, ...patch, updatedAt: now } : c));

export function setRequest(cards, id, request, now = Date.now()) {
  const text = String(request ?? "").trim();
  if (!text) return cards;
  return touch(cards, id, now, { request: text });
}

export const markAsked = (cards, id, now) => touch(cards, id, now, { askedAt: now });

export const gridColumns = (width) => Math.min(MAX_COLUMNS, Math.max(1, Math.floor((Number(width) || 0) / MIN_CARD_PX)));

export const askPrompt = (card, path) =>
  `Dashboard card "${card.title}" (${card.id}): ${card.request}. Write the answer as short Markdown, at most ${BODY_LINES} lines, to ${path}, replacing the file. Reply "done" in chat.`;

// `hc send` arguments: the text goes after `--` so a text that starts with a dash is never read as a flag.
export const sendArgs = (address, text) => ["send", address, "--", text];

// Type free text into an agent's terminal. `address` is the bound agent's terminal address (null: no live agent). `send(address, text)`
// is the program call (main.js passes one that runs hc send, which types only into an agent that is not blocked); it resolves to
// {code, stdout, stderr}. Returns {ok: true} or {ok: false, error}: blank text sends nothing (error null); no address is "No agent";
// a refused send (non-zero exit) is "Agent is waiting for you", unless the program could not start.
export async function sendMessage(address, text, send) {
  const body = String(text ?? "").trim();
  if (!body) return { ok: false, error: null };
  if (!address) return { ok: false, error: NO_AGENT };
  let r;
  try { r = await send(address, body); } catch (e) { return { ok: false, error: String(e?.message ?? e).slice(0, 200) }; }
  if (r?.code === 0) return { ok: true };
  return { ok: false, error: WAITING };
}

// Ask an agent for an update: sendMessage with the card's prompt.
export const askUpdate = (card, path, address, send) => sendMessage(address, askPrompt(card, path), send);

// ---- Store v2 (D1, D2, D6): cards follow the agent by space and label, not by terminal address. ----

export const STORE_VERSION = 2;
export const MAX_SAVED = 200;
export const URGENCY = ["blocked", "done", "working", "idle"];
export const STATE_LABEL = { blocked: "Blocked", done: "Waiting", working: "Working", idle: "Idle" };

function cleanSaved(c) {
  if (!c || typeof c !== "object" || typeof c.id !== "string" || !c.id) return null;
  const out = {
    id: c.id,
    space: str(c.space),
    spaceName: str(c.spaceName),
    label: str(c.label),
    request: str(c.request) || DEFAULT_REQUEST,
    expanded: c.expanded === true,
    updatedAt: Number.isFinite(c.updatedAt) ? c.updatedAt : 0,
  };
  if (Number.isFinite(c.askedAt)) out.askedAt = c.askedAt;
  return out;
}

// Any text to `{version: 2, cards}`: a v2 store, or a v1 one migrated (id, space, request and askedAt kept;
// label empty so the first agent of the space adopts it). Bad text gives no cards.
export function parseStore(text) {
  let data;
  try { data = JSON.parse(text ?? ""); } catch { return { version: STORE_VERSION, cards: [] }; }
  const list = Array.isArray(data?.cards) ? data.cards : [];
  const seen = new Set();
  const cards = [];
  for (const c of list) {
    const card = cleanSaved(c);
    if (!card || seen.has(card.id)) continue;
    seen.add(card.id);
    cards.push(card);
  }
  return { version: STORE_VERSION, cards };
}

export const serializeStore = (cards) => JSON.stringify({ version: STORE_VERSION, cards }, null, 2) + "\n";

// The label of an agent's card: its pane name, else its tab name, else "".
export const labelOf = (agent) => agent?.pane_name || agent?.tab_name || "";

// Pairs the live agents with saved cards (D1): same space and label; else adoption of the oldest unused card of
// the space whose key no live agent has; else a new card. Unbound cards are kept, at most 200 (the oldest unbound
// go first, their ids in `dropped`). Returns { bound: [{ card, agent }], saved, changed, dropped }.
export function bindCards(saved, agents, now) {
  const list = (agents ?? []).filter((a) => a?.address);
  const cards = [...(saved ?? [])];
  const used = new Set();
  const pairs = new Map(); // agent index -> card
  const key = (space, label) => `${space}\u0000${label}`;
  const live = new Set(list.map((a) => key(str(a.space), labelOf(a))));
  let changed = false;
  list.forEach((a, i) => {
    const c = cards.find((x) => !used.has(x.id) && x.space === str(a.space) && x.label === labelOf(a));
    if (c) { used.add(c.id); pairs.set(i, c); }
  });
  list.forEach((a, i) => {
    if (pairs.has(i)) return;
    const c = cards
      .filter((x) => !used.has(x.id) && x.space === str(a.space) && !live.has(key(x.space, x.label)))
      .sort((p, q) => p.updatedAt - q.updatedAt)[0];
    if (c) { used.add(c.id); pairs.set(i, { ...c, label: labelOf(a), updatedAt: now }); changed = true; }
  });
  list.forEach((a, i) => {
    if (pairs.has(i)) return;
    const c = { id: newId(cards, now), space: str(a.space), spaceName: str(a.space_name), label: labelOf(a), request: DEFAULT_REQUEST, expanded: false, updatedAt: now };
    cards.push(c);
    used.add(c.id);
    pairs.set(i, c);
    changed = true;
  });
  const bound = [];
  list.forEach((a, i) => {
    let c = pairs.get(i);
    if (c.spaceName !== str(a.space_name)) { c = { ...c, spaceName: str(a.space_name) }; changed = true; }
    const at = cards.findIndex((x) => x.id === c.id);
    if (cards[at] !== c) cards[at] = c;
    bound.push({ card: c, agent: a });
  });
  let dropped = [];
  if (cards.length > MAX_SAVED) {
    const unbound = cards.filter((c) => !used.has(c.id)).sort((p, q) => p.updatedAt - q.updatedAt);
    dropped = unbound.slice(0, cards.length - MAX_SAVED).map((c) => c.id);
    changed = true;
  }
  const out = cards.filter((c) => !dropped.includes(c.id));
  return { bound, saved: out, changed, dropped };
}

// Blocked, waiting (done), working, idle, then unknown; within a state the longest wait (oldest `since`) first, then name.
export function orderCards(bound) {
  const rank = (b) => { const i = URGENCY.indexOf(b.agent?.status); return i < 0 ? URGENCY.length : i; };
  const since = (b) => (Number.isFinite(b.agent?.since) ? b.agent.since : Infinity);
  const name = (b) => `${b.card.spaceName} ${b.card.label}`;
  return [...bound].sort((x, y) => rank(x) - rank(y) || (since(x) === since(y) ? 0 : since(x) < since(y) ? -1 : 1) || name(x).localeCompare(name(y)));
}

// Card ids into rows of `columns`; an expanded card takes a row of its own.
export function layoutRows(ids, columns, expanded = []) {
  const n = Math.max(1, columns | 0);
  const rows = [];
  let row = [];
  const flush = () => { if (row.length) rows.push(row); row = []; };
  for (const id of ids) {
    if (expanded.includes(id)) { flush(); rows.push([id]); continue; }
    row.push(id);
    if (row.length === n) flush();
  }
  flush();
  return rows;
}

// Adds the id, or removes it when present; always a new array.
export const toggleExpanded = (expanded, id) => (expanded.includes(id) ? expanded.filter((x) => x !== id) : [...expanded, id]);
