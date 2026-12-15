import { test, expect } from "bun:test";
import { filterPeriod, filterProvider, groupBy, totals, dailyBars, dailyByProvider, shareByProvider, unpricedModels, tokenCount, spaceOfCwd, spaceLabel, fmtTokens, fmtCost, naProviders, lastDays, dayKey } from "../mods/dg-usage/ledger.js";

// Local dates relative to "now", so the test holds in any time zone.
const NOW = new Date(2026, 11, 10, 15, 0, 0);
const [D9, D3, D0] = [9, 3, 0].map((i) => dayKey(new Date(2026, 11, 10 - i)));
const t = (i, o, cr, cw, cost) => ({ in: i, out: o, cacheRead: cr, cacheWrite: cw, cost });

const LEDGER = {
  generatedAt: "2026-12-10T15:00:00",
  days: {
    [D9]: { "claude-opus-5-5": { provider: "claude", ...t(100, 10, 1000, 50, 1.0) } },
    [D3]: { "claude-sonnet-5-5": { provider: "claude", ...t(40, 4, 0, 0, 0.25) } },
    [D0]: {
      "claude-opus-5-5": { provider: "claude", ...t(20, 2, 0, 0, 0.5) },
      "claude-mystery": { provider: "claude", ...t(7, 1, 0, 0, null) },
    },
  },
  sessions: {
    "aaaaaaaa-1111": { provider: "claude", cwd: "/home/me/src/api", model: "claude-opus-5-5", ...t(120, 12, 1000, 50, 1.5), byDay: { [D9]: t(100, 10, 1000, 50, 1.0), [D0]: t(20, 2, 0, 0, 0.5) } },
    "bbbbbbbb-2222": { provider: "claude", cwd: "/home/me/src/api/web", model: "claude-sonnet-5-5", ...t(40, 4, 0, 0, 0.25), byDay: { [D3]: t(40, 4, 0, 0, 0.25) } },
    "cccccccc-3333": { provider: "claude", cwd: "/tmp/scratch", model: "claude-mystery", ...t(7, 1, 0, 0, null), byDay: { [D0]: t(7, 1, 0, 0, null) } },
  },
  skills: {
    "plan-x": { provider: "claude", loads: 3, tokensEst: 300, costEst: 0.003, byDay: { [D9]: 2, [D0]: 1 }, tokensByDay: { [D9]: 200, [D0]: 100 }, costByDay: { [D9]: 0.002, [D0]: 0.001 } },
    "review-y": { provider: "claude", loads: 1, tokensEst: 40, costEst: null, byDay: { [D3]: 1 }, tokensByDay: { [D3]: 40 }, costByDay: {} },
  },
  providers: { claude: { status: "ok" }, codex: { status: "n/a", reason: "no data on this machine" } },
};

const SPACES = [
  { id: "sp-api", name: "demo-api", folder: "/home/me/src/api", machine: null },
  { id: "sp-web", name: "demo-web", folder: "/home/me/src/api/web", machine: null },
  { id: "sp-remote", name: "remote", folder: "/tmp", machine: "box" },
  { id: "sp-home", name: "home", folder: "", machine: null },
];

test("lastDays: n local dates ending today", () => {
  expect(lastDays(3, NOW)).toEqual([dayKey(new Date(2026, 11, 8)), dayKey(new Date(2026, 11, 9)), D0]);
});

test("filterPeriod today: days, sessions and skills cut to today and re-summed", () => {
  const l = filterPeriod(LEDGER, "today", NOW);
  expect(Object.keys(l.days)).toEqual([D0]);
  expect(Object.keys(l.sessions).sort()).toEqual(["aaaaaaaa-1111", "cccccccc-3333"]);
  expect(l.sessions["aaaaaaaa-1111"]).toMatchObject({ in: 20, out: 2, cacheRead: 0, cost: 0.5 });
  expect(l.skills["plan-x"]).toMatchObject({ loads: 1, tokensEst: 100, costEst: 0.001 });
  expect(l.skills["review-y"]).toBeUndefined();
});

test("filterPeriod 7d and 30d", () => {
  const w = filterPeriod(LEDGER, "7d", NOW);
  expect(Object.keys(w.days).sort()).toEqual([D3, D0].sort());
  expect(w.skills["review-y"]).toMatchObject({ loads: 1, costEst: null });
  const m = filterPeriod(LEDGER, "30d", NOW);
  expect(Object.keys(m.days).length).toBe(3);
  expect(m.sessions["aaaaaaaa-1111"].in).toBe(120);
});

test("totals: sums, with partial set when a model has no price", () => {
  const s = totals(LEDGER);
  expect(s).toMatchObject({ in: 167, out: 17, cacheRead: 1000, cacheWrite: 50, partial: true });
  expect(s.cost).toBeCloseTo(1.75, 9);
});

test("groupBy model and provider", () => {
  const m = groupBy(LEDGER, "model");
  expect(m.map((r) => r.key)).toEqual(["claude-opus-5-5", "claude-sonnet-5-5", "claude-mystery"]);
  expect(m[0]).toMatchObject({ in: 120, out: 12, cost: 1.5, provider: "claude" });
  expect(m[2].cost).toBe(null);
  const p = groupBy(LEDGER, "provider");
  expect(p).toHaveLength(1);
  expect(p[0]).toMatchObject({ key: "claude", label: "Claude", in: 167 });
});

test("groupBy session: live names first, else folder and short id", () => {
  const rows = groupBy(LEDGER, "session", { names: { "bbbbbbbb-2222": "web agent" } });
  expect(rows.map((r) => r.label)).toEqual(["api · aaaaaaaa", "web agent", "scratch · cccccccc"]);
});

test("groupBy space: longest folder wins, remote spaces skipped, unmatched under Other", () => {
  const rows = groupBy(LEDGER, "space", { spaces: SPACES.slice(0, 3) });
  expect(rows.map((r) => [r.key, r.label, r.in])).toEqual([["sp-api", "demo-api", 120], ["sp-web", "demo-web", 40], ["other", "Other", 7]]);
});

test("groupBy skill: loads, estimated tokens and cost", () => {
  expect(groupBy(LEDGER, "skill")).toEqual([
    { key: "plan-x", label: "plan-x", provider: "claude", loads: 3, tokensEst: 300, cost: 0.003 },
    { key: "review-y", label: "review-y", provider: "claude", loads: 1, tokensEst: 40, cost: null },
  ]);
});

test("filterProvider keeps only that provider's rows", () => {
  expect(filterProvider(LEDGER, "all")).toBe(LEDGER);
  const none = filterProvider(LEDGER, "codex");
  expect(none.days).toEqual({});
  expect(none.sessions).toEqual({});
  expect(none.skills).toEqual({});
  expect(Object.keys(filterProvider(LEDGER, "claude").sessions)).toHaveLength(3);
});

test("an empty or missing ledger gives empty views", () => {
  for (const l of [null, {}, { days: {}, sessions: {}, skills: {} }]) {
    expect(totals(l)).toEqual({ in: 0, out: 0, cacheRead: 0, cacheWrite: 0, cost: null });
    for (const k of ["space", "session", "model", "skill", "provider"]) expect(groupBy(l, k)).toEqual([]);
    expect(dailyBars(l, NOW)).toHaveLength(30);
    expect(naProviders(l)).toEqual([]);
    expect(Object.keys(filterPeriod(l, "7d", NOW).sessions)).toEqual([]);
  }
});

test("dailyBars: 30 days oldest first, tokens without cache reads", () => {
  const bars = dailyBars(LEDGER, NOW);
  expect(bars).toHaveLength(30);
  expect(bars[29]).toEqual({ date: D0, tokens: 30, cost: 0.5, partial: true });
  expect(bars[20]).toEqual({ date: D9, tokens: 160, cost: 1.0 });
  expect(bars[0].cost).toBe(null);
});

test("spaceOfCwd: path boundary, home for an empty folder", () => {
  expect(spaceOfCwd("/home/me/src/api/web/x", SPACES)?.id).toBe("sp-web");
  expect(spaceOfCwd("/home/me/src/apix", SPACES, "/home/me")?.id).toBe("sp-home");
  expect(spaceOfCwd("/home/me/src/apix", SPACES)).toBe(null);
  expect(spaceOfCwd(null, SPACES)).toBe(null);
});

test("naProviders, fmtTokens, fmtCost", () => {
  expect(naProviders(LEDGER)).toEqual([{ provider: "codex", label: "Codex", reason: "no data on this machine" }]);
  expect([950, 12_345, 310_000, 1_234_567, 48e6, 2.5e9].map(fmtTokens)).toEqual(["950", "12.3K", "310K", "1.2M", "48M", "2.5B"]);
  expect([31.4, 0.004, 0, null].map(fmtCost)).toEqual(["~$31.40", "<$0.01", "~$0.00", "n/a"]);
});

test("fmtTokens rounds into the next unit", () => {
  expect(fmtTokens(999999)).toBe("1M");
  expect(fmtTokens(999999999)).toBe("1B");
  expect(fmtTokens(999.6)).toBe("1K");
  expect(fmtTokens(12345)).toBe("12.3K");
});

test("groupBy session keeps the partial marker of a session with unpriced days", () => {
  const v = { sessions: { s1: { provider: "claude", cwd: "/x", byDay: { "2026-12-01": { in: 10, out: 5, cacheRead: 0, cacheWrite: 0, cost: 1.5 }, "2026-12-02": { in: 1000000, out: 0, cacheRead: 0, cacheWrite: 0, cost: null } } } }, days: {}, skills: {} };
  const f = filterPeriod(v, "all", new Date("2026-12-03T12:00:00"));
  const g = groupBy(f, "session");
  expect(g[0].partial ?? g[0].row?.partial).toBe(true);
});

test("dailyBars keeps the partial marker of a day with an unpriced model", () => {
  const v = { days: { "2026-12-01": { a: { in: 1, out: 0, cacheRead: 0, cacheWrite: 0, cost: 1 }, b: { in: 5, out: 0, cacheRead: 0, cacheWrite: 0, cost: null } } } };
  const bar = dailyBars(v, new Date("2026-12-01T12:00:00"), 1)[0];
  expect(bar.partial).toBe(true);
});

test("dailyByProvider: 30 stacked days", () => {
  const l = {
    days: {
      [D0]: { a: { provider: "claude", ...t(10, 5, 0, 1, 2) }, "codex:g": { provider: "codex", model: "g", ...t(3, 1, 0, 0, null) } },
      [D9]: { a: { provider: "claude", ...t(1, 1, 0, 0, 0.5) } },
    },
  };
  const d = dailyByProvider(l, NOW);
  expect(d).toHaveLength(30);
  expect(d[0]).toEqual({ date: lastDays(30, NOW)[0], parts: {}, cost: null, tokens: 0 });
  expect(d[29]).toEqual({ date: D0, parts: { claude: { cost: 2, tokens: 16 }, codex: { cost: null, tokens: 4 } }, cost: 2, tokens: 20 });
  expect(d[20].parts.claude.cost).toBe(0.5);
  expect(dailyByProvider(null, NOW, 3)).toHaveLength(3);
});

test("tokenCount and unpricedModels: tokens for every agent, money only for priced ones", () => {
  expect(tokenCount({ in: 7, out: 1, cacheWrite: 2 })).toBe(10);
  expect(unpricedModels(LEDGER)).toEqual([{ provider: "claude", model: "claude-mystery", tokens: 8 }]);
  const l = { days: { [D0]: { a: { provider: "claude", ...t(10, 5, 0, 1, 2) }, "codex:g": { provider: "codex", model: "g", ...t(3, 1, 0, 0, null) } } } };
  expect(unpricedModels(l)).toEqual([{ provider: "codex", model: "g", tokens: 4 }]);
});

test("shareByProvider: tokens includes unpriced agents, cost keeps only priced ones", () => {
  const l = { days: { [D0]: { a: { provider: "claude", ...t(10, 5, 0, 1, 2) }, "codex:g": { provider: "codex", model: "g", ...t(3, 1, 0, 0, null) } } } };
  const byTokens = shareByProvider(l, "tokens");
  const byCost = shareByProvider(l, "cost");
  expect(byTokens.map((r) => r.provider)).toEqual(["claude", "codex"]);
  expect(byTokens[0].tokens).toBe(16);
  expect(byTokens[1].tokens).toBe(4);
  expect(byTokens[0].share).toBeCloseTo(0.8, 9);
  expect(byTokens[1].share).toBeCloseTo(0.2, 9);
  expect(byCost[0].share).toBeCloseTo(1, 9);
  expect(byCost[1].share).toBe(0);
  // auto keeps the old cost-first behavior
  expect(shareByProvider(l)[1].share).toBe(0);
});

test("totals: reasoning and the providers that report it", () => {
  const l = {
    days: { [D0]: { a: { provider: "claude", reasoning: 4, ...t(10, 5, 0, 0, 1) }, "codex:g": { provider: "codex", model: "g", reasoning: 0, ...t(3, 1, 0, 0, 1) } } },
    providers: { claude: { status: "ok", reports: { reasoning: true } }, codex: { status: "ok", reports: { reasoning: true } }, opencode: { status: "ok", reports: { reasoning: false } } },
  };
  expect(totals(l)).toMatchObject({ in: 13, out: 6, reasoning: 4, reasoningBy: ["Claude", "Codex"] });
  // a row with reasoning tokens counts even when the provider block does not say so
  expect(totals({ days: { [D0]: { a: { provider: "opencode", reasoning: 2, ...t(1, 2, 0, 0, null) } } } }).reasoningBy).toEqual(["OpenCode"]);
  // nobody reports it: the old shape, no reasoning keys
  expect(totals(LEDGER).reasoning).toBeUndefined();
  expect(totals(LEDGER).reasoningBy).toBeUndefined();
  // session rows carry title, model, cache and last; model rows show the plain model name
  const g = groupBy({ sessions: { "codex:abcdef123456": { provider: "codex", cwd: "/x", title: "Fix tests", model: "gpt-5.3-codex", last: "2026-12-10T10:00:00", ...t(1, 1, 5, 2, null), byDay: {} } } }, "session");
  expect(g[0]).toMatchObject({ label: "Fix tests", model: "gpt-5.3-codex", cache: 7, last: "2026-12-10T10:00:00" });
  const g2 = groupBy({ sessions: { "codex:abcdef123456": { provider: "codex", cwd: "/x", ...t(1, 1, 0, 0, null) } } }, "session");
  expect(g2[0].label).toBe("x · abcdef12");
  expect(groupBy({ days: { [D0]: { "codex:g": { provider: "codex", model: "g", ...t(1, 1, 0, 0, null) } } } }, "model")[0]).toMatchObject({ key: "codex:g", label: "g" });
  const sp = shareByProvider(l);
  expect(sp.map((x) => x.provider)).toEqual(["claude", "codex"]);
  expect(sp[0].share).toBeCloseTo(0.5, 9);
});

test("spaceOfCwd: spaces of the chosen machine only, its home for an empty folder", () => {
  const spaces = [
    { id: "loc", name: "local", folder: "/w/api", machine: null },
    { id: "rem", name: "remote", folder: "/w/api", machine: "pc" },
    { id: "rhome", name: "rhome", folder: "", machine: "pc" },
  ];
  expect(spaceOfCwd("/w/api/x", spaces, "", "")?.id).toBe("loc");
  expect(spaceOfCwd("/w/api/x", spaces, "", "pc")?.id).toBe("rem");
  expect(spaceOfCwd("/w/api/x", [spaces[0]], "", "pc")).toBe(null);
  expect(spaceOfCwd("/w/api/x", [spaces[1]], "", "")).toBe(null);
  expect(spaceOfCwd("/r/home/p", spaces, "/r/home", "pc")?.id).toBe("rhome");
  expect(spaceOfCwd("/r/home/p", spaces, "", "pc")).toBe(null);
});

test("dailyByProvider: provider filter reads only days", () => {
  const l = {
    days: {
      [D0]: { a: { provider: "claude", ...t(10, 5, 0, 1, 2) }, "codex:g": { provider: "codex", model: "g", ...t(3, 1, 0, 0, null) } },
      [D9]: { a: { provider: "claude", ...t(1, 1, 0, 0, 0.5) } },
    },
    get sessions() {
      throw new Error("sessions should not be read");
    },
  };
  const claude = dailyByProvider(l, NOW, 30, "claude");
  expect(claude[29]).toEqual({ date: D0, parts: { claude: { cost: 2, tokens: 16 } }, cost: 2, tokens: 16 });
  expect(claude[20]).toEqual({ date: D9, parts: { claude: { cost: 0.5, tokens: 2 } }, cost: 0.5, tokens: 2 });
  const codex = dailyByProvider(l, NOW, 30, "codex");
  expect(codex[29]).toEqual({ date: D0, parts: { codex: { cost: null, tokens: 4 } }, cost: null, tokens: 4 });
  expect(codex[20]).toEqual({ date: D9, parts: {}, cost: null, tokens: 0 });
  expect(dailyByProvider(l, NOW, 30, "all")[29].tokens).toBe(20);
});

test("spaceOfCwd: unnamed space uses folder basename and prefers named on tie", () => {
  const unnamed = { id: "u", name: "Magalhães & Bastos", named: false, folder: "/home/me/src/herdr-mods", machine: null };
  const named = { id: "n", name: "Custom Name", named: true, folder: "/home/me/src/herdr-mods", machine: null };
  expect(spaceLabel(null)).toBe("Other");
  expect(spaceLabel(unnamed)).toBe("herdr-mods");
  expect(spaceLabel({ id: "uh", name: "Live Title", named: false, folder: "" }, "/home/me")).toBe("me");
  expect(spaceLabel({ id: "ue", name: "Fallback", named: false, folder: "" }, "")).toBe("Fallback");
  expect(spaceLabel({ id: "un", name: "Legacy", folder: "/home/me/src/x" })).toBe("Legacy");

  expect(spaceOfCwd("/home/me/src/herdr-mods/sub", [unnamed])?.name).toBe("herdr-mods");
  // Named space wins tie even when unnamed space appears first
  expect(spaceOfCwd("/home/me/src/herdr-mods/sub", [unnamed, named])?.id).toBe("n");
  expect(spaceOfCwd("/home/me/src/herdr-mods/sub", [unnamed, named])?.name).toBe("Custom Name");
  expect(spaceOfCwd("/home/me/src/herdr-mods/sub", [named, unnamed])?.id).toBe("n");
});

test("groupBy space: multi-provider space reports providers list and null provider", () => {
  const spaces = [
    { id: "sp-mix", name: "Live Title", named: false, folder: "/home/me/src/herdr-mods", machine: null },
    { id: "sp-one", name: "api", named: true, folder: "/home/me/src/api", machine: null },
  ];
  const l = {
    sessions: {
      s1: { provider: "antigravity", cwd: "/home/me/src/herdr-mods", ...t(10, 5, 0, 0, 1.0) },
      s2: { provider: "claude", cwd: "/home/me/src/herdr-mods/sub", ...t(20, 10, 0, 0, 2.0) },
      s3: { provider: "custom", cwd: "/home/me/src/herdr-mods", ...t(1, 1, 0, 0, 0.1) },
      s4: { provider: "codex", cwd: "/home/me/src/api", ...t(5, 5, 0, 0, 0.5) },
    },
  };
  const rows = groupBy(l, "space", { spaces });
  const mix = rows.find((r) => r.key === "sp-mix");
  const one = rows.find((r) => r.key === "sp-one");
  expect(mix.label).toBe("herdr-mods");
  expect(mix.provider).toBe(null);
  expect(mix.providers).toEqual(["claude", "antigravity", "custom"]);
  expect(one.provider).toBe("codex");
  expect(one.providers).toEqual(["codex"]);
});
