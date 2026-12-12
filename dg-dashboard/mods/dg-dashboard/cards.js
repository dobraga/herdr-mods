// The dashboard model, pure (tested with bun): the saved cards and how they follow the agents, their order, the projects
// they are grouped in, which answers are unread, the arguments of a send and what its result means.
// main.js draws it, stores it and runs the send.
//
// Store (dashboard.json): { version: 2, cards: [{ id, space, spaceName, label, seen, updatedAt }] }.
// A card follows its agent by space and label (D1), not by terminal address; `hc` takes the agent's address, which
// main.js reads from the bound agent.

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
    seen: typeof c.seen === "string" ? c.seen : null,
    updatedAt: Number.isFinite(c.updatedAt) ? c.updatedAt : 0,
  };
  return out;
}

// Any text to `{version: 2, cards}`: a v2 store, or a v1 one migrated (id and space kept; label empty so the first
// agent of the space adopts it). Fields a card no longer has (request, expanded, askedAt) are dropped. Bad text gives no cards.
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
    const c = { id: newId(cards, now), space: str(a.space), spaceName: str(a.space_name), label: labelOf(a), seen: null, updatedAt: now };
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

// Projects (D2): one per space, in the order each space first appears in `bound` (urgency order). `name` is the space name,
// else its id; `agents` are its pairs in input order; `latest` is the pair with the largest finite `since` (the first on a tie).
export function groupProjects(bound) {
  const by = new Map();
  for (const b of bound ?? []) {
    const space = str(b.card.space);
    let p = by.get(space);
    if (!p) by.set(space, (p = { space, name: b.card.spaceName || space, agents: [], latest: b }));
    p.agents.push(b);
    const since = b.agent?.since;
    const best = p.latest.agent?.since;
    if (Number.isFinite(since) && !(Number.isFinite(best) && best >= since)) p.latest = b;
  }
  return [...by.values()];
}

// Unread (D4): `seen` is the first 200 characters of the last agent message the person saw on a card.
export const SEEN_CHARS = 200;
export const seenKey = (t) => String(t ?? "").slice(0, SEEN_CHARS);

// Agent messages after the seen one. A null `seen` (no baseline yet) is 0; an empty one counts them all; a seen text
// that is only the start of a message (taken while it streamed) matches it; one that is no longer on screen counts 1.
export function unreadCount(messages, seen) {
  if (seen == null) return 0;
  const keys = (Array.isArray(messages) ? messages : []).filter((m) => m?.role === "agent").map((m) => seenKey(m.text));
  if (!keys.length) return 0;
  if (seen === "") return keys.length;
  const key = seenKey(seen);
  for (let i = keys.length - 1; i >= 0; i--) if (keys[i] === key || keys[i].startsWith(key)) return keys.length - 1 - i;
  return 1;
}

// Stores the first 200 characters of `text` as the card's `seen`; the same array when it already is; `updatedAt` is left alone.
export function markSeen(cards, id, text) {
  const key = seenKey(text);
  const card = cards.find((c) => c.id === id);
  if (!card || card.seen === key) return cards;
  return cards.map((c) => (c.id === id ? { ...c, seen: key } : c));
}
