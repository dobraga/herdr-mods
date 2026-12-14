// Codex reader and price tables of usage-scan.py, on the synthetic fixtures copied into a temporary folder.
// Cases follow herdr-powertools agent-usage collect.test.mjs (Codex: repeats, forked copies, cached input split,
// limits) where they apply to this scanner.
import { test, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, cpSync, rmSync, appendFileSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const HERE = import.meta.dir;
const SCRIPT = join(HERE, "../mods/dg-usage/usage-scan.py");
const NOW = "2026-12-03T12:00:00Z";
const ROLLOUT = "home/.codex/sessions/2026/12/01/rollout-demo.jsonl";
let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "dg-usage-codex-"));
  cpSync(join(HERE, "fixtures/projects"), join(dir, "projects"), { recursive: true });
  cpSync(join(HERE, "fixtures/home"), join(dir, "home"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function scan(extra = [], { now = NOW } = {}) {
  const args = ["-I", SCRIPT, "--projects", join(dir, "projects"), "--home", join(dir, "home"), "--cache", join(dir, "cache/ledger.json"), "--max-age", "0", "--now", now, "--providers", "codex", ...extra];
  const r = Bun.spawnSync(["python3", ...args], { env: { ...process.env, TZ: "UTC" } });
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  return JSON.parse(r.stdout.toString());
}

const line = (o) => JSON.stringify(o) + "\n";
const limitsOnly = (ts, rl) => line({ timestamp: ts, type: "event_msg", payload: { type: "token_count", info: null, rate_limits: rl } });

// The fixture: two token_count events and a repeat of the second (same total), gpt-5.3-codex.
// e1: 1000 input (400 cached), 200 output (50 reasoning); e2: 2000 input (1500 cached), 20 cache write, 300 output
// (100 reasoning). Priced at (1.75 input, 14 output, 0.175 cached, 1.75 write):
// 1100 * 1.75 + 500 * 14 + 1900 * 0.175 + 20 * 1.75 = 9292.5 per million.
const TOTALS = { in: 1100, out: 500, reasoning: 150, cacheRead: 1900, cacheWrite: 20 };

test("codex: tokens, reasoning and cached input per session, repeated events counted once", () => {
  const l = scan();
  const s = l.sessions["codex:codex-demo"];
  expect(s).toMatchObject({ provider: "codex", cwd: "/tmp/demo", title: null, model: "gpt-5.3-codex", costFrom: "estimate", ...TOTALS });
  expect(s.cost).toBe(0.009292); // 0.0092925 rounded to 6 places
  expect([s.first, s.last]).toEqual(["2026-12-01T10:01:00Z", "2026-12-01T10:02:00Z"]);
  expect(Object.keys(s.byHour)).toEqual(["2026-12-01T10"]);
  expect(s.byHour["2026-12-01T10"]).toMatchObject(TOTALS);
  expect(l.days["2026-12-01"]["codex:gpt-5.3-codex"]).toMatchObject({ provider: "codex", model: "gpt-5.3-codex", ...TOTALS });
  expect(l.providers.codex).toMatchObject({ status: "ok", files: 1, reports: { reasoning: true, cacheWrite: true }, unpriced: [] });
  // A later run reads no new line: same rows, same entry, same limits (all kept in the scan state).
  const again = scan([], { now: "2026-12-03T12:05:00Z" });
  expect([again.sessions, again.days, again.providers, again.limits]).toEqual([l.sessions, l.days, l.providers, l.limits]);
  // An appended event counts on the next run only; a model not in the table has tokens and no cost.
  appendFileSync(join(dir, ROLLOUT),
    line({ timestamp: "2026-12-02T08:00:00Z", type: "turn_context", payload: { model: "gpt-unknown-1" } }) +
    line({ timestamp: "2026-12-02T08:00:05Z", type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { total_tokens: 3600 }, last_token_usage: { input_tokens: 90, output_tokens: 10, total_tokens: 100 } } } }));
  const third = scan([], { now: "2026-12-03T12:10:00Z" });
  expect(third.days["2026-12-02"]["codex:gpt-unknown-1"]).toMatchObject({ in: 90, out: 10, reasoning: 0, cost: null });
  expect(third.sessions["codex:codex-demo"]).toMatchObject({ model: "gpt-unknown-1", in: 1190, unpriced: true });
  expect(third.providers.codex.unpriced).toEqual(["gpt-unknown-1"]);
});

test("codex: a forked copy of the same events is counted once", () => {
  // A forked thread's file (as upstream's fixture B): it replays the parent's events stamped at its own start
  // (2026-12-02 10:00, one time for all), then adds one event of its own. archived_sessions is read too (a
  // session moved there, not a copy).
  const src = readFileSync(join(dir, ROLLOUT), "utf8")
    .replace('"id":"codex-demo"', '"id":"codex-fork"')
    .replace(/"timestamp":"2026-12-01T10:0\d:00Z"/g, '"timestamp":"2026-12-02T10:00:00Z"');
  const own = line({ timestamp: "2026-12-02T11:00:00Z", type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { total_tokens: 4000 }, last_token_usage: { input_tokens: 400, cached_input_tokens: 100, output_tokens: 100, total_tokens: 500 } } } });
  mkdirSync(join(dir, "home/.codex/sessions/2026/12/02"), { recursive: true });
  writeFileSync(join(dir, "home/.codex/sessions/2026/12/02/rollout-fork.jsonl"), src + own);
  mkdirSync(join(dir, "home/.codex/archived_sessions"), { recursive: true });
  writeFileSync(join(dir, "home/.codex/archived_sessions/rollout-old.jsonl"),
    line({ timestamp: "2026-12-01T09:00:00Z", type: "session_meta", payload: { id: "codex-archived", cwd: "/tmp/old" } }) +
    line({ timestamp: "2026-12-01T09:00:05Z", type: "event_msg", payload: { type: "token_count", info: { total_token_usage: { total_tokens: 7 }, last_token_usage: { input_tokens: 5, output_tokens: 2, total_tokens: 7 } } } }));
  const l = scan();
  // The parent keeps exactly its own tokens on its own day; the fork has only its own event.
  expect(l.sessions["codex:codex-demo"]).toMatchObject(TOTALS);
  expect(Object.keys(l.sessions["codex:codex-demo"].byDay)).toEqual(["2026-12-01"]);
  expect(l.sessions["codex:codex-fork"]).toMatchObject({ in: 300, cacheRead: 100, out: 100, reasoning: 0, cacheWrite: 0 });
  expect(l.days["2026-12-01"]["codex:gpt-5.3-codex"]).toMatchObject(TOTALS);
  expect(l.days["2026-12-02"]["codex:gpt-5.3-codex"]).toMatchObject({ in: 300, cacheRead: 100, out: 100 });
  // No turn_context: model unknown.
  expect(l.sessions["codex:codex-archived"]).toMatchObject({ cwd: "/tmp/old", model: "unknown", in: 5, out: 2 });
  expect(l.providers.codex.files).toBe(3);
  // The replayed readings (newer stamps, one burst) are not the newest limits.
  expect(l.limits.codex.at).toBe("2026-12-01T10:03:00Z");
});

test("codex: the newest rate limits become ledger.limits.codex", () => {
  const want = {
    at: "2026-12-01T10:03:00Z",
    plan: "pro",
    windows: [
      // primary: resets_in_seconds (3600) after the event; secondary: resets_at in epoch seconds.
      { window: "5h", minutes: 300, pct: 12, resetsAt: "2026-12-01T11:03:00Z" },
      { window: "weekly", minutes: 10080, pct: 31, resetsAt: "2026-12-05T00:00:00Z" },
    ],
  };
  expect(scan().limits).toEqual({ codex: want });
  // Newer readings that are not the account's are left out: a model's own limit (limit_name), and a burst of
  // readings 20 ms apart (a copy of another thread's history).
  const f = join(dir, "home/.codex/sessions/2026/12/01/rollout-later.jsonl");
  const rl = (pct, extra = {}) => ({ primary: { used_percent: pct, window_minutes: 300, resets_at: 1796180000 }, secondary: { used_percent: pct, window_minutes: 10080, resets_at: 1796428800 }, plan_type: "pro", ...extra });
  writeFileSync(f,
    line({ timestamp: "2026-12-01T11:00:00Z", type: "session_meta", payload: { id: "later", cwd: "/tmp/demo" } }) +
    limitsOnly("2026-12-01T11:00:00Z", rl(99, { limit_name: "GPT-5.3-Codex-Spark", limit_id: "codex_spark" })) +
    limitsOnly("2026-12-01T11:30:00.000Z", rl(70)) +
    limitsOnly("2026-12-01T11:30:00.020Z", rl(71)));
  expect(scan([], { now: "2026-12-03T12:01:00Z" }).limits.codex).toEqual(want);
  // A reading of the account on its own is the newest.
  appendFileSync(f, limitsOnly("2026-12-01T12:00:00Z", rl(40, { primary: { used_percent: 40, window_minutes: 60, resets_at: 1796180000 } })));
  expect(scan([], { now: "2026-12-03T12:02:00Z" }).limits.codex).toEqual({
    at: "2026-12-01T12:00:00Z",
    plan: "pro",
    windows: [
      { window: "60m", minutes: 60, pct: 40, resetsAt: "2026-12-02T02:53:20Z" },
      { window: "weekly", minutes: 10080, pct: 40, resetsAt: "2026-12-05T00:00:00Z" },
    ],
  });
  // Older than the kept days: no limits.
  expect(scan(["--days", "1"]).limits).toEqual({});
});

// price_of through the script's own functions, loaded from its path (the file name has a hyphen).
function prices(calls) {
  const py = [
    "import importlib.util, json, sys",
    "spec = importlib.util.spec_from_file_location('scan', sys.argv[1])",
    "m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)",
    "from datetime import datetime",
    "ts = lambda s: datetime.fromisoformat(s.replace('Z', '+00:00')).timestamp() if s else None",
    "out = [m.price_of(c[0], c[1], c[2], ts(c[3])) for c in json.loads(sys.argv[2])]",
    "print(json.dumps([list(p) if p else None for p in out]))",
  ].join("\n");
  const r = Bun.spawnSync(["python3", "-I", "-c", py, SCRIPT, JSON.stringify(calls)], { env: { ...process.env, TZ: "UTC" } });
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  return JSON.parse(r.stdout.toString());
}

test("prices: gpt, gemini with effort suffix, dated price change and deepseek off-peak", () => {
  const [codex, prefixed, hydrogenHigh, hydrogen, neonAlias, flashAlias, tieredAlias, flashDec, flashJan, dsPeak, dsOff, dsWeekend, proShort, proLong, unknown, opus] = prices([
    ["gpt-5.3-codex", 0, null, null],
    ["openai/gpt-5.3-codex", 0, null, null],
    ["gemini-4-hydrogen-high", 0, null, null],
    ["gemini-4-hydrogen", 0, null, null],
    ["gemini-pro-orchestrator-neon", 0, null, null],
    ["gemini-flash-worker-agy", 0, "2026-12-01", null],
    ["gemini-4-hydrogen-tiered-high", 0, null, null],
    ["gemini-3.8-flash", 0, "2026-12-31", null],
    ["gemini-3.8-flash", 0, "2027-01-01", null],
    ["deepseek-flash", 0, "2026-12-01", "2026-12-01T02:00:00Z"], // Tuesday 02:00 UTC: peak
    ["deepseek-flash", 0, "2026-12-01", "2026-12-01T12:00:00Z"], // Tuesday 12:00 UTC: off-peak, half
    ["deepseek-v4-flash", 0, "2026-12-05", "2026-12-05T02:00:00Z"], // Saturday: off-peak all day
    ["gemini-3.1-pro-preview", 200000, null, null],
    ["gemini-3.1-pro-preview", 200001, null, null],
    ["gemini-2.5-pro", 0, null, null],
    ["claude-opus-5-5", 0, null, null],
  ]);
  expect(codex).toEqual([1.75, 14, 0.175, 1.75, 1.75]);
  expect(prefixed).toEqual(codex);
  expect(hydrogenHigh).toEqual([1.5, 7.5, 0.075, 1.5, 1.5]);
  expect(hydrogenHigh).toEqual(hydrogen);
  expect(neonAlias).toEqual([3, 15, 0.15, 3, 3]); // priced as gemini-4-neon
  expect(flashAlias).toEqual([0.75, 3.75, 0.075, 0.75, 0.75]); // priced as gemini-3.8-flash
  expect(tieredAlias).toEqual(hydrogen); // priced as gemini-4-hydrogen
  expect(flashDec).toEqual([0.75, 3.75, 0.075, 0.75, 0.75]);
  expect(flashJan).toEqual([1.5, 7.5, 0.15, 1.5, 1.5]);
  expect(dsPeak).toEqual([0.3, 1.2, 0.006, 0.3, 0.3]);
  expect(dsOff).toEqual([0.15, 0.6, 0.003, 0.15, 0.15]);
  expect(dsWeekend).toEqual(dsOff);
  expect(proShort).toEqual([2, 12, 0.2, 2, 2]);
  expect(proLong).toEqual([4, 18, 0.4, 4, 4]);
  expect(unknown).toBeNull();
  expect(opus).toEqual([4, 20, 0.2, 5, 8]);
});
