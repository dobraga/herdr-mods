// Antigravity reader of usage-scan.py on the synthetic transcript fixture, copied into a temporary folder.
// Cases follow herdr-powertools agent-usage collect.test.mjs (agy: PLANNER_RESPONSE tokens, thinking added to output,
// missing model, workspace and title from conversation_summaries.db) where they apply to this scanner.
import { test, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, cpSync, rmSync, appendFileSync, mkdirSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const HERE = import.meta.dir;
const SCRIPT = join(HERE, "../mods/dg-usage/usage-scan.py");
const NOW = "2026-12-03T12:00:00Z";
const AGY = "home/.gemini/antigravity-cli";
const TRANSCRIPT = `${AGY}/brain/agy-demo/.system_generated/logs/transcript.jsonl`;
let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "dg-usage-agy-"));
  cpSync(join(HERE, "fixtures/home"), join(dir, "home"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function scan(extra = [], { now = NOW } = {}) {
  const args = ["-I", SCRIPT, "--projects", join(dir, "none"), "--home", join(dir, "home"), "--cache", join(dir, "cache/ledger.json"), "--max-age", "0", "--now", now, "--providers", "antigravity", ...extra];
  const r = Bun.spawnSync(["python3", ...args], { env: { ...process.env, TZ: "UTC" } });
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  return JSON.parse(r.stdout.toString());
}

function summaries(rows) {
  const py = "import sqlite3,sys,json;c=sqlite3.connect(sys.argv[1]);c.execute('create table conversation_summaries(conversation_id text,title text,workspace_uris text)');[c.execute('insert into conversation_summaries values (?,?,?)',r) for r in json.loads(sys.argv[2])];c.commit()";
  const r = Bun.spawnSync(["python3", "-I", "-c", py, join(dir, AGY, "conversation_summaries.db"), JSON.stringify(rows)]);
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
}

const line = (o) => JSON.stringify(o) + "\n";
const reply = (o) => line({ source: "MODEL", type: "PLANNER_RESPONSE", status: "DONE", ...o });

// Fixture: hydrogen-high (1.50 / 7.50 / 0.075 per million): step 1 (1000 in, 100 out, 400 cached) and step 2 (no model,
// 500 / 50 / 200), a repeat of step 2 (7777 tokens, ignored), then the orchestrator model priced as gemini-4-neon
// (3 / 15 / 0.15): 2000 / 200 / 1000. A USER_INPUT line carries nothing.
test("agy: PLANNER_RESPONSE tokens per conversation with workspace and title", () => {
  summaries([["agy-demo", "  Fix the build  ", JSON.stringify(["file:///tmp/agy%20demo"])]]);
  const l = scan();
  const s = l.sessions["antigravity:agy-demo"];
  expect(s).toMatchObject({ provider: "antigravity", cwd: "/tmp/agy demo", title: "Fix the build", model: "gemini-pro-orchestrator-neon", costFrom: "estimate", in: 3500, out: 350, reasoning: 0, cacheRead: 1600, cacheWrite: 0 });
  expect(s.cost).toBe(0.01257);
  expect([s.first, s.last]).toEqual(["2026-12-02T08:00:00Z", "2026-12-02T09:00:00Z"]);
  expect(Object.keys(s.byHour)).toEqual(["2026-12-02T08", "2026-12-02T09"]);
  expect(s.byHour["2026-12-02T08"]).toMatchObject({ in: 1500, out: 150, cacheRead: 600, cost: 0.00342 });
  const day = l.days["2026-12-02"];
  expect(day["antigravity:gemini-4-hydrogen-high"]).toEqual({ provider: "antigravity", model: "gemini-4-hydrogen-high", in: 1500, out: 150, reasoning: 0, cacheRead: 600, cacheWrite: 0, cost: 0.00342 });
  expect(day["antigravity:gemini-pro-orchestrator-neon"].cost).toBe(0.00915);
  // The internal model is priced as its alias: not unpriced, and the entry says so.
  expect(l.providers.antigravity).toMatchObject({ status: "ok", files: 1, unpriced: [], cost: "estimate", reports: { reasoning: false, cacheWrite: false } });
  expect(l.providers.antigravity.notes).toContain("gemini-pro-orchestrator-neon priced as gemini-4-neon");
  // history.jsonl names a conversation the database does not know.
  writeFileSync(join(dir, AGY, "history.jsonl"), line({ conversationId: "agy-demo", workspace: "file:///tmp/other" }) + line({ conversationId: "agy-x", workspace: "/tmp/x" }));
  expect(scan().sessions["antigravity:agy-demo"].cwd).toBe("/tmp/agy demo"); // the database wins
  // A later run reads only what was appended; thinking tokens are part of out and named in reasoning.
  appendFileSync(join(dir, TRANSCRIPT), reply({ step_index: 4, created_at: "2026-12-02T10:00:00Z", model: "gemini-4-hydrogen", input_tokens: 10, output_tokens: 5, thinking_tokens: 3, cache_creation_tokens: 2 }));
  const again = scan([], { now: "2026-12-03T12:05:00Z" });
  expect(again.sessions["antigravity:agy-demo"]).toMatchObject({ in: 3510, out: 358, reasoning: 3, cacheWrite: 2 });
  expect(again.providers.antigravity.reports).toEqual({ reasoning: true, cacheWrite: true });
});

test("agy: a repeated step and a reply without model", () => {
  const l = scan();
  // Step 2 repeated: the first reply wins (upstream keeps the last), so its 7777 tokens never show.
  expect(l.sessions["antigravity:agy-demo"].in).toBe(3500);
  // Step 2 had no model: it took the transcript's last seen one (hydrogen-high), not "unknown".
  expect(Object.keys(l.days["2026-12-02"]).sort()).toEqual(["antigravity:gemini-4-hydrogen-high", "antigravity:gemini-pro-orchestrator-neon"]);
  // Before any model is known a reply is "unknown": tokens, no cost, listed as unpriced. A reply with no token
  // field and a step without an index (never deduplicated) behave as upstream's.
  const f = join(dir, AGY, "brain/agy-two/.system_generated/logs");
  mkdirSync(f, { recursive: true });
  writeFileSync(join(f, "transcript.jsonl"),
    reply({ step_index: 1, created_at: "2026-12-02T11:00:00Z", input_tokens: 10, output_tokens: 1 }) +
    reply({ step_index: 2, created_at: "2026-12-02T11:01:00Z" }) +
    reply({ created_at: "2026-12-02T11:02:00Z", input_tokens: 4 }) + reply({ created_at: "2026-12-02T11:02:00Z", input_tokens: 4 }));
  const two = scan();
  expect(two.sessions["antigravity:agy-two"]).toMatchObject({ model: "unknown", in: 18, out: 1, unpriced: true });
  expect(two.days["2026-12-02"]["antigravity:unknown"]).toMatchObject({ in: 18, cost: null });
  expect(two.providers.antigravity.unpriced).toEqual(["unknown"]);
});

test("agy: the IDE conversations folder adds a note, never tokens", () => {
  const withIde = scan();
  expect(withIde.providers.antigravity.notes[0]).toBe("Antigravity IDE conversations (~/.gemini/antigravity/conversations) are binary with no named token fields; not counted.");
  rmSync(join(dir, "home/.gemini/antigravity"), { recursive: true });
  const without = scan();
  expect(without.providers.antigravity.notes.some((n) => n.includes("IDE conversations"))).toBe(false);
  expect(without.days).toEqual(withIde.days);
  // Only the IDE data present: n/a, with the note kept.
  mkdirSync(join(dir, "home/.gemini/antigravity/conversations"), { recursive: true });
  writeFileSync(join(dir, "home/.gemini/antigravity/conversations/x.db"), "binary");
  rmSync(join(dir, AGY), { recursive: true });
  const only = scan(["--cache", join(dir, "cache2/ledger.json")]); // a fresh cache: rows kept from earlier runs stay in the old one
  expect(only.providers.antigravity).toMatchObject({ status: "n/a", reason: "no data on this machine", files: 0 });
  expect(only.providers.antigravity.notes).toHaveLength(1);
  expect(only.days).toEqual({});
});
