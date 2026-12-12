// ledger.js: views over the scanner's ledger (usage-scan.py). Pure, no imports: the page (main.js) and the tests use it.
// Ledger: {generatedAt, days: {date: {model: {provider, in, out, cacheRead, cacheWrite, cost}}},
//          sessions: {id: {provider, cwd, first, last, model, in, out, cacheRead, cacheWrite, cost, byDay: {date: {...}}}},
//          skills: {name: {provider, loads, tokensEst, costEst, last, byDay: {date: loads}, tokensByDay, costByDay}},
//          providers: {name: {status: "ok" | "n/a", reason?}}}
// Dates are local YYYY-MM-DD. A null cost means "model not in the price table".

export const PERIODS = [
  { value: "today", label: "Today", days: 1 },
  { value: "7d", label: "7 days", days: 7 },
  { value: "30d", label: "30 days", days: 30 },
];
export const GROUPS = [
  { value: "space", label: "Space" },
  { value: "session", label: "Session" },
  { value: "model", label: "Model" },
  { value: "skill", label: "Skill" },
  { value: "provider", label: "Provider" },
];
export const PROVIDER_LABEL = { claude: "Claude", codex: "Codex", opencode: "OpenCode", antigravity: "Antigravity" };
export const providerLabel = (p) => PROVIDER_LABEL[p] ?? String(p ?? "");

const KEYS = ["in", "out", "cacheRead", "cacheWrite"];
const zero = () => ({ in: 0, out: 0, cacheRead: 0, cacheWrite: 0, cost: null });
function add(acc, v) {
  for (const k of KEYS) acc[k] += Number(v?.[k] ?? 0) || 0;
  if (v?.cost != null) acc.cost = (acc.cost ?? 0) + v.cost;
  else if (KEYS.some((k) => v?.[k])) acc.partial = true;
  if (v?.partial || v?.unpriced) acc.partial = true; // a session row already marked partial keeps the "+" in the groups it joins
  return acc;
}

/** Local YYYY-MM-DD of a Date. */
export function dayKey(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The last `n` local dates up to `now`, oldest first. */
export function lastDays(n, now = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push(dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  return out;
}

const pick = (obj, keep) => Object.fromEntries(Object.entries(obj ?? {}).filter(([d]) => keep.has(d)));

/** The ledger cut to a period ("today", "7d", "30d"): days kept, sessions and skills re-summed from their per-day parts. */
export function filterPeriod(ledger, period, now = new Date()) {
  const n = PERIODS.find((p) => p.value === period)?.days ?? 30;
  const keep = new Set(lastDays(n, now));
  const sessions = {};
  for (const [id, s] of Object.entries(ledger?.sessions ?? {})) {
    const byDay = pick(s.byDay, keep);
    if (!Object.keys(byDay).length) continue;
    const tot = Object.values(byDay).reduce(add, zero());
    sessions[id] = { ...s, ...tot, byDay };
  }
  const skills = {};
  for (const [name, k] of Object.entries(ledger?.skills ?? {})) {
    const byDay = pick(k.byDay, keep);
    if (!Object.keys(byDay).length) continue;
    const costs = Object.values(pick(k.costByDay, keep));
    skills[name] = {
      ...k,
      byDay,
      tokensByDay: pick(k.tokensByDay, keep),
      costByDay: pick(k.costByDay, keep),
      loads: Object.values(byDay).reduce((a, b) => a + b, 0),
      tokensEst: Object.values(pick(k.tokensByDay, keep)).reduce((a, b) => a + b, 0),
      costEst: costs.length ? costs.reduce((a, b) => a + b, 0) : null,
    };
  }
  return { ...ledger, days: pick(ledger?.days, keep), sessions, skills };
}

/** The ledger with only one provider's rows ("all" keeps everything). */
export function filterProvider(ledger, provider) {
  if (!provider || provider === "all") return ledger;
  const only = (obj) => Object.fromEntries(Object.entries(obj ?? {}).filter(([, v]) => (v.provider ?? "claude") === provider));
  const days = {};
  for (const [d, models] of Object.entries(ledger?.days ?? {})) {
    const m = only(models);
    if (Object.keys(m).length) days[d] = m;
  }
  return { ...ledger, days, sessions: only(ledger?.sessions), skills: only(ledger?.skills) };
}

/** {in, out, cacheRead, cacheWrite, cost, partial?}: partial when some tokens have no price. */
export function totals(ledger) {
  const acc = zero();
  for (const models of Object.values(ledger?.days ?? {})) for (const v of Object.values(models)) add(acc, v);
  return acc;
}

/** One bar per day for the last `n` days, oldest first: {date, tokens (in + out + cache write), cost}. */
export function dailyBars(ledger, now = new Date(), n = 30) {
  return lastDays(n, now).map((date) => {
    const acc = Object.values(ledger?.days?.[date] ?? {}).reduce(add, zero());
    return { date, tokens: acc.in + acc.out + acc.cacheWrite, cost: acc.cost, ...(acc.partial ? { partial: true } : {}) };
  });
}

/** The space whose folder holds `cwd` (longest folder wins, on a path boundary); only spaces of this machine.
 *  An empty folder means the home folder. Null when none matches. */
export function spaceOfCwd(cwd, spaces, home = "") {
  if (!cwd) return null;
  let best = null;
  let bestLen = -1;
  for (const s of spaces ?? []) {
    if (s?.machine) continue;
    const folder = String(s.folder || home || "").replace(/\/+$/, "");
    if (!folder) continue;
    if (cwd !== folder && !cwd.startsWith(folder + "/")) continue;
    if (folder.length > bestLen) { best = s; bestLen = folder.length; }
  }
  return best;
}

const base = (p) => String(p ?? "").split("/").filter(Boolean).pop() ?? "";
const sortRows = (rows) => rows.sort((a, b) => (b.cost ?? -1) - (a.cost ?? -1) || b.in + b.out - (a.in + a.out) || String(a.label).localeCompare(String(b.label)));

/**
 * Rows for the table, sorted by cost then tokens. kind: "space" | "session" | "model" | "skill" | "provider".
 * ctx: {spaces, home, names: {sessionId: live terminal title}}. Token rows: {key, label, provider, in, out, cacheRead,
 * cacheWrite, cost, partial?}; skill rows: {key, label, provider, loads, tokensEst, cost}.
 */
export function groupBy(ledger, kind, ctx = {}) {
  const rows = new Map();
  const into = (key, label, provider, v) => {
    if (!rows.has(key)) rows.set(key, { key, label, provider, ...zero() });
    add(rows.get(key), v);
  };
  if (kind === "skill") {
    const out = Object.entries(ledger?.skills ?? {}).map(([name, k]) => ({ key: name, label: name, provider: k.provider ?? "claude", loads: k.loads ?? 0, tokensEst: k.tokensEst ?? 0, cost: k.costEst ?? null }));
    return out.sort((a, b) => b.loads - a.loads || (b.cost ?? -1) - (a.cost ?? -1) || a.label.localeCompare(b.label));
  }
  if (kind === "model" || kind === "provider") {
    for (const models of Object.values(ledger?.days ?? {})) {
      for (const [model, v] of Object.entries(models)) {
        const p = v.provider ?? "claude";
        if (kind === "model") into(model, model, p, v);
        else into(p, providerLabel(p), p, v);
      }
    }
    return sortRows([...rows.values()]);
  }
  for (const [id, s] of Object.entries(ledger?.sessions ?? {})) {
    const p = s.provider ?? "claude";
    if (kind === "session") {
      const name = ctx.names?.[id];
      into(id, name || `${base(s.cwd) || "?"} · ${id.slice(0, 8)}`, p, s);
    } else {
      const sp = spaceOfCwd(s.cwd, ctx.spaces, ctx.home);
      into(sp ? sp.id : "other", sp ? sp.name : "Other", p, s);
    }
  }
  return sortRows([...rows.values()]);
}

/** Providers without token data: [{provider, label, reason}], for the "n/a" rows. */
export function naProviders(ledger) {
  return Object.entries(ledger?.providers ?? {})
    .filter(([, v]) => v?.status !== "ok")
    .map(([p, v]) => ({ provider: p, label: providerLabel(p), reason: v?.reason ?? "no data" }));
}

/** 950, 12K, 1.2M, 3.4B. */
export function fmtTokens(n) {
  const v = Number(n) || 0;
  const unit = (x, s) => `${x >= 100 ? Math.round(x) : Math.round(x * 10) / 10}${s}`;
  // Round first: 999999 is "1M", not "1000K".
  const r = (x) => (x >= 100 ? Math.round(x) : Math.round(x * 10) / 10);
  if (v >= 1e9 || r(v / 1e6) >= 1000) return unit(v / 1e9, "B");
  if (v >= 1e6 || r(v / 1e3) >= 1000) return unit(v / 1e6, "M");
  if (v >= 1e3 || Math.round(v) >= 1000) return unit(v / 1e3, "K");
  return String(Math.round(v));
}

/** "~$31.40" (an estimate), "<$0.01", "n/a" for no price. */
export function fmtCost(c) {
  if (c == null || !Number.isFinite(Number(c))) return "n/a";
  const v = Number(c);
  if (v > 0 && v < 0.01) return "<$0.01";
  return `~$${v.toFixed(2)}`;
}
