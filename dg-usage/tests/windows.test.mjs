import { test, expect } from "bun:test";
import { limitWindows, project, verdict, shares, cumulative, dayCount, areaPoints, burningNow, monthSpend, headline, fmtDuration, pickWindows, agyModels, NOT_LOCAL } from "../mods/dg-usage/windows.js";

const H = 3600000;
const NOW = new Date(2026, 11, 10, 15, 0, 0).getTime();
const iso = (t) => new Date(t).toISOString();
const hk = (t) => {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}`;
};
const SPACES = [
  { id: "a", name: "api", folder: "/w/api", machine: null },
  { id: "b", name: "web", folder: "/w/web", machine: null },
  { id: "c", name: "tiny", folder: "/w/tiny", machine: null },
];
const ctx = { spaces: SPACES, home: "/home/me" };
const bucket = (cost, tok = 100) => ({ in: tok, out: 0, reasoning: 0, cacheRead: 0, cacheWrite: 0, cost });
const sess = (provider, cwd, model, hours) => ({ provider, cwd, model, byHour: Object.fromEntries(hours) });

test("projection: linear to the reset, runs-dry time, too early guard", () => {
  const start = NOW - 24 * H;
  const end = start + 168 * H;
  const p = project(10, start, end, NOW); // 10 % in 1 of 7 days -> 70 %
  expect(p.projected).toBeCloseTo(70, 9);
  expect(p.runsOutAt).toBe(null);
  expect(p.perDay).toBeCloseTo(10, 9);
  expect(p.budgetPerDay).toBeCloseTo(90 / 6, 9);
  expect(p.tooEarly).toBe(false);
  const dry = project(30, start, end, NOW); // 210 %
  expect(dry.projected).toBeCloseTo(210, 9);
  expect(dry.runsOutAt).toBeCloseTo(start + (24 * H * 100) / 30, 0);
  expect(verdict(dry)).toBe("dry");
  expect(verdict(project(13, start, end, NOW))).toBe("tight"); // 91 %
  expect(verdict(p)).toBe("ok");
  expect(verdict(project(13, start, end, NOW), 95)).toBe("ok");
  // too early: 10 minutes into a weekly window, and zero percent
  const early = project(5, NOW - 10 * 60000, NOW + 168 * H, NOW);
  expect(early).toMatchObject({ projected: null, runsOutAt: null, tooEarly: true });
  expect(verdict(early)).toBe("unknown");
  expect(project(0, start, end, NOW).tooEarly).toBe(true);
  // reset passed: stale, no projection
  const stale = project(50, NOW - 10 * H, NOW - H, NOW);
  expect(stale).toEqual({ stale: true });
  expect(verdict(stale)).toBe("stale");
  // under a day: per hour figures
  const five = project(20, NOW - 2 * H, NOW + 3 * H, NOW);
  expect(five.perHour).toBeCloseTo(10, 9);
  expect(five.budgetPerHour).toBeCloseTo(80 / 3, 9);
});

test("shares: limit split by space by cost, tokens when unpriced, small spaces as other, no local weight as one band", () => {
  const h = (i) => hk(NOW - i * H);
  const ledger = {
    sessions: {
      s1: sess("claude", "/w/api/x", "m", [[h(1), bucket(8)], [h(2), bucket(1)]]),
      s2: sess("claude", "/w/web", "m", [[h(1), bucket(1)]]),
      s3: sess("claude", "/w/tiny", "m", [[h(3), bucket(0.1)]]),
      s4: sess("claude", "/elsewhere", "m", [[h(3), bucket(0.1)]]),
      old: sess("claude", "/w/web", "m", [[hk(NOW - 30 * H), bucket(500)]]),
      other: sess("codex", "/w/web", "m", [[h(1), bucket(500)]]),
    },
  };
  const q = { provider: "claude", from: NOW - 6 * H, to: NOW };
  const r = shares(ledger, q, ctx);
  expect(r.map((x) => x.space)).toEqual(["api", "web", "Other"]); // tiny (0.9 %) and the unmatched cwd merge
  expect(r[0].weight).toBeCloseTo(9, 9);
  expect(r[2].weight).toBeCloseTo(0.2, 9);
  expect(r.reduce((a, x) => a + x.share, 0)).toBeCloseTo(1, 9);
  // tokens when nothing has a cost
  const tok = { sessions: { s1: sess("claude", "/w/api", "m", [[h(1), bucket(null, 300)]]), s2: sess("claude", "/w/web", "m", [[h(1), bucket(null, 100)]]) } };
  const t = shares(tok, q, ctx);
  expect(t.map((x) => [x.space, x.weight])).toEqual([["api", 300], ["web", 100]]);
  // no local weight: one band, never empty
  expect(shares(ledger, { provider: "opencode", from: NOW - H, to: NOW }, ctx)).toEqual([{ space: NOT_LOCAL, weight: 0, share: 1 }]);
  expect(shares({}, q, ctx)).toEqual([{ space: NOT_LOCAL, weight: 0, share: 1 }]);
  // antigravity model groups
  const agy = { sessions: { g: sess("antigravity", "/w/api", "gemini-4-hydrogen", [[h(1), bucket(2)]]), c: sess("antigravity", "/w/web", "claude-opus-5-5", [[h(1), bucket(3)]]) } };
  expect(shares(agy, { provider: "antigravity", from: NOW - 3 * H, to: NOW, models: agyModels("Gemini Models") }, ctx).map((x) => x.space)).toEqual(["api"]);
  expect(shares(agy, { provider: "antigravity", from: NOW - 3 * H, to: NOW, models: agyModels("Claude and GPT models") }, ctx).map((x) => x.space)).toEqual(["web"]);
});

test("cumulative: columns end at the used percent and project after now, one band without local weight", () => {
  const start = NOW - 24 * H;
  const w = { agent: "claude", key: "claude:weekly", window: "weekly", pct: 30, start, end: start + 168 * H, group: null };
  const hours = [];
  for (let i = 0; i < 24; i++) hours.push([hk(start + i * H), bucket(1)]);
  const ledger = { sessions: { s1: sess("claude", "/w/api", "m", hours.slice(0, 12)), s2: sess("claude", "/w/web", "m", hours.slice(12)) } };
  const cols = cumulative(ledger, w, ctx, NOW, dayCount(w)); // one column per day
  expect(cols).toHaveLength(7);
  const past = cols.filter((c) => !c.future);
  expect(past[past.length - 1].total).toBeCloseTo(30, 6); // the column at now equals pct
  expect(past[past.length - 1].parts.api).toBeCloseTo(15, 6);
  for (let i = 1; i < past.length; i++) expect(past[i].total).toBeGreaterThanOrEqual(past[i - 1].total);
  const future = cols.filter((c) => c.future);
  expect(future[future.length - 1].total).toBeCloseTo(Math.min(30 * 7, 100), 6); // capped at 100
  expect(future[0].total).toBeGreaterThan(30);
  expect(cols[0].even).toBeCloseTo(100 / 7, 6);
  expect(cols[6].even).toBe(100);
  expect(past).toHaveLength(1); // day 1 ends at now
  expect(past[0].at).toBe(NOW);
  expect(dayCount(w)).toBe(7);
  expect(dayCount({ start: 0, end: 5 * H })).toBe(5);
  expect(dayCount({ start: 0, end: 30 * 24 * H })).toBe(4);
  // no local weight: one band rising to pct at now
  const none = cumulative({ sessions: {} }, w, ctx, NOW, dayCount(w));
  const np = none.filter((c) => !c.future);
  expect(Object.keys(np[0].parts)).toEqual([NOT_LOCAL]);
  expect(np[np.length - 1].total).toBeCloseTo(30, 6);
  expect(np[0].total).toBeCloseTo(30, 6); // the first day ends at now
  // too early: nothing projected, columns after now stay at pct
  const e = { ...w, start: NOW - 10 * 60000, end: NOW - 10 * 60000 + 168 * H, pct: 4 };
  const early = cumulative({ sessions: {} }, e, ctx, NOW, 40);
  expect(early.filter((c) => c.future).every((c) => c.total === 4)).toBe(true);
});

test("limitWindows: claude, codex, opencode and agy groups; agy sessions split by model group", () => {
  const reset = (hours) => iso(NOW + hours * H);
  const wins = limitWindows(
    {
      claude: { fiveHour: { utilization: 20, resets_at: reset(3) }, sevenDay: { utilization: 40, resets_at: reset(100) } },
      codex: { at: iso(NOW), plan: "pro", windows: [{ window: "5h", minutes: 300, pct: 10, resetsAt: reset(2) }, { window: "weekly", minutes: 10080, pct: 5, resetsAt: reset(90) }, { window: "45m", minutes: 45, pct: 1, resetsAt: reset(1) }] },
      opencode: {
        go: { rolling: { percent: 12, limited: false, resetsAt: reset(2) }, weekly: { percent: 30, limited: false, resetsAt: null }, monthly: { percent: 50, limited: false, resetsAt: reset(300) } },
        budgets: [{ id: "b1", label: "Team budget", spent: 5, limit: 10, percent: 50, resetsAt: reset(300) }],
      },
      agyRows: [
        { group: "Gemini Models", window: "weekly", pctUsed: 25, resetsAt: reset(50), disabled: false },
        { group: "Gemini Models", window: "5h", pctUsed: 5, resetsAt: reset(1), disabled: true },
        { group: "Claude and GPT models", window: "weekly", pctUsed: 80, resetsAt: reset(50), disabled: false },
      ],
    },
    NOW,
  );
  expect(wins.map((w) => w.key)).toEqual([
    "claude:5h", "claude:weekly", "codex:5h", "codex:weekly", "codex:45m",
    "antigravity:Gemini Models:weekly", "antigravity:Claude and GPT models:weekly",
    "opencode:rolling", "opencode:monthly", "opencode:budget:b1",
  ]);
  const c5 = wins[0];
  expect(c5).toMatchObject({ agent: "claude", label: "5h", pct: 20 });
  expect(c5.end - c5.start).toBe(5 * H);
  expect(wins[4].end - wins[4].start).toBe(45 * 60000);
  expect(wins.find((w) => w.key === "opencode:rolling").label).toBe("5h rolling");
  expect(wins.find((w) => w.key === "opencode:budget:b1")).toMatchObject({ label: "Team budget", window: "monthly" });
  expect(wins.find((w) => w.key === "opencode:weekly")).toBeUndefined(); // no reset
  expect(wins.find((w) => w.window === "5h" && w.agent === "antigravity")).toBeUndefined(); // disabled
  // one window per agent: weekly first; opencode the highest projection; agy the group with the highest projection
  const pick = pickWindows(wins, NOW);
  expect(pick.map((x) => x.w.key)).toEqual(["claude:weekly", "codex:weekly", "antigravity:Claude and GPT models:weekly", "opencode:monthly"]); // opencode: tie at 50 % keeps the first
  // an agent without limits gives no window
  expect(limitWindows({ opencode: null, agyRows: null }, NOW)).toEqual([]);
  // agy sessions split by model group through cumulative
  const h = hk(NOW - H);
  const ledger = { sessions: { g: sess("antigravity", "/w/api", "gemini-4-hydrogen", [[h, bucket(2)]]), c: sess("antigravity", "/w/web", "claude-opus-5-5", [[h, bucket(3)]]) } };
  const gem = cumulative(ledger, wins.find((w) => w.key === "antigravity:Gemini Models:weekly"), ctx, NOW);
  const non = cumulative(ledger, wins.find((w) => w.key === "antigravity:Claude and GPT models:weekly"), ctx, NOW);
  expect(Object.keys(gem.find((c) => !c.future).parts)).toEqual(["api"]);
  expect(Object.keys(non.find((c) => !c.future).parts)).toEqual(["web"]);
});

test("burningNow and monthSpend", () => {
  const h = (i) => hk(NOW - i * H);
  const ledger = { sessions: { s1: sess("claude", "/w/api", "m", [[h(0), bucket(4)], [h(1), bucket(2)], [h(5), bucket(100)]]), s2: sess("claude", "/w/web", "m", [[h(0), bucket(1)]]) } };
  expect(burningNow(ledger, "claude", NOW + 30 * 60000, ctx).map((x) => x.space)).toEqual(["api", "web"]);
  expect(burningNow(ledger, "codex", NOW + 30 * 60000, ctx)).toEqual([]);
  const l = {
    days: { "2026-12-01": { a: { provider: "opencode", model: "a", in: 1, out: 1, cost: 4 } }, "2026-12-09": { a: { provider: "opencode", model: "a", in: 1, out: 1, cost: 6 } }, "2026-11-30": { a: { provider: "opencode", model: "a", in: 1, out: 1, cost: 99 } } },
    sessions: { o: { provider: "opencode", cwd: "/w/api", byDay: { "2026-12-01": { cost: 4 }, "2026-12-09": { cost: 6 }, "2026-11-30": { cost: 99 } } } },
  };
  const m = monthSpend(l, "opencode", NOW, ctx);
  expect(m).toMatchObject({ spent: 10, unit: "cost", fromDay: null });
  expect(m.projected).toBeCloseTo((10 * 31 * 24) / (9 * 24 + 15), 6);
  expect(m.shares[0]).toMatchObject({ space: "api", share: 1 });
  // the 31st: the 1st fell out of the 30 kept days
  const late = monthSpend(l, "opencode", new Date(2026, 11, 31, 12).getTime(), ctx);
  expect(late.fromDay).toBe(2);
  expect(monthSpend({}, "opencode", NOW, ctx)).toMatchObject({ spent: 0, unit: "tokens" });
});

test("headline: dry, tight, ok, too early, stale and month spend texts", () => {
  const start = NOW - 24 * H;
  const w = { agent: "claude", pct: 30, start, end: start + 168 * H };
  const o = { now: NOW };
  const dry = headline("claude", w, project(30, w.start, w.end, NOW), o);
  expect(dry.text).toMatch(/^Claude runs dry in \d+d \d+h\.$/);
  expect(dry.sub).toBe("Using 30% a day. 12% would last.");
  const tight = headline("claude", { ...w, pct: 13 }, project(13, w.start, w.end, NOW), o);
  expect(tight.text).toBe("Claude is heading for 91%.");
  const ok = headline("codex", { ...w, agent: "codex", pct: 10 }, project(10, w.start, w.end, NOW), o);
  expect(ok.text).toBe("Codex is heading for 70%.");
  expect(ok.sub).toBe("Using 10% a day. 15% would last.");
  const early = headline("claude", { ...w, start: NOW - 600000, end: NOW + 168 * H, pct: 3 }, project(3, NOW - 600000, NOW + 168 * H, NOW), o);
  expect(early).toEqual({ text: "Claude is at 3%.", sub: "Too early in the window to project." });
  const stale = headline("claude", w, project(50, NOW - 10 * H, NOW - H, NOW), o);
  expect(stale.text).toBe("Claude limits are from before the last reset.");
  // under a day: hourly rate
  const five = { agent: "claude", pct: 20, start: NOW - 2 * H, end: NOW + 3 * H };
  expect(headline("claude", five, project(20, five.start, five.end, NOW), o).sub).toBe("Using 10% an hour. 27% would last.");
  // antigravity lists both groups
  const g = headline("antigravity", w, project(10, w.start, w.end, NOW), { ...o, groups: [{ group: "Gemini Models", pct: 10 }, { group: "Claude and GPT models", pct: 80 }] });
  expect(g.sub).toBe("Gemini Models at 10%, Claude and GPT models at 80%.");
  // no limits
  expect(headline("codex", null, null, { reason: "no rate_limits in the Codex logs" })).toEqual({ text: "Codex: limits n/a.", sub: "no rate_limits in the Codex logs" });
  // month spend
  const month = { start: new Date(2026, 11, 1).getTime(), end: new Date(2027, 0, 1).getTime(), spent: 12.5, unit: "cost", projected: 40, fromDay: 2 };
  const mh = headline("opencode", null, null, { ...o, month });
  expect(mh.text).toBe("OpenCode is on $12.50 this month.");
  expect(mh.sub).toMatch(/^Using \$\d+\.\d\d a day\. Up to \$40\.00 by the 31st\. \(from the 2nd\)$/);
  expect([fmtDuration(30 * 3600000 + 60000 * 5), fmtDuration(3 * H + 5 * 60000), fmtDuration(40 * 60000)]).toEqual(["1d 6h", "3h 05m", "40m"]);
});

test("shares: a remote session lands in its remote space", () => {
  const h = hk(NOW - H);
  const ledger = { sessions: { r1: sess("claude", "/r/proj/x", "m", [[h, bucket(5)]]) } };
  const q = { provider: "claude", from: NOW - 6 * H, to: NOW };
  const spaces = [{ id: "r", name: "rproj", folder: "/r/proj", machine: "pc" }];
  expect(shares(ledger, q, { spaces, home: "/r/home", machine: "pc" }).map((x) => x.space)).toEqual(["rproj"]);
  expect(shares(ledger, q, { spaces, home: "/home/me", machine: "" }).map((x) => x.space)).toEqual(["Other"]);
});

const hourlyFixture = () => {
  const start = NOW - 24 * H;
  const w = { agent: "claude", key: "claude:weekly", window: "weekly", pct: 30, start, end: start + 168 * H, group: null };
  const hours = [];
  for (let i = 0; i < 24; i++) hours.push([hk(start + i * H), bucket(1)]);
  const ledger = { sessions: { s1: sess("claude", "/w/api", "m", hours.slice(0, 12)), s2: sess("claude", "/w/web", "m", hours.slice(12)) } };
  return { w, ledger, start };
};

test("cumulative: hourly samples by default, each past column taken at min(slot end, now)", () => {
  const { w, ledger, start } = hourlyFixture();
  const cols = cumulative(ledger, w, ctx, NOW);
  expect(cols).toHaveLength(168);
  const past = cols.filter((c) => !c.future);
  expect(past).toHaveLength(24);
  expect(past[11].parts.api).toBeCloseTo(15, 6);
  expect(past[11].parts.web).toBeCloseTo(0, 6);
  expect(past[23].total).toBeCloseTo(30, 6);
  expect(past[23].at).toBe(NOW);
  expect(past[0].at).toBe(start + H);
  expect(cols[24].at).toBe(cols[24].t);
  expect(cumulative(ledger, { ...w, end: w.start + 5 * H }, ctx, NOW)).toHaveLength(12);
  expect(cumulative(ledger, { ...w, end: w.start + 30 * 24 * H }, ctx, NOW)).toHaveLength(180);
});

test("areaPoints: stacked bands from the window start, projection from now to the reset, even pace corner to corner", () => {
  const { w, ledger } = hourlyFixture();
  const cols = cumulative(ledger, w, ctx, NOW);
  const r = areaPoints(cols, w, NOW);
  const xn = Math.round((24 / 168) * 100 * 1000) / 1000;
  expect(r.bands.map((b) => b.name)).toEqual(["api", "web"]);
  for (const b of r.bands) {
    expect(b.pts[0]).toEqual([0, 100]);
    expect(b.pts[b.pts.length - 1]).toEqual([0, 100]);
  }
  expect(r.bands[0].pts[24]).toEqual([xn, 85]);
  expect(r.bands[1].pts[24]).toEqual([xn, 70]);
  expect(r.projection).toEqual([[xn, 70], [100, 0]]);
  expect(r.even).toEqual([[0, 100], [100, 0]]);
  const empty = areaPoints(cumulative({ sessions: {} }, w, ctx, NOW), w, NOW);
  expect(empty.bands.map((b) => b.name)).toEqual([NOT_LOCAL]);
  expect(areaPoints([{ t: 1, at: 1, parts: null, total: 5, future: true, even: 100 }], w, NOW).bands).toEqual([]);
});

test("burningNow: models filter", () => {
  const h = (i) => hk(NOW - i * H);
  const ledger = {
    sessions: {
      g: sess("antigravity", "/w/api", "gemini-4-hydrogen", [[h(0), bucket(4)]]),
      c: sess("antigravity", "/w/web", "claude-opus-5-5", [[h(0), bucket(3)]]),
    },
  };
  expect(burningNow(ledger, "antigravity", NOW + 30 * 60000, ctx, 1, agyModels("Gemini Models")).map((x) => x.space)).toEqual(["api"]);
  expect(burningNow(ledger, "antigravity", NOW + 30 * 60000, ctx, 1, agyModels("Claude and GPT models")).map((x) => x.space)).toEqual(["web"]);
  expect(burningNow(ledger, "antigravity", NOW + 30 * 60000, ctx, 1).map((x) => x.space)).toEqual(["api", "web"]);
});

test("shares: unnamed space attributes to folder basename", () => {
  const h = (i) => hk(NOW - i * H);
  const spaces = [{ id: "u", name: "Magalhães & Bastos", named: false, folder: "/w/herdr-mods", machine: null }];
  const ledger = {
    sessions: {
      s1: sess("claude", "/w/herdr-mods/sub", "m", [[h(1), bucket(5)]]),
    },
  };
  const res = shares(ledger, { provider: "claude", from: NOW - 6 * H, to: NOW }, { spaces, home: "/home/me", machine: "" });
  expect(res.map((x) => x.space)).toEqual(["herdr-mods"]);
});
