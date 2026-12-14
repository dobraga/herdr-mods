// Runs `python3 -I usage-scan.py` on the synthetic fixtures, copied into a temporary folder (never the real logs).
import { test, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, cpSync, copyFileSync, readdirSync, realpathSync, rmSync, appendFileSync, mkdirSync, readFileSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const HERE = import.meta.dir;
const SCRIPT = join(HERE, "../mods/dg-usage/usage-scan.py");
const NOW = "2026-12-03T12:00:00Z";
let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "dg-usage-scan-"));
  cpSync(join(HERE, "fixtures/projects"), join(dir, "projects"), { recursive: true });
  cpSync(join(HERE, "fixtures/home"), join(dir, "home"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function scan(extra = [], { maxAge = "0", now = NOW } = {}) {
  const args = ["-I", SCRIPT, "--projects", join(dir, "projects"), "--home", join(dir, "home"), "--cache", join(dir, "cache/ledger.json"), "--max-age", maxAge, "--now", now, ...extra];
  const r = Bun.spawnSync(["python3", ...args], { env: { ...process.env, TZ: "UTC" } });
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  return JSON.parse(r.stdout.toString());
}

const S1 = () => join(dir, "projects/-tmp-demo/s1.jsonl");
const assistant = (id, ts, usage, model = "claude-opus-5-5") =>
  JSON.stringify({ type: "assistant", sessionId: "s1", timestamp: ts, cwd: "/tmp/demo", message: { id, model, role: "assistant", content: [], usage } });

test("happy: totals per day and model, with costs from the price table", () => {
  const l = scan();
  expect(Object.keys(l.days)).toEqual(["2026-12-01", "2026-12-02"]);
  expect(l.days["2026-12-01"]["claude-opus-5-5"]).toEqual({ provider: "claude", model: "claude-opus-5-5", in: 100, out: 50, reasoning: 0, cacheRead: 1000, cacheWrite: 200, cost: 0.0026 });
  // 400 cache-write tokens written for 1 h: priced at 2x input.
  expect(l.days["2026-12-02"]["claude-sonnet-5-5"]).toEqual({ provider: "claude", model: "claude-sonnet-5-5", in: 10, out: 20, reasoning: 0, cacheRead: 0, cacheWrite: 400, cost: 0.00182 });
  // A model missing from the table: tokens only, null cost. <synthetic> lines add nothing.
  expect(l.days["2026-12-02"]["claude-unknown-9"]).toEqual({ provider: "claude", model: "claude-unknown-9", in: 5, out: 5, reasoning: 0, cacheRead: 0, cacheWrite: 0, cost: null });
  expect(Object.keys(l.days["2026-12-02"]).filter((k) => !k.includes(":")).sort()).toEqual(["claude-sonnet-5-5", "claude-unknown-9"]);
});

test("happy: a session row with per-day breakdown, cwd and last model", () => {
  const s = scan().sessions.s1;
  expect(s).toMatchObject({ provider: "claude", cwd: "/tmp/demo", in: 115, out: 75, cacheRead: 1000, cacheWrite: 600, model: "claude-unknown-9", unpriced: true });
  expect(s.cost).toBeCloseTo(0.00442, 9);
  expect(s.first).toBe("2026-12-01T10:00:05Z");
  expect(s.last).toBe("2026-12-02T09:03:00Z");
  expect(Object.keys(s.byDay)).toEqual(["2026-12-01", "2026-12-02"]);
  expect(s.byDay["2026-12-01"]).toEqual({ in: 100, out: 50, reasoning: 0, cacheRead: 1000, cacheWrite: 200, cost: 0.0026 });
  expect(s).toMatchObject({ title: null, costFrom: "estimate", reasoning: 0 });
  expect(Object.keys(s.byHour)).toEqual(["2026-12-01T10", "2026-12-02T09"]);
});

test("skills: size from the isMeta body line, not the tool_result; built-in slash commands are not skills", () => {
  const k = scan().skills;
  expect(Object.keys(k).sort()).toEqual(["demo-cmd", "demo-skill"]);
  // 450 characters of body / 4 = 112 tokens, at the session model's input price (Opus 5.5, $4).
  expect(k["demo-skill"]).toMatchObject({ provider: "claude", loads: 1, tokensEst: 112, costEst: 0.000448, byDay: { "2026-12-01": 1 } });
  // A slash command counts once its body line follows; priced at the model in use then (Sonnet 5.5, $2).
  expect(k["demo-cmd"]).toMatchObject({ loads: 1, tokensEst: 70, costEst: 0.00014, byDay: { "2026-12-02": 1 } });
});

test("edge: a duplicate message.id is counted once, also across files (resumed session copy)", () => {
  const copy = join(dir, "projects/-tmp-demo/s1/subagents");
  mkdirSync(copy, { recursive: true });
  writeFileSync(join(copy, "agent-a.jsonl"), readFileSync(S1(), "utf8"));
  const l = scan();
  expect(l.days["2026-12-01"]["claude-opus-5-5"].in).toBe(100);
  expect(l.skills["demo-skill"].loads).toBe(1);
  expect(l.skills["demo-skill"].tokensEst).toBe(112);
  expect(l.skills["demo-cmd"].loads).toBe(1);
});

test("edge: a bad line is skipped and the rest is read", () => {
  // The fixture holds one broken line between valid ones; both of its neighbours count.
  const l = scan();
  expect(l.days["2026-12-02"]["claude-sonnet-5-5"].out).toBe(20);
});

test("edge: an appended line is counted on the second run only (offset cache); a partial line waits", () => {
  const first = scan();
  expect(first.days["2026-12-03"]).toBeUndefined();
  const line = assistant("msg_new", "2026-12-03T08:00:00Z", { input_tokens: 7, output_tokens: 3, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 });
  appendFileSync(S1(), line.slice(0, 40)); // half written
  expect(scan().days["2026-12-03"]).toBeUndefined();
  appendFileSync(S1(), line.slice(40) + "\n");
  const second = scan();
  expect(second.days["2026-12-03"]["claude-opus-5-5"]).toMatchObject({ in: 7, out: 3 });
  // Earlier days are not counted again.
  expect(second.days["2026-12-01"]["claude-opus-5-5"].in).toBe(100);
});

test("edge: --max-age returns the cached ledger without reading new lines", () => {
  const first = scan();
  appendFileSync(S1(), assistant("msg_late", "2026-12-03T08:00:00Z", { input_tokens: 9, output_tokens: 1 }) + "\n");
  const cached = scan([], { maxAge: "600" });
  expect(cached).toEqual(first);
  expect(scan([], { maxAge: "0" }).days["2026-12-03"]["claude-opus-5-5"].in).toBe(9);
});

test("edge: days older than --days are dropped", () => {
  const l = scan(["--days", "2"]);
  expect(Object.keys(l.days)).toEqual(["2026-12-02"]);
  expect(Object.keys(l.skills)).toEqual(["demo-cmd"]);
});

test("timestamps in Z form land on the local day of the TZ in use", () => {
  const r = Bun.spawnSync(["python3", "-I", SCRIPT, "--projects", join(dir, "projects"), "--home", join(dir, "home"), "--cache", join(dir, "c2.json"), "--max-age", "0", "--now", NOW], { env: { ...process.env, TZ: "Asia/Tokyo" } });
  const l = JSON.parse(r.stdout.toString());
  // 2026-12-02T09:00Z is 18:00 in Tokyo, still the 2nd; 2026-12-01T10:00Z is 19:00 on the 1st.
  expect(Object.keys(l.days)).toEqual(["2026-12-01", "2026-12-02"]);
});

// Providers: every reader reports its own entry. OpenCode's SQLite database is built here (legacy schema, one reply with
// OpenCode's own cost); Antigravity is the fixture folder (a transcript and the IDE conversations folder).
function buildOpencodeDb() {
  const db = join(dir, "home/.local/share/opencode/opencode.db");
  mkdirSync(join(dir, "home/.local/share/opencode"), { recursive: true });
  const py = "import sqlite3,sys,json;c=sqlite3.connect(sys.argv[1]);c.execute('create table session(id text,title text,directory text,parent_id text,time_created int)');c.execute('create table message(id text,session_id text,time_created int,time_updated int,data text)');c.execute('insert into session values (?,?,?,?,?)',('ses1','t','/tmp/oc',None,1796115600000));c.execute('insert into message values (?,?,?,?,?)',('m1','ses1',1796205600000,0,json.dumps({'role':'assistant','modelID':'demo','tokens':{'input':500,'output':50},'cost':0.25})));c.commit()";
  const r = Bun.spawnSync(["python3", "-I", "-c", py, db]);
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
}

test("providers: each reader reports source, files and what its format carries", () => {
  buildOpencodeDb(); // m1: 2026-12-02T10:00Z
  const l = scan();
  expect(l.providers.claude).toMatchObject({ status: "ok", files: 1, reports: { reasoning: false, cacheWrite: true }, cost: "estimate", unpriced: ["claude-unknown-9"], notes: [] });
  expect(l.providers.claude.source).toMatch(/projects$/);
  expect(l.providers.codex).toEqual({ status: "ok", source: "~/.codex/sessions", files: 1, reports: { reasoning: true, cacheWrite: true }, cost: "estimate", unpriced: [], notes: [] });
  expect(l.providers.opencode).toEqual({ status: "ok", source: "~/.local/share/opencode/opencode.db", files: 1, reports: { reasoning: false, cacheWrite: false }, cost: "native", unpriced: [], notes: [] });
  expect(l.providers.antigravity).toEqual({ status: "ok", source: "~/.gemini/antigravity-cli/brain", files: 1, reports: { reasoning: false, cacheWrite: false }, cost: "estimate", unpriced: [], notes: [
    "Antigravity IDE conversations (~/.gemini/antigravity/conversations) are binary with no named token fields; not counted.",
    "gemini-pro-orchestrator-neon priced as gemini-4-neon",
  ] });
  const rows = [...Object.values(l.days).flatMap((d) => Object.values(d)), ...Object.values(l.sessions), ...Object.values(l.skills)];
  expect([...new Set(rows.map((r) => r.provider))].sort()).toEqual(["antigravity", "claude", "codex", "opencode"]);
});

const NA = (source) => ({ status: "n/a", reason: "no data on this machine", source, files: 0, reports: { reasoning: false, cacheWrite: false }, cost: "estimate", unpriced: [], notes: [] });

test("providers: without their data the reason says so; --providers limits the scan", () => {
  rmSync(join(dir, "home"), { recursive: true, force: true });
  const l = scan(["--providers", "codex,opencode,antigravity"]);
  expect(l.providers.codex).toEqual(NA("~/.codex/sessions"));
  expect(l.providers.opencode.reason).toBe("no data on this machine");
  expect(l.providers.antigravity.reason).toBe("no data on this machine");
  expect(l.providers.claude).toBeUndefined();
  expect(l.days).toEqual({});
  expect(l.limits).toEqual({});
  expect(Object.keys(scan(["--providers", "claude"]).providers)).toEqual(["claude"]);
  // A source with nothing modified in the kept days (and no rows kept from an earlier run).
  rmSync(join(dir, "projects/-tmp-demo/s1.jsonl"));
  rmSync(join(dir, "cache"), { recursive: true, force: true });
  expect(scan(["--providers", "claude"]).providers.claude).toMatchObject({ status: "n/a", reason: "no activity in the last 30 days", files: 0 });
});

test("claude: thinking tokens land in reasoning and byHour", () => {
  // Only this test's copy of the fixture gets the field: msg_2 (Sonnet 5.5, 2026-12-02 09:00Z) thought 8 tokens.
  const lines = readFileSync(S1(), "utf8").split("\n").map((line) => {
    if (!line.includes('"id":"msg_2"')) return line;
    const o = JSON.parse(line);
    o.message.usage.output_tokens_details = { thinking_tokens: 8 };
    return JSON.stringify(o);
  });
  writeFileSync(S1(), lines.join("\n"));
  const l = scan(["--providers", "claude"]);
  // out is billed output and already holds the thinking: unchanged, and so is the cost.
  expect(l.days["2026-12-02"]["claude-sonnet-5-5"]).toEqual({ provider: "claude", model: "claude-sonnet-5-5", in: 10, out: 20, reasoning: 8, cacheRead: 0, cacheWrite: 400, cost: 0.00182 });
  const s = l.sessions.s1;
  expect([s.out, s.reasoning]).toEqual([75, 8]);
  expect(s.byHour["2026-12-02T09"]).toMatchObject({ in: 15, out: 25, reasoning: 8 });
  expect(s.byHour["2026-12-01T10"].reasoning).toBe(0);
  expect(l.providers.claude.reports.reasoning).toBe(true);
  // Sticky: a later run that reads no new line still reports it.
  expect(scan(["--providers", "claude"], { now: "2026-12-03T12:05:00Z" }).providers.claude.reports.reasoning).toBe(true);
});

test("byHour keeps 8 days while byDay keeps --days", () => {
  const l = scan(["--providers", "claude"], { now: "2026-12-09T12:00:00Z" });
  // 2026-12-01 is 9 days back (today included): its hours are gone, its day stays.
  expect(Object.keys(l.sessions.s1.byDay)).toEqual(["2026-12-01", "2026-12-02"]);
  expect(Object.keys(l.sessions.s1.byHour)).toEqual(["2026-12-02T09"]);
});

test("NaN / Infinity token counts in a log line do not make the ledger invalid JSON", () => {
  appendFileSync(S1(), "\n" + assistant("m-nan", "2026-12-02T10:00:00Z", { input_tokens: "NaN", output_tokens: 5 }).replace('"NaN"', "NaN") + "\n");
  const l = scan(); // scan() JSON.parses stdout: a bare NaN would throw
  expect(JSON.stringify(l)).not.toContain("NaN");
});

test("a skill's cost is priced when its slash command opens the session", () => {
  const f = join(dir, "projects/-tmp-demo/s9.jsonl");
  const lines = [
    { type: "user", uuid: "c1", sessionId: "s9", timestamp: "2026-12-02T09:00:00Z", message: { role: "user", content: "<command-name>/foo</command-name>" } },
    { type: "user", uuid: "b1", parentUuid: "c1", isMeta: true, sessionId: "s9", timestamp: "2026-12-02T09:00:01Z", message: { role: "user", content: "x".repeat(4000) } },
    { type: "assistant", sessionId: "s9", timestamp: "2026-12-02T09:00:02Z", cwd: "/tmp/demo", message: { id: "m9", model: "claude-opus-5-5", role: "assistant", content: [], usage: { input_tokens: 10, output_tokens: 5 } } },
  ];
  writeFileSync(f, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  const sk = scan().skills.foo;
  expect(sk.tokensEst).toBe(1000); // 4000 chars ~ 1000 tokens
  expect(sk.costEst).toBeGreaterThan(0);
});

test("cache: a changed scanner rereads the logs from the start", () => {
  const a = join(dir, "scanA.py"), b = join(dir, "scanB.py");
  copyFileSync(SCRIPT, a);
  writeFileSync(b, readFileSync(SCRIPT, "utf8") + "\n# changed\n");
  const cache = join(dir, "cache/ledger.json");
  const run = (script, now, maxAge) => {
    const r = Bun.spawnSync(["python3", "-I", script, "--projects", join(dir, "projects"), "--home", join(dir, "home"), "--cache", cache, "--max-age", maxAge, "--now", now], { env: { ...process.env, TZ: "UTC" } });
    if (r.exitCode !== 0) throw new Error(r.stderr.toString());
    return JSON.parse(r.stdout.toString());
  };
  const la = run(a, "2026-12-03T12:00:00Z", "0");
  const keyA = JSON.parse(readFileSync(cache, "utf8")).key.scanner;
  const lb = run(b, "2026-12-03T12:01:00Z", "600");
  expect(lb.generatedAt).toBe("2026-12-03T12:01:00+00:00");
  expect(lb.generatedAt).not.toBe(la.generatedAt);
  expect(lb.days).toEqual(la.days);
  expect(JSON.parse(readFileSync(cache, "utf8")).key.scanner).not.toBe(keyA);
  const lc = run(b, "2026-12-03T12:02:00Z", "600");
  expect(lc.generatedAt).toBe(lb.generatedAt);
});

test("source: the ledger names the logs folder, the file count and the scanner", () => {
  const l = scan();
  expect(l.source.projects).toBe(realpathSync(join(dir, "projects")));
  const count = (d) => readdirSync(d, { withFileTypes: true }).reduce((n, e) => n + (e.isDirectory() ? count(join(d, e.name)) : e.name.endsWith(".jsonl") ? 1 : 0), 0);
  expect(l.source.files).toBe(count(join(dir, "projects")));
  expect(l.source.scanner).toMatch(/^[0-9a-f]{12}$/);
  expect(scan([], { maxAge: "600" }).source).toEqual(l.source);
});
