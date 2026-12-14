// OpenCode reader of usage-scan.py on SQLite databases built here with the stdlib sqlite3 module, in both schemas.
// Cases follow herdr-powertools agent-usage collect.test.mjs (OpenCode: legacy and v2 rows, reasoning folded into
// output, native cost, a schema it does not know) where they apply to this scanner.
import { test, expect, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, rmSync, mkdirSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const HERE = import.meta.dir;
const SCRIPT = join(HERE, "../mods/dg-usage/usage-scan.py");
const NOW = "2026-12-03T12:00:00Z";
const DB = "home/.local/share/opencode/opencode.db";
let dir;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "dg-usage-oc-"));
  mkdirSync(join(dir, "home/.local/share/opencode"), { recursive: true });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function scan(extra = []) {
  const args = ["-I", SCRIPT, "--projects", join(dir, "none"), "--home", join(dir, "home"), "--cache", join(dir, "cache/ledger.json"), "--max-age", "0", "--now", NOW, "--providers", "opencode", ...extra];
  const r = Bun.spawnSync(["python3", ...args], { env: { ...process.env, TZ: "UTC" } });
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
  return JSON.parse(r.stdout.toString());
}

// `script` runs with `c` = the connection and `j` = json.dumps.
function db(script) {
  const py = `import sqlite3,sys,json\\nc=sqlite3.connect(sys.argv[1]);j=json.dumps\\n${script}\\nc.commit()`.replace(/\\n/g, "\n");
  const r = Bun.spawnSync(["python3", "-I", "-c", py, join(dir, DB)]);
  if (r.exitCode !== 0) throw new Error(r.stderr.toString());
}

const MS = (iso) => Date.parse(iso);
const LEGACY = "c.execute('create table session(id text,title text,directory text,parent_id text,time_created int)');c.execute('create table message(id text,session_id text,time_created int,time_updated int,data text)')";
const V2 = "c.execute('create table session_v2(id text,title text,directory text,model text,time_created int)');c.execute('create table session_message(id text,session_id text,type text,time_created int,data text)')";

test("opencode: legacy message rows give tokens, reasoning, native cost and the session title", () => {
  db(`${LEGACY}
c.execute('insert into session values (?,?,?,?,?)',('ses1','Refactor','/tmp/oc',None,${MS("2026-12-01T09:00:00Z")}))
# m1: native cost 0.25 (reasoning 30 is folded into out); m2: no cost, priced from the table (gpt-5.4); m3: user role; m4: no tokens object; m5: older than 30 days
c.execute('insert into message values (?,?,?,?,?)',('m1','ses1',${MS("2026-12-01T10:00:00Z")},0,j({'role':'assistant','modelID':'big-model','tokens':{'input':100,'output':20,'reasoning':30,'cache':{'read':400,'write':5}},'cost':0.25})))
c.execute('insert into message values (?,?,?,?,?)',('m2','ses1',${MS("2026-12-01T11:00:00Z")},0,j({'role':'assistant','modelID':'gpt-5.4','tokens':{'input':1000,'output':100,'cache':{'read':0,'write':0}},'cost':0})))
c.execute('insert into message values (?,?,?,?,?)',('m3','ses1',${MS("2026-12-01T11:30:00Z")},0,j({'role':'user','tokens':{'input':999}})))
c.execute('insert into message values (?,?,?,?,?)',('m4','ses1',${MS("2026-12-01T12:00:00Z")},0,j({'role':'assistant','modelID':'big-model'})))
c.execute('insert into message values (?,?,?,?,?)',('m5','ses1',${MS("2026-10-01T12:00:00Z")},0,j({'role':'assistant','modelID':'big-model','tokens':{'input':5,'output':5}})))`);
  const l = scan();
  const s = l.sessions["opencode:ses1"];
  expect(s).toMatchObject({ provider: "opencode", title: "Refactor", cwd: "/tmp/oc", costFrom: "mixed", in: 1100, out: 150, reasoning: 30, cacheRead: 400, cacheWrite: 5 });
  expect(s.cost).toBeCloseTo(0.25 + (1000 * 2.5 + 100 * 15) / 1e6, 9); // native + gpt-5.4 estimate
  expect(l.days["2026-12-01"]["opencode:big-model"]).toEqual({ provider: "opencode", model: "big-model", in: 100, out: 50, reasoning: 30, cacheRead: 400, cacheWrite: 5, cost: 0.25 });
  expect(l.days["2026-12-01"]["opencode:gpt-5.4"]).toMatchObject({ in: 1000, out: 100, cost: 0.004 });
  expect(Object.keys(s.byHour)).toEqual(["2026-12-01T10", "2026-12-01T11"]);
  expect(l.providers.opencode).toEqual({ status: "ok", source: "~/.local/share/opencode/opencode.db", files: 1, reports: { reasoning: true, cacheWrite: true }, cost: "mixed", unpriced: [], notes: [] });
  expect(Object.keys(l.days)).toEqual(["2026-12-01"]); // m5 is outside the kept days
});

test("opencode: v2 session_message rows are read", () => {
  db(`${V2}
c.execute('insert into session_v2 values (?,?,?,?,?)',('v1','Second','/tmp/v2',j({'id':'gpt-5.5'}),${MS("2026-12-02T08:00:00Z")}))
c.execute('insert into session_message values (?,?,?,?,?)',('a1','v1','assistant',${MS("2026-12-02T09:00:00Z")},j({'model':{'id':'gpt-5.5'},'tokens':{'input':200,'output':10,'reasoning':4,'cache':{'read':50,'write':0}},'cost':0})))
c.execute('insert into session_message values (?,?,?,?,?)',('a2','v1','user',${MS("2026-12-02T09:01:00Z")},j({'tokens':{'input':999}})))
c.execute('insert into session_message values (?,?,?,?,?)',('a3','v1','assistant',${MS("2026-12-02T09:02:00Z")},j({'model':{'id':'gpt-5.5'},'tokens':{'input':100,'output':0}})))`);
  const l = scan();
  const s = l.sessions["opencode:v1"];
  expect(s).toMatchObject({ title: "Second", cwd: "/tmp/v2", model: "gpt-5.5", costFrom: "estimate", in: 300, out: 14, reasoning: 4, cacheRead: 50 });
  expect(s.cost).toBeCloseTo((300 * 5 + 14 * 30 + 50 * 0.5) / 1e6, 9);
  expect(l.providers.opencode).toMatchObject({ status: "ok", cost: "estimate", reports: { reasoning: true, cacheWrite: true } });
  // The same session in both schemas is read from v2 only.
  db(`${LEGACY}
c.execute('insert into session values (?,?,?,?,?)',('v1','Old','/tmp/old',None,1)),
c.execute('insert into message values (?,?,?,?,?)',('o1','v1',${MS("2026-12-02T09:00:00Z")},0,j({'role':'assistant','modelID':'gpt-5.5','tokens':{'input':7777,'output':1}})))`);
  expect(scan().sessions["opencode:v1"]).toMatchObject({ title: "Second", in: 300 });
});

test("opencode: a database without activity says why", () => {
  db(LEGACY);
  expect(scan().providers.opencode).toMatchObject({ status: "n/a", reason: "no activity in the last 30 days", files: 0 });
  // Only rows older than the kept days: the same reason.
  db(`c.execute('insert into message values (?,?,?,?,?)',('old','s',${MS("2026-09-01T00:00:00Z")},0,j({'role':'assistant','modelID':'m','tokens':{'input':5,'output':5}})))`);
  const l = scan();
  expect(l.providers.opencode.reason).toBe("no activity in the last 30 days");
  expect(l.days).toEqual({});
  // A database that is neither schema, and one that is not a database.
  rmSync(join(dir, DB));
  db("c.execute('create table other(x int)')");
  expect(scan().providers.opencode).toMatchObject({ status: "n/a", reason: "unknown opencode.db schema" });
  Bun.write(join(dir, DB), "not sqlite at all, but long enough to be read as a header.....................");
  expect(scan().providers.opencode.reason).toMatch(/^unreadable: /);
});
