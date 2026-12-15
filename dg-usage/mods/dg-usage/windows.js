// windows.js: limit windows, pace projection, space shares, curves and headline texts for the Usage page. Pure.
// Times are epoch milliseconds; `now` is a Date or a number. Decision 9 of docs/tasks/plan-usage-all-agents.md.
// Partly adapted from herdr-powertools (github.com/stefanoginella/herdr-powertools, packages/agent-usage, Apache-2.0, Copyright 2026 Stefano Ginella): areaPoints() band polygons; changed: percent coordinates, samples from cumulative().
import { WINDOW_MS } from "./pace.js";
import { spaceOfCwd, providerLabel, lastDays, dayKey } from "./ledger.js";

const H = 3600000;
const DAY = 24 * H;
export const NOT_LOCAL = "not in local logs";
const ms = (t) => (t instanceof Date ? t.getTime() : Number(t));
const fin = (x) => typeof x === "number" && Number.isFinite(x);

/** "1d 6h", "3h 05m", "40m". */
export function fmtDuration(msec) {
  const m = Math.max(0, Math.round(msec / 60000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  if (d >= 1) return `${d}d ${h}h`;
  if (h >= 1) return `${h}h ${String(m % 60).padStart(2, "0")}m`;
  return `${m}m`;
}

/** 1st, 2nd, 3rd, 4th, 11th, 21st. */
function ordinal(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}

/** A model filter for an Antigravity group: "Gemini ..." takes gemini models, the other group takes the rest. */
export function agyModels(group) {
  const gem = /gemini/i.test(String(group ?? ""));
  return (model) => String(model ?? "").startsWith("gemini") === gem;
}

function windowMs(window, minutes) {
  if (fin(minutes) && minutes > 0) return minutes * 60000;
  if (WINDOW_MS[window]) return WINDOW_MS[window];
  const m = /^(\d+)m$/.exec(String(window ?? ""));
  return m ? Number(m[1]) * 60000 : null;
}

/**
 * Every limit window the page can draw: [{agent, key, label, window, group, pct, start, end, resetsAt}] (start and end in ms,
 * end = reset, start = end - window length). Skips disabled buckets and ones without a reset.
 * claude: shared usage.data.claude {fiveHour, sevenDay}; codex: ledger.limits.codex; opencode: parsed usage {go, budgets};
 * agyRows: parseAgyUsage rows.
 */
export function limitWindows({ claude, codex, opencode, agyRows } = {}, now = Date.now()) {
  void now;
  const out = [];
  const push = (agent, key, label, window, group, pct, resetsAt, minutes) => {
    const end = Date.parse(resetsAt ?? "");
    const len = windowMs(window, minutes);
    if (!fin(end) || !len || !fin(pct)) return;
    out.push({ agent, key, label, window, group: group ?? null, pct, start: end - len, end, resetsAt });
  };
  for (const [k, window, label] of [["fiveHour", "5h", "5h"], ["sevenDay", "weekly", "Weekly"]]) {
    const w = claude?.[k];
    if (w) push("claude", `claude:${window}`, label, window, null, Number(w.utilization), w.resets_at);
  }
  for (const w of codex?.windows ?? []) {
    push("codex", `codex:${w.window}`, w.window === "5h" ? "5h" : w.window === "weekly" ? "Weekly" : String(w.window), w.window, null, Number(w.pct), w.resetsAt, w.minutes);
  }
  for (const r of agyRows ?? []) {
    if (r.disabled) continue;
    push("antigravity", `antigravity:${r.group}:${r.window}`, r.window === "5h" ? "5h" : "Weekly", r.window, r.group, Number(r.pctUsed), r.resetsAt);
  }
  for (const [k, window, label] of [["rolling", "5h", "5h rolling"], ["weekly", "weekly", "Weekly"], ["monthly", "monthly", "Monthly"]]) {
    const m = opencode?.go?.[k];
    if (m) push("opencode", `opencode:${k}`, label, window, null, Number(m.percent), m.resetsAt);
  }
  for (const b of opencode?.budgets ?? []) push("opencode", `opencode:budget:${b.id}`, String(b.label ?? b.id), "monthly", null, Number(b.percent), b.resetsAt);
  return out;
}

/**
 * Linear projection of `pct` used at `now` over a window [start, end]: {projected, runsOutAt, perDay, budgetPerDay, perHour,
 * budgetPerHour, tooEarly}; {stale: true} once the reset has passed. Too early (under max(30 min, 2 % of the window) or pct <= 0): projected null.
 */
export function project(pct, start, end, now) {
  now = ms(now);
  if (now > end) return { stale: true };
  const elapsed = now - start;
  const len = end - start;
  const tooEarly = !(pct > 0) || elapsed < Math.max(30 * 60000, 0.02 * len);
  const days = Math.max(elapsed, 1) / DAY;
  const left = Math.max(end - now, 1);
  const base = {
    perDay: pct / days,
    budgetPerDay: (100 - pct) / (left / DAY),
    perHour: pct / (Math.max(elapsed, 1) / H),
    budgetPerHour: (100 - pct) / (left / H),
  };
  if (tooEarly) return { projected: null, runsOutAt: null, ...base, tooEarly: true };
  const projected = (pct * len) / elapsed;
  return { projected, runsOutAt: projected >= 100 ? start + (elapsed * 100) / pct : null, ...base, tooEarly: false };
}

/** "stale" | "dry" | "tight" | "ok" | "unknown". */
export function verdict(p, critical = 90) {
  if (p?.stale) return "stale";
  if (p?.projected == null) return "unknown";
  if (p.projected >= 100) return "dry";
  return p.projected >= critical ? "tight" : "ok";
}

const hourRe = /^(\d{4})-(\d\d)-(\d\d)T(\d\d)$/;

const hourCache = new Map(); // "YYYY-MM-DDTHH" -> [from, to]; the same hours repeat across sessions
const rawCache = new WeakMap(); // ledger -> Map(key -> raw hour items); a new ledger object = a new cache

/** Hour items of one provider, every model: [{space, model, from, to, cost, tok}]. Cached per ledger, spaces list, home and machine. */
function rawBuckets(ledger, provider, ctx) {
  let byKey = rawCache.get(ledger);
  if (!byKey) rawCache.set(ledger, (byKey = new Map()));
  const owner = ctx.spaces && typeof ctx.spaces === "object" ? ctx.spaces : null;
  const key = `${provider}\0${ctx.home ?? ""}\0${ctx.machine ?? ""}`;
  const hit = byKey.get(key);
  if (hit && hit.owner === owner) return hit.items;
  const items = [];
  for (const s of Object.values(ledger.sessions ?? {})) {
    if ((s.provider ?? "claude") !== provider) continue;
    const space = spaceOfCwd(s.cwd, ctx.spaces, ctx.home, ctx.machine)?.name ?? "Other";
    for (const [h, v] of Object.entries(s.byHour ?? {})) {
      let r = hourCache.get(h);
      if (!r) {
        const m = hourRe.exec(h);
        if (!m) continue;
        r = [new Date(+m[1], +m[2] - 1, +m[3], +m[4]).getTime(), new Date(+m[1], +m[2] - 1, +m[3], +m[4] + 1).getTime()];
        hourCache.set(h, r);
      }
      items.push({ space, model: s.model, from: r[0], to: r[1], cost: v.cost ?? null, tok: (Number(v.in) || 0) + (Number(v.out) || 0) + (Number(v.cacheWrite) || 0) });
    }
  }
  byKey.set(key, { owner, items });
  return items;
}

/** Hour buckets of the matching sessions: [{space, from, to, cost, tok, weight}] with a weight rule picked for the whole set. */
function buckets(ledger, { provider, models }, ctx = {}) {
  if (!ledger) return [];
  const items = rawBuckets(ledger, provider, ctx).filter((i) => !models || models(i.model)).map((i) => ({ ...i }));
  const byCost = items.some((i) => i.cost > 0);
  for (const i of items) i.weight = byCost ? i.cost ?? 0 : i.tok;
  return items;
}

/** Names of the spaces kept apart (>= 3 % of the total) in weight order; the rest are "Other". */
function keptSpaces(items) {
  const by = new Map();
  for (const i of items) by.set(i.space, (by.get(i.space) ?? 0) + i.weight);
  const total = [...by.values()].reduce((a, b) => a + b, 0);
  const kept = [...by].filter(([n, w]) => n !== "Other" && w / total >= 0.03).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  return { total, kept };
}

/**
 * Weight per space over [from, to]: [{space, weight, share}] sorted by weight. Weight is cost when any bucket has one, else tokens.
 * Spaces under 3 % merge into "Other". No local weight: one entry {space: "not in local logs", weight: 0, share: 1}.
 * q: {provider, from, to, models?: (model) => bool}; ctx: {spaces, home, machine}.
 */
export function shares(ledger, q, ctx = {}) {
  const items = buckets(ledger, q, ctx).filter((i) => i.from < q.to && i.to > q.from && i.weight > 0);
  const { total, kept } = keptSpaces(items);
  if (!(total > 0)) return [{ space: NOT_LOCAL, weight: 0, share: 1 }];
  const by = new Map();
  for (const i of items) {
    const n = kept.includes(i.space) ? i.space : "Other";
    by.set(n, (by.get(n) ?? 0) + i.weight);
  }
  return [...by].map(([space, weight]) => ({ space, weight, share: weight / total })).sort((a, b) => b.weight - a.weight);
}

/** Columns per slot for the per-day view: a day; 7 days for a 20+ day window; a fifth of the window under a day. */
export function dayCount(w) {
  const len = w.end - w.start;
  return len >= 20 * DAY ? Math.max(1, Math.round(len / (7 * DAY))) : len >= DAY ? Math.max(1, Math.round(len / DAY)) : 5;
}

/**
 * The curve of one limit window: n columns (default about one an hour: 12 to 180), each {t (slot end), at (time its value was
 * taken: min(t, now) for a past column, t for a future one), parts: {space: value} | null, total, future, even}. A slot that has
 * started is "past": cumulative weight per space at min(slot end, now), scaled so the value at now equals w.pct. A slot after
 * now is "future": one value on the line from pct to min(projected, 100) (flat at pct when projected is null).
 * `even` = 100 * i / n at the slot end. Pass dayCount(w) as n for one column per day.
 * w: a limitWindows entry; its agent is the provider, agy windows filter models by group.
 */
export function cumulative(ledger, w, ctx, now, n) {
  now = ms(now);
  const len = w.end - w.start;
  n ??= Math.min(180, Math.max(12, Math.round(len / H)));
  const provider = w.agent;
  const items = buckets(ledger, { provider, models: provider === "antigravity" ? agyModels(w.group) : null }, ctx).filter((i) => i.to > w.start && i.from < w.end && i.weight > 0);
  const { kept } = keptSpaces(items);
  const names = [...kept, ...(items.some((i) => !kept.includes(i.space)) ? ["Other"] : [])];
  const nameOf = (i) => (kept.includes(i.space) ? i.space : "Other");
  const overlap = (i, T) => Math.max(0, Math.min(i.to, T) - Math.max(i.from, w.start)) / (i.to - i.from);
  const totals = Object.fromEntries(names.map((nm) => [nm, 0]));
  for (const i of items) totals[nameOf(i)] += i.weight * overlap(i, now);
  const totalNow = Object.values(totals).reduce((a, b) => a + b, 0);
  const p = project(w.pct, w.start, w.end, now);
  const target = p.projected == null ? w.pct : Math.min(p.projected, 100);
  const step = len / n;
  const isPast = (i) => !(w.start + (i - 1) * step >= now && i > 1);
  // One pass over the items for every past column: an item adds its overlap with the few columns that cut it, and its whole
  // weight to a running sum from the first column past its end (a bucket is an hour, a column about as long).
  const Ts = [];
  for (let i = 1; i <= n && isPast(i); i++) Ts.push(Math.min(w.start + i * step, now));
  const after = (v, strict) => { let lo = 0, hi = Ts.length; while (lo < hi) { const m = (lo + hi) >> 1; if (strict ? Ts[m] > v : Ts[m] >= v) hi = m; else lo = m + 1; } return lo; };
  const part = Object.fromEntries(names.map((nm) => [nm, new Float64Array(Ts.length + 1)])); // items cutting a column
  const whole = Object.fromEntries(names.map((nm) => [nm, new Float64Array(Ts.length + 1)])); // items ended before it, by first column
  for (const it of items) {
    const a = part[nameOf(it)];
    const wh = whole[nameOf(it)];
    const lo = Math.max(it.from, w.start);
    const j0 = after(lo, true);
    const j1 = after(it.to, false);
    for (let j = j0; j < j1; j++) a[j] += (it.weight * (Ts[j] - lo)) / (it.to - it.from);
    wh[j1] += (it.weight * (it.to - lo)) / (it.to - it.from);
  }
  const run = Object.fromEntries(names.map((nm) => [nm, 0]));
  const upTo = (j) => { // the column j of Ts: running sum of whole items plus the items cutting it
    const out = {};
    for (const nm of names) { run[nm] += whole[nm][j]; out[nm] = run[nm] + part[nm][j]; }
    return out;
  };
  let nextPast = 0;
  const cols = [];
  for (let i = 1; i <= n; i++) {
    const t = w.start + i * step;
    const even = (100 * i) / n;
    if (w.start + (i - 1) * step >= now && i > 1) {
      const f = w.end > now ? (t - now) / (w.end - now) : 1;
      cols.push({ t, parts: null, total: w.pct + (target - w.pct) * Math.min(1, Math.max(0, f)), at: t, future: true, even });
      continue;
    }
    const T = Math.min(t, now);
    let parts;
    if (totalNow > 0) {
      parts = upTo(nextPast++);
      for (const k of Object.keys(parts)) parts[k] = (parts[k] * w.pct) / totalNow;
    } else {
      parts = { [NOT_LOCAL]: now > w.start ? (w.pct * (T - w.start)) / (now - w.start) : w.pct };
    }
    cols.push({ t, at: T, parts, total: Object.values(parts).reduce((a, b) => a + b, 0), future: false, even });
  }
  return cols;
}

/**
 * Outlines of the area chart, in percent of the chart box: x from the window start (0) to its end (100), y downward
 * (0 = 100 % used, 100 = 0 %), clamped to 0..100 and rounded to 3 decimals. cols: cumulative()'s result.
 * {bands: [{name, pts}] (bottom band first, each a closed polygon: its top edge from [0, 100], then the band below in
 * reverse, then [0, 100]), projection: [[x, y], [x, y]] from now to the reset | null, even: [[0, 100], [100, 0]]}.
 */
export function areaPoints(cols, w, now) {
  now = ms(now);
  const clamp = (v) => Math.round(Math.min(100, Math.max(0, v)) * 1000) / 1000;
  const x = (t) => clamp(((t - w.start) / (w.end - w.start)) * 100);
  const y = (pct) => clamp(100 - pct);
  const even = [[0, 100], [100, 0]];
  const past = [];
  for (const c of cols.filter((c) => !c.future)) if (!past.length || c.at !== past[past.length - 1].at) past.push(c);
  if (!past.length) return { bands: [], projection: null, even };
  const names = Object.keys(past[0].parts);
  const bands = names.map((name, b) => {
    const top = (c) => [x(c.at), y(names.slice(0, b + 1).reduce((a, k) => a + (c.parts[k] ?? 0), 0))];
    const under = (c) => (b === 0 ? [x(c.at), 100] : [x(c.at), y(names.slice(0, b).reduce((a, k) => a + (c.parts[k] ?? 0), 0))]);
    return { name, pts: [[0, 100], ...past.map(top), ...past.map(under).reverse(), [0, 100]] };
  });
  const last = cols[cols.length - 1];
  const projection = last.future ? [[x(now), y(w.pct)], [x(last.t), y(last.total)]] : null;
  return { bands, projection, even };
}

/** Top 3 spaces by weight in the last `hours` hours: [{space, weight, share}], empty when quiet. */
export function burningNow(ledger, provider, now, ctx, hours = 2, models = null) {
  now = ms(now);
  return shares(ledger, { provider, from: now - hours * H, to: now, models }, ctx).filter((s) => s.weight > 0).slice(0, 3);
}

/**
 * OpenCode without plan limits: the month so far. {start, end, spent, unit: "cost"|"tokens", projected, shares, fromDay}.
 * fromDay is the day of the month the ledger starts at when the 1st is no longer kept (31st of a month), else null.
 */
export function monthSpend(ledger, provider, now, ctx = {}) {
  now = ms(now);
  const d = new Date(now);
  const start = new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 1).getTime();
  const first = dayKey(new Date(start));
  const days = Object.entries(ledger?.days ?? {}).filter(([k]) => k >= first);
  const rows = days.flatMap(([, m]) => Object.values(m)).filter((v) => (v.provider ?? "claude") === provider);
  const cost = rows.filter((v) => v.cost != null);
  const unit = cost.length ? "cost" : "tokens";
  const spent = unit === "cost" ? cost.reduce((a, v) => a + v.cost, 0) : rows.reduce((a, v) => a + (Number(v.in) || 0) + (Number(v.out) || 0) + (Number(v.cacheWrite) || 0), 0);
  const kept = lastDays(30, new Date(now))[0];
  const fromDay = kept > first ? Number(kept.slice(8)) : null;
  // Shares by space from the per-day parts of each session.
  const by = new Map();
  for (const s of Object.values(ledger?.sessions ?? {})) {
    if ((s.provider ?? "claude") !== provider) continue;
    const name = spaceOfCwd(s.cwd, ctx.spaces, ctx.home, ctx.machine)?.name ?? "Other";
    for (const [k, v] of Object.entries(s.byDay ?? {})) {
      if (k < first) continue;
      by.set(name, (by.get(name) ?? 0) + (unit === "cost" ? v.cost ?? 0 : (Number(v.in) || 0) + (Number(v.out) || 0) + (Number(v.cacheWrite) || 0)));
    }
  }
  const total = [...by.values()].reduce((a, b) => a + b, 0);
  const sh = total > 0 ? [...by].map(([space, weight]) => ({ space, weight, share: weight / total })).sort((a, b) => b.weight - a.weight) : [{ space: NOT_LOCAL, weight: 0, share: 1 }];
  const elapsed = Math.max(now - start, 1);
  return { start, end, spent, unit, projected: (spent * (end - start)) / elapsed, shares: sh, fromDay };
}

/** The window each agent's headline, timeline and curve use: [{agent, w, p}] (Decision 9). */
export function pickWindows(wins, now, critical = 90) {
  void critical;
  const by = new Map();
  for (const w of wins) by.set(w.agent, [...(by.get(w.agent) ?? []), w]);
  const out = [];
  for (const [agent, list] of by) {
    const weekly = list.filter((w) => w.window === "weekly");
    const pool = agent === "opencode" ? list : weekly.length ? weekly : list;
    let best = null;
    for (const w of pool) {
      const p = project(w.pct, w.start, w.end, now);
      if (!best || (p.projected ?? -1) > (best.p.projected ?? -1)) best = { agent, w, p };
    }
    if (best) out.push(best);
  }
  return out;
}

const num = (x) => (x >= 10 ? String(Math.round(x)) : String(Math.round(x * 10) / 10));

/**
 * Headline {text, sub} for one agent. w: its window (or null), p: its projection. opts: {now, critical, reason,
 * groups: [{group, pct}] (Antigravity), month: monthSpend result (OpenCode without limits)}.
 */
export function headline(agent, w, p, opts = {}) {
  const name = providerLabel(agent);
  if (opts.month) {
    const m = opts.month;
    const money = (x) => (m.unit === "cost" ? `$${x.toFixed(2)}` : `${Math.round(x)} tokens`);
    const days = Math.max((ms(opts.now) - m.start) / DAY, 1 / 24);
    const last = new Date(m.end - 1).getDate();
    const note = m.fromDay ? ` (from the ${ordinal(m.fromDay)})` : "";
    return { text: `${name} is on ${money(m.spent)} this month.`, sub: `Using ${money(m.spent / days)} a day. Up to ${money(m.projected)} by the ${ordinal(last)}.${note}` };
  }
  if (!w || !p) return { text: `${name}: limits n/a.`, sub: opts.reason ?? "" };
  const v = verdict(p, opts.critical ?? 90);
  if (v === "stale") return { text: `${name} limits are from before the last reset.`, sub: "" };
  if (v === "unknown") return { text: `${name} is at ${Math.round(w.pct)}%.`, sub: "Too early in the window to project." };
  const text = v === "dry" ? `${name} runs dry in ${fmtDuration(p.runsOutAt - ms(opts.now))}.` : `${name} is heading for ${Math.round(p.projected)}%.`;
  let sub;
  if (opts.groups?.length) sub = opts.groups.map((g) => `${g.group} at ${Math.round(g.pct)}%`).join(", ") + ".";
  else if (w.end - w.start >= DAY) sub = `Using ${num(p.perDay)}% a day. ${num(p.budgetPerDay)}% would last.`;
  else sub = `Using ${num(p.perHour)}% an hour. ${num(p.budgetPerHour)}% would last.`;
  return { text, sub };
}
