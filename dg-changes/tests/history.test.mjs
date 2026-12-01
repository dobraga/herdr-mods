import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { READ } from "../mods/dg-changes/git-log.js";
import { PAGE, MOST, ROW, FILE_ROW, MSG_LINE, MSG_MAX, FILES, DETAILS, WORK, newHistory, sync, loadMore, detail, items, resolve } from "../mods/dg-changes/history.js";

const ENV = { ...process.env, GIT_AUTHOR_NAME: "Ada Lovelace", GIT_AUTHOR_EMAIL: "a@x", GIT_COMMITTER_NAME: "Ada Lovelace", GIT_COMMITTER_EMAIL: "a@x" };

// A temp repository and a real git `exec` bound to it, counting what was run.
function repo() {
  const dir = mkdtempSync(join(tmpdir(), "history-"));
  const run = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8", env: ENV }).trim();
  run("init", "-q", "-b", "main");
  run("config", "commit.gpgsign", "false");
  const calls = [];
  const git = (args) => new Promise((resolve) => {
    calls.push(args);
    execFile("git", args, { cwd: dir, env: ENV, maxBuffer: 1 << 26 }, (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === "number" ? err.code : 1) : 0, stdout, stderr }));
  });
  const commit = (file, msg) => { writeFileSync(join(dir, file), `${msg}\n`); run("add", "."); run("commit", "-q", "-m", msg); return run("rev-parse", "HEAD"); };
  const logs = () => calls.filter((a) => a.includes("log")).length;
  return { dir, run, git, commit, calls, logs };
}

const state = (r, extra = {}) => ({ root: r.dir, on: null, head: r.run("rev-parse", "HEAD"), branch: "main", dirty: 0, ...extra });

test("sync reads commits, pills and layout; nothing moved runs no log; a new commit re-reads", async () => {
  const r = repo();
  r.commit("a.txt", "first");
  r.run("checkout", "-q", "-b", "feat");
  r.commit("b.txt", "feat one");
  r.run("checkout", "-q", "main");
  r.commit("c.txt", "main two");
  r.run("merge", "-q", "--no-ff", "-m", "merge feat", "feat");
  r.run("tag", "v1");
  const h = newHistory();
  assert.equal(await sync(h, r.git, state(r)), true);
  assert.equal(h.commits.length, 4);
  assert.equal(h.rows.length, 4);
  assert.equal(h.width, 2);
  assert.equal(h.version, 1);
  assert.equal(h.more, false);
  assert.equal(h.empty, false);
  assert.equal(h.commits[0].subject, "merge feat");
  const names = (h.pills.get(h.commits[0].sha) ?? []).map((p) => p.name);
  assert.deepEqual(names, ["main", "v1"]);
  assert.equal(h.pills.get(h.commits[0].sha)[0].current, true);
  assert.equal(r.logs(), 1);

  assert.equal(await sync(h, r.git, state(r)), false);
  assert.equal(r.logs(), 1);
  assert.equal(h.version, 1);

  r.commit("d.txt", "fourth");
  assert.equal(await sync(h, r.git, state(r)), true);
  assert.equal(r.logs(), 2);
  assert.equal(h.commits.length, 5);
  assert.equal(h.commits[0].subject, "fourth");
  assert.equal(h.version, 2);
  // every git call, detail reads included, carries the read-only flags
  await detail(h, r.git, h.commits[0].sha);
  await detail(h, r.git, h.commits.at(-1).sha);
  assert.ok(r.calls.some((a) => a.includes("show")) && r.calls.some((a) => a.includes("hash-object")));
  assert.ok(r.calls.every((a) => a[0] === "--no-optional-locks" && a.slice(0, READ.length).join() === READ.join()));
});

test("a dirty flip rebuilds with the WORK row and no log call", async () => {
  const r = repo();
  const head = r.commit("a.txt", "first");
  const h = newHistory();
  await sync(h, r.git, state(r));
  const before = h.version;
  assert.equal(await sync(h, r.git, state(r, { dirty: 3 })), true);
  assert.equal(r.logs(), 1);
  assert.equal(h.version, before + 1);
  assert.equal(h.commits[0].sha, WORK);
  assert.deepEqual(h.commits[0].parents, [head]);
  assert.equal(h.commits[0].loose, true);
  assert.equal(h.rows.length, 2);
  const it = items(h);
  assert.deepEqual(it.list[0], { key: "work", kind: "work", size: ROW, count: 3, row: h.rows[0] });
  assert.equal(it.list[1].sha, head);
  // same dirty: nothing; dirty back to 0: row gone, still no log
  assert.equal(await sync(h, r.git, state(r, { dirty: 3 })), false);
  assert.equal(await sync(h, r.git, state(r)), true);
  assert.equal(h.commits[0].sha, head);
  assert.equal(r.logs(), 1);
});

test("a repository with no commits has no WORK row and no error", async () => {
  const r = repo();
  const h = newHistory();
  await sync(h, r.git, { root: r.dir, on: null, head: null, branch: null, dirty: 2 });
  assert.equal(h.empty, true);
  assert.equal(h.commits.length, 0);
  assert.equal(h.more, false);
  const it = items(h);
  assert.deepEqual(it.keys, []);
  assert.deepEqual(it.sizes, []);
});

// A fake git whose log is as long as asked for (linear history), for the paging limits.
function fake(total) {
  const calls = [];
  const git = async (args) => {
    calls.push(args);
    const sub = args.find((a) => ["for-each-ref", "log", "hash-object", "show", "diff"].includes(a));
    if (sub === "log") {
      const n = Number(args.find((a) => /^-n\d+$/.test(a)).slice(2));
      const out = [];
      for (let i = 0; i < Math.min(n, total); i++) out.push(`s${i}\x1f${i + 1 < total ? `s${i + 1}` : ""}\x1fAda\x1f${1700000000 - i}\x1fsubject ${i}\x1e`);
      return { code: 0, stdout: out.join(""), stderr: "" };
    }
    return { code: 0, stdout: sub === "hash-object" ? "4b825dc\n" : "", stderr: "" };
  };
  return { git, calls };
}

test("loadMore stops at MOST", async () => {
  const f = fake(100000);
  const h = newHistory();
  const st = { root: "/r", on: null, head: "s0", branch: "main", dirty: 0 };
  await sync(h, f.git, st);
  assert.equal(h.commits.length, PAGE);
  assert.equal(h.more, true);
  let pages = 1;
  while (loadMore(h)) { await sync(h, f.git, st); pages++; }
  assert.equal(pages, MOST / PAGE);
  assert.equal(h.limit, MOST);
  assert.equal(h.commits.length, MOST);
  assert.equal(h.more, false);
  assert.equal(loadMore(h), false);
  assert.equal(items(h).list.at(-1).kind, "commit");
});

test("loadMore stops when fewer than limit came back", async () => {
  const f = fake(PAGE + 20);
  const h = newHistory();
  const st = { root: "/r", on: null, head: "s0", branch: "main", dirty: 0 };
  await sync(h, f.git, st);
  assert.equal(h.more, true);
  assert.equal(loadMore(h), true);
  assert.equal(h.limit, PAGE * 2);
  await sync(h, f.git, st);
  assert.equal(h.commits.length, PAGE + 20);
  assert.equal(h.more, false);
  assert.equal(loadMore(h), false);
  assert.equal(h.limit, PAGE * 2);
});

test("detail of the root commit uses the empty tree, read once; files and counts come back", async () => {
  const r = repo();
  const first = r.commit("a.txt", "first\n\nbody line");
  const second = r.commit("b.txt", "second");
  const h = newHistory();
  await sync(h, r.git, state(r));
  const d1 = await detail(h, r.git, first);
  assert.equal(d1.loading, false);
  assert.equal(d1.error, null);
  assert.equal(d1.from, r.run("hash-object", "-t", "tree", "/dev/null"));
  assert.deepEqual(d1.files, [{ path: "a.txt", mark: "A", add: 3, del: 0, binary: false }]);
  assert.equal(d1.body, "first\n\nbody line");
  const d2 = await detail(h, r.git, second);
  assert.equal(d2.from, first);
  assert.deepEqual(d2.files.map((f) => f.path), ["b.txt"]);
  // cached: no new git call
  const n = r.calls.length;
  assert.equal(await detail(h, r.git, first), d1);
  assert.equal(r.calls.length, n);
  assert.equal(r.calls.filter((a) => a.includes("hash-object")).length, 1);
});

test("the details cache drops the oldest past DETAILS but keeps the open one", async () => {
  const f = fake(10);
  const h = newHistory();
  await sync(h, f.git, { root: "/r", on: null, head: "s0", branch: "main", dirty: 0 });
  h.open = "x0";
  for (let i = 0; i < DETAILS + 5; i++) await detail(h, f.git, `x${i}`);
  assert.equal(h.details.size, DETAILS);
  assert.equal(h.details.has("x0"), true);
  assert.equal(h.details.has("x1"), false);
  assert.equal(h.details.has("x5"), false);
  assert.equal(h.details.has("x6"), true);
  assert.equal(h.details.has(`x${DETAILS + 4}`), true);
  assert.equal(DETAILS, 60);
  // the empty tree was asked for once for all of them
  assert.equal(f.calls.filter((a) => a.includes("hash-object")).length, 1);
});

test("items: keys unique, keys.length === sizes.length, with open, files, more-files and more", async () => {
  const r = repo();
  r.commit("a.txt", "first");
  const msg = Array.from({ length: 12 }, (_, i) => `line ${i}`).join("\n");
  for (let i = 0; i < FILES + 3; i++) writeFileSync(join(r.dir, `f${i}.txt`), `${i}\n`);
  r.run("add", ".");
  r.run("commit", "-q", "-m", msg);
  const tip = r.run("rev-parse", "HEAD");
  const h = newHistory();
  await sync(h, r.git, state(r, { dirty: 1 }));
  h.limit = 1; h.stamp = ""; // only the tip is read, so there is an older page
  await sync(h, r.git, state(r, { dirty: 1 }));
  assert.equal(h.more, true);
  h.open = tip;
  detail(h, r.git, tip); // loading
  let it = items(h);
  assert.equal(it.keys.length, it.sizes.length);
  assert.equal(it.keys.length, it.list.length);
  let msgItem = it.list.find((x) => x.kind === "msg");
  assert.equal(msgItem.loading, true);
  assert.deepEqual(msgItem.lines, []);
  assert.equal(msgItem.size, 10 + MSG_LINE);
  await detail(h, r.git, tip);
  it = items(h);
  assert.equal(it.keys.length, it.sizes.length);
  assert.equal(new Set(it.keys).size, it.keys.length);
  assert.deepEqual(it.keys.slice(0, 3), ["work", tip, `m:${tip}`]);
  assert.equal(it.keys.at(-1), "more");
  assert.equal(it.keys.at(-2), `x:${tip}`);
  msgItem = it.list[2];
  assert.equal(msgItem.lines.length, MSG_MAX);
  assert.equal(msgItem.truncated, true);
  assert.equal(msgItem.size, 10 + MSG_LINE * (MSG_MAX + 1));
  assert.equal(msgItem.author, "Ada Lovelace");
  const files = it.list.filter((x) => x.kind === "file");
  assert.equal(files.length, FILES);
  assert.equal(files[0].size, FILE_ROW);
  assert.equal(files[0].key, `f:${tip}:0`);
  assert.equal(files[0].path, "f0.txt");
  assert.equal(files[0].mark, "A");
  assert.equal(files[0].add, 1);
  assert.equal(files[0].from, h.details.get(tip).from);
  const x = it.list.at(-2);
  assert.equal(x.hidden, 3);
  assert.equal(x.kind, "more-files");
  // detail entries carry the lanes going on below the commit
  const through = it.list[1].row.lines.filter((l) => l[3] === 2).map((l) => l[2]);
  assert.deepEqual(msgItem.through.map((p) => p.lane), [...new Set(through)]);
  assert.ok(files.every((f) => f.through === msgItem.through));
  const commit = it.list[1];
  assert.equal(commit.kind, "commit");
  assert.equal(commit.current, true);
  assert.equal(commit.open, true);
  assert.ok(it.list.filter((x) => x.kind === "commit").every((x) => x.open === (x.sha === tip)));
  assert.ok([msgItem, ...files, x].every((d) => d.color === commit.row.color));
  assert.equal(commit.merge, false);
  assert.equal(commit.i, 1);
  assert.equal(commit.pills[0].name, "main");
  // an older open commit not in the list adds nothing; no work/more drops those entries
  h.open = "nope";
  h.more = false;
  assert.deepEqual(items(h).keys, ["work", tip]);
});

test("a failed detail read is kept with its error and read again next time", async () => {
  const h = newHistory();
  let fail = true;
  const git = async (args) => {
    if (fail && args.includes("show")) throw new Error("boom");
    return { code: 0, stdout: args.includes("hash-object") ? "4b825dc\n" : "", stderr: "" };
  };
  const d = await detail(h, git, "abc");
  assert.equal(d.loading, false);
  assert.equal(d.error, "boom");
  h.open = "abc";
  h.commits = [{ sha: "abc", parents: [], author: "A", time: 1, subject: "s" }];
  h.rows = [{ lane: 0, color: 0, lines: [] }];
  h.index = new Map([["abc", 0]]);
  const e = items(h).list[1];
  assert.equal(e.error, "boom");
  assert.equal(e.size, 10 + MSG_LINE);
  fail = false;
  const again = await detail(h, git, "abc");
  assert.equal(again.error, null);
});

test("a root or machine change resets the state, and the version goes on", async () => {
  const a = repo(), b = repo();
  a.commit("a.txt", "in a");
  b.commit("b.txt", "one in b");
  b.commit("c.txt", "two in b");
  const h = newHistory();
  await sync(h, a.git, state(a));
  h.open = h.commits[0].sha;
  await detail(h, a.git, h.open);
  h.limit = 1000;
  const gen = h.gen, version = h.version;
  await sync(h, b.git, state(b));
  assert.notEqual(h.gen, gen);
  assert.equal(h.root, b.dir);
  assert.equal(h.commits.length, 2);
  assert.equal(h.open, null);
  assert.equal(h.details.size, 0);
  assert.equal(h.limit, PAGE);
  assert.ok(h.version > version);
  // another machine for the same root starts over too
  const g = h.gen;
  await sync(h, b.git, state(b, { on: "box" }));
  assert.notEqual(h.gen, g);
  assert.equal(h.on, "box");
});

test("resolve gives what opens a file's commit diff, else null", async () => {
  const r = repo();
  r.commit("a.txt", "first");
  const second = r.commit("b.txt", "second one");
  const h = newHistory();
  await sync(h, r.git, state(r));
  assert.equal(resolve(h, `f:${second}:0`), null); // detail not read yet
  await detail(h, r.git, second);
  const got = resolve(h, `f:${second}:0`);
  assert.equal(got.sha, second);
  assert.equal(got.path, "b.txt");
  assert.equal(got.title, "second one");
  assert.equal(got.from, h.commits[0].parents[0]);
  assert.equal(resolve(h, `f:${second}:5`), null);
  assert.equal(resolve(h, `m:${second}`), null);
  assert.equal(resolve(h, "work"), null);
  assert.equal(resolve(h, `f:${second}:x`), null);
});

test("constants", () => {
  assert.deepEqual([PAGE, MOST, ROW, FILE_ROW, MSG_LINE, MSG_MAX, FILES, DETAILS, WORK], [500, 5000, 26, 24, 17, 8, 300, 60, "work"]);
});

// A git that fails (code != 0) for one subcommand and answers the rest well enough for detail().
const failing = (sub, code = 128) => {
  const st = { fail: true, calls: [] };
  st.git = async (args) => {
    st.calls.push(args);
    const here = args.includes(sub);
    if (st.fail && here) return { code, stdout: "", stderr: `fatal: ${sub} broke\n` };
    return { code: 0, stdout: args.includes("hash-object") ? "4b825dc\n" : args.includes("--name-status") ? "A\0a.txt\0" : "", stderr: "" };
  };
  return st;
};

for (const [sub, label] of [["hash-object", "hash-object"], ["show", "show"], ["--name-status", "name-status diff"], ["--numstat", "numstat diff"]]) {
  test(`detail: ${label} with a non-zero code is an error, never an empty entry, and is retried`, async () => {
    const h = newHistory();
    h.open = "abc";
    const f = failing(sub);
    const d = await detail(h, f.git, "abc");
    assert.equal(d.loading, false);
    assert.match(d.error, /broke/);
    if (sub === "hash-object") assert.equal(h.tree, null);
    assert.equal(resolve(h, "f:abc:0"), null);
    h.commits = [{ sha: "abc", parents: [], author: "A", time: 1, subject: "s" }];
    h.rows = [{ lane: 0, color: 0, lines: [] }];
    h.index = new Map([["abc", 0]]);
    assert.match(items(h).list[1].error, /broke/);
    // read again on the next call, and good this time
    f.fail = false;
    const again = await detail(h, f.git, "abc");
    assert.notEqual(again, d);
    assert.equal(again.error, null);
    assert.equal(again.from, "4b825dc");
    assert.deepEqual(again.files.map((x) => x.path), ["a.txt"]);
    assert.equal(h.details.get("abc"), again);
    assert.equal(await detail(h, f.git, "abc"), again); // now cached
  });
}

test("detail: a failure without stderr still has an error text", async () => {
  const h = newHistory();
  const d = await detail(h, async () => ({ code: 1, stdout: "", stderr: "" }), "abc");
  assert.match(d.error, /failed \(1\)/);
});

test("resolve rejects an empty or missing from", async () => {
  const h = newHistory();
  h.commits = [{ sha: "abc", parents: [], author: "A", time: 1, subject: "s" }];
  h.index = new Map([["abc", 0]]);
  const files = [{ path: "a.txt", mark: "A", add: 1, del: 0, binary: false }];
  h.details.set("abc", { loading: false, body: "", files, from: "", error: null });
  assert.equal(resolve(h, "f:abc:0"), null);
  h.details.set("abc", { loading: false, body: "", files, from: null, error: null });
  assert.equal(resolve(h, "f:abc:0"), null);
  h.details.set("abc", { loading: false, body: "", files, from: "4b825dc", error: null });
  assert.equal(resolve(h, "f:abc:0").from, "4b825dc");
});

// A git whose answers are held until the test lets them go.
function gated() {
  const waiting = [];
  const git = (args) => new Promise((res) => waiting.push({ args, res }));
  const release = (match, value) => {
    const at = waiting.findIndex((w) => w.args.includes(match));
    assert.notEqual(at, -1, `no pending ${match}`);
    waiting.splice(at, 1)[0].res(value);
  };
  const tick = () => new Promise((r) => setTimeout(r, 0));
  return { git, release, tick, waiting };
}
const logText = (n) => Array.from({ length: n }, (_, i) => `s${i}\x1f${i + 1 < n ? `s${i + 1}` : ""}\x1fAda\x1f${1700000000 - i}\x1fsubject ${i}\x1e`).join("");

test("sync: a call overtaken by a root change returns false and writes nothing", async () => {
  const a = gated(), b = gated();
  const h = newHistory();
  // A's refs answer is held while B starts
  const stale = sync(h, a.git, { root: "/a", on: null, head: "s0", branch: "main", dirty: 0 });
  await a.tick();
  const genA = h.gen;
  const fresh = sync(h, b.git, { root: "/b", on: null, head: "t0", branch: "main", dirty: 0 });
  await b.tick();
  assert.notEqual(h.gen, genA);
  assert.equal(h.root, "/b");
  // A's refs come back after the reset: the stale call stops there and asks for no log
  a.release("for-each-ref", { code: 0, stdout: "", stderr: "" });
  assert.equal(await stale, false);
  assert.equal(a.waiting.length, 0);
  assert.equal(h.root, "/b");
  assert.equal(h.stamp, "");
  assert.equal(h.logged.length, 0);
  // B finishes normally
  b.release("for-each-ref", { code: 0, stdout: "", stderr: "" });
  await b.tick();
  b.release("log", { code: 0, stdout: logText(2), stderr: "" });
  assert.equal(await fresh, true);
  assert.equal(h.commits.length, 2);
  assert.equal(h.head, "t0");
});

test("sync: a log answer that arrives after a root change is dropped", async () => {
  const a = gated(), b = gated();
  const h = newHistory();
  const stale = sync(h, a.git, { root: "/a", on: null, head: "s0", branch: "main", dirty: 0 });
  await a.tick();
  a.release("for-each-ref", { code: 0, stdout: "", stderr: "" });
  await a.tick(); // now waiting on log
  assert.equal(a.waiting.length, 1);
  const fresh = sync(h, b.git, { root: "/b", on: null, head: "t0", branch: "main", dirty: 0 });
  await b.tick();
  const version = h.version;
  a.release("log", { code: 0, stdout: logText(5), stderr: "" });
  assert.equal(await stale, false);
  assert.equal(h.logged.length, 0);
  assert.equal(h.commits.length, 0);
  assert.equal(h.version, version);
  assert.equal(h.head, null);
  b.release("for-each-ref", { code: 0, stdout: "", stderr: "" });
  await b.tick();
  b.release("log", { code: 0, stdout: logText(1), stderr: "" });
  assert.equal(await fresh, true);
  assert.equal(h.commits.length, 1);
  assert.equal(h.root, "/b");
});

test("sync: a failed log with a HEAD changes nothing and is retried", async () => {
  let fail = true, logs = 0;
  const git = async (args) => {
    if (args.includes("log")) { logs++; return fail ? { code: 128, stdout: "", stderr: "fatal" } : { code: 0, stdout: logText(3), stderr: "" }; }
    return { code: 0, stdout: "", stderr: "" };
  };
  const h = newHistory();
  const st = { root: "/r", on: null, head: "s0", branch: "main", dirty: 0 };
  await sync(h, git, st); // first call: root reset, state empty
  assert.equal(h.stamp, "");
  assert.equal(h.commits.length, 0);
  // a later failure after a good read keeps what was read
  fail = false;
  assert.equal(await sync(h, git, st), true);
  assert.equal(h.commits.length, 3);
  fail = true;
  h.limit = PAGE; h.stamp = ""; // as loadMore does: the next sync must read
  const kept = h.version;
  assert.equal(await sync(h, git, st), false);
  assert.equal(h.commits.length, 3);
  assert.equal(h.version, kept);
  assert.equal(h.stamp, "");
  fail = false;
  assert.equal(await sync(h, git, st), true);
  assert.equal(logs, 4);
});

test("sync: a failed log without a HEAD is an empty history", async () => {
  const git = async (args) => args.includes("log") ? { code: 128, stdout: "", stderr: "fatal" } : { code: 0, stdout: "", stderr: "" };
  const h = newHistory();
  assert.equal(await sync(h, git, { root: "/r", on: null, head: null, branch: null, dirty: 0 }), true);
  assert.equal(h.empty, true);
  assert.equal(h.commits.length, 0);
});
