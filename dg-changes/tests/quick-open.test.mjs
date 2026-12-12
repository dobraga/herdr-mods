import { test } from "node:test";
import assert from "node:assert/strict";
import {
  quickRows, fuzzyScore, parseTokens, buildEntries, rowAction, openTarget, ignoreFilter, listFiles, parseProbeOutput,
} from "../mods/dg-changes/quick-open.js";

const paths = ["README.md", "src/a.js", "src/b.js", "src/lib/c.js", "src/lib/deep/d.js", "docs/x.md", "top.txt"];
const files = buildEntries(paths);
const names = (rows) => rows.map((r) => (r.kind === "dir" ? r.path + "/" : r.path));

test("buildEntries makes parent folders with counts", () => {
  const dirs = files.filter((f) => f.kind === "dir");
  assert.deepEqual(dirs.map((d) => d.path), ["docs", "src", "src/lib", "src/lib/deep"]);
  assert.equal(dirs.find((d) => d.path === "src").count, 3);
  assert.equal(dirs.find((d) => d.path === "src/lib").dir, "src");
  assert.equal(files.filter((f) => f.kind === "file").length, paths.length);
});

test("quickRows with no query at root: open files, top folders, files", () => {
  const rows = quickRows({ files, filter: "", openPaths: new Set(["top.txt"]) });
  assert.deepEqual(names(rows), ["top.txt", "docs/", "src/", "README.md", "src/a.js", "src/b.js", "src/lib/c.js", "src/lib/deep/d.js", "docs/x.md"]);
});

test("quickRows in scope: direct folders, direct files, nested files, nothing outside", () => {
  const rows = quickRows({ files, filter: "", scope: "src" });
  assert.deepEqual(names(rows), ["src/lib/", "src/a.js", "src/b.js", "src/lib/c.js", "src/lib/deep/d.js"]);
  assert.ok(!names(rows).includes("README.md"));
});

test("quickRows edge: empty scope listing and unknown scope", () => {
  assert.deepEqual(quickRows({ files: [], filter: "" }), []);
  assert.deepEqual(quickRows({ files, filter: "", scope: "nope" }), []);
});

test("a query inside a scope matches paths relative to it and stays inside", () => {
  const rows = quickRows({ files, filter: "deep", scope: "src" });
  assert.ok(names(rows).includes("src/lib/deep/d.js"));
  assert.ok(names(rows).every((p) => p.startsWith("src/")));
  // "src" is not part of the relative path, so it matches nothing inside scope src
  assert.deepEqual(quickRows({ files, filter: "docs", scope: "src" }), []);
});

test("query strips a leading dot-slash", () => {
  assert.ok(names(quickRows({ files, filter: "./src/a.js" })).includes("src/a.js"));
});

test("fuzzyScore ranks exact name above prefix above substring", () => {
  const s = (q, p) => fuzzyScore(parseTokens(q), p, p.split("/").pop());
  const exact = s("a.js", "src/a.js");
  const prefix = s("a.j", "src/a.js");
  const sub = s("js", "src/a.js");
  assert.ok(exact > prefix && prefix > sub);
  assert.equal(s("!src", "src/a.js"), -1);
  assert.ok(s("!zzz", "src/a.js") >= 0);
  assert.ok(s("^src", "src/a.js") >= 0);
  assert.equal(s("^a.js", "src/a.js"), -1);
  assert.ok(s("a.js$", "src/a.js") >= 0);
  assert.equal(s("src$", "src/a.js"), -1);
});

test("rowAction", () => {
  const dir = { kind: "dir", path: "src" };
  const file = { kind: "file", path: "a.js" };
  assert.equal(rowAction({ ...dir, externalPath: "/x/src" }, false), "enter-external");
  assert.equal(rowAction({ ...dir, externalPath: "/x/src" }, true), "enter-external");
  assert.equal(rowAction(dir, true), "reveal");
  assert.equal(rowAction(dir, false), "enter");
  assert.equal(rowAction(file, false), "open");
  assert.equal(rowAction(file, true), "open");
});

test("openTarget re-roots to cwd; external root is kept", () => {
  assert.deepEqual(openTarget({ kind: "file", path: "a.js" }, { root: "/r", cwd: "/r" }), { root: "/r", path: "a.js" });
  assert.deepEqual(openTarget({ kind: "file", path: "pkg/a.js" }, { root: "/r", cwd: "/r/pkg" }), { root: "/r/pkg", path: "a.js" });
  assert.deepEqual(openTarget({ kind: "file", path: "pkg/a.js" }, { root: "/r", cwd: "/r/" }), { root: "/r", path: "pkg/a.js" });
  const ext = { kind: "file", path: "n.txt", externalRoot: "/other" };
  assert.deepEqual(openTarget(ext, { root: "/r", cwd: "/r" }), { root: "/other", path: "n.txt" });
  assert.deepEqual(openTarget({ kind: "file", path: "z", externalRoot: "/r/sub" }, { root: "/r", cwd: "/r" }), { root: "/r", path: "sub/z" });
  assert.equal(openTarget({ kind: "file", path: "a.js" }, { root: null, cwd: null }), null);
});

test("ignoreFilter", () => {
  const def = ignoreFilter(undefined);
  assert.equal(def("node_modules/x.js"), false);
  assert.equal(def("a/__pycache__/m.pyc"), false);
  assert.equal(def("src/a.js"), true);
  assert.equal(ignoreFilter([])("node_modules/x.js"), true);
  assert.equal(ignoreFilter("junk")("node_modules/x.js"), false);
  const g = ignoreFilter(["*.pyc", "build/"]);
  assert.equal(g("a/b.pyc"), false);
  assert.equal(g("build/o.js"), false);
  assert.equal(g("src/build.js"), true);
});

function fakeExec(handlers) {
  const calls = [];
  const fn = async (cmd, args, opts) => {
    calls.push([cmd, args, opts]);
    return handlers(cmd, args, opts);
  };
  fn.calls = calls;
  return fn;
}
const ok = (stdout) => ({ code: 0, stdout, stderr: "" });
const fail = () => ({ code: 1, stdout: "", stderr: "x" });

test("listFiles in a git repo: root, ignored dropped, nested repo prefixed", async () => {
  const exec = fakeExec((cmd, args, opts) => {
    if (cmd === "git" && args[0] === "rev-parse") return ok("/repo\n");
    if (cmd === "git" && args.includes("--deleted")) return ok(opts.cwd === "/repo" ? "gone.js\0" : "");
    if (cmd === "git") return opts.cwd === "/repo" ? ok("a.js\0gone.js\0node_modules/x.js\0b.pyc\0") : ok("m.js\0");
    if (cmd === "sh") return ok("svc\n");
    return fail();
  });
  const res = await listFiles(exec, "/repo/sub", null);
  assert.equal(res.root, "/repo");
  assert.deepEqual(res.files, ["a.js", "svc/m.js"]);
  const all = await listFiles(exec, "/repo/sub", null, { ignore: [] });
  assert.deepEqual(all.files, ["a.js", "node_modules/x.js", "b.pyc", "svc/m.js"]);
});

test("listFiles outside a repo falls back to rg --files", async () => {
  const exec = fakeExec((cmd) => (cmd === "git" ? fail() : cmd === "rg" ? ok("a.js\0.venv/z.py\0b.md\0") : fail()));
  const res = await listFiles(exec, "/plain", null);
  assert.equal(res.root, "/plain");
  assert.deepEqual(res.files, ["a.js", "b.md"]);
});

test("parseProbeOutput F, D, P headers and ~ display", () => {
  const f = parseProbeOutput("F\t/home/u/p\tnote.md\n", null, "/home/u");
  assert.equal(f.kind, "file");
  assert.equal(f.entries[0].externalRoot, "/home/u/p");
  assert.equal(f.entries[0].dir, "~/p");
  const d = parseProbeOutput("D\t/home/u/p\t\nsub/\nz.txt\n", null, "/home/u");
  assert.equal(d.kind, "dir");
  assert.equal(d.entries[0].externalPath, "/home/u/p/sub");
  assert.equal(d.entries[1].kind, "file");
  const p = parseProbeOutput("P\t/home/u\tpr\nproj/\n", null, "/home/u");
  assert.equal(p.kind, "partial");
  assert.equal(p.partial, "pr");
  assert.equal(p.entries[0].dir, "~");
  assert.equal(parseProbeOutput("D\t/home/u\t\n", "host", "/home/u").entries.length, 0);
  assert.equal(parseProbeOutput("", null), null);
});

test("quickRows for a ~ query uses the probe result", () => {
  const result = parseProbeOutput("D\t/home/u/p\t\nsub/\nz.txt\n", null, "/home/u");
  const rows = quickRows({ files, filter: "~/p", ext: { query: "~/p", result } });
  assert.deepEqual(rows.map((r) => r.name), ["sub", "z.txt"]);
  assert.deepEqual(quickRows({ files, filter: "~/p", ext: { query: "~/other", result } }), []);
});

test("^name$ is an exact match, not a prefix", async () => {
  const { fuzzyScore, parseTokens } = await import("../mods/dg-changes/quick-open.js");
  assert.equal(fuzzyScore(parseTokens("^main$"), "mainframe.js", "mainframe.js"), -1);
  assert.ok(fuzzyScore(parseTokens("^main$"), "main", "main") > 0);
});

test("path helpers: cleanPathInput, isDirectPath, splitParent, shortDir", async () => {
  const q = await import("../mods/dg-changes/quick-open.js");
  assert.equal(q.cleanPathInput('"/a b"'), "/a b");
  assert.equal(q.cleanPathInput("file:///x/y"), "/x/y");
  assert.equal(q.cleanPathInput('"'), '"');
  assert.deepEqual(["~", "~/x", "/x", "x/y"].map(q.isDirectPath), [true, true, true, false]);
  assert.deepEqual(q.splitParent("/a/b/"), { dir: "/a", base: "b" });
  assert.deepEqual(q.splitParent("/"), { dir: "/", base: "" });
  assert.deepEqual(q.splitParent("abc"), { dir: "", base: "abc" });
  assert.equal(q.shortDir("/home/u/code", null, "/home/u"), "~/code");
  assert.equal(q.shortDir("/home/u", null, "/home/u"), "~");
});

test("cleanPathInput decodes a file:// URL", async () => {
  const { cleanPathInput } = await import("../mods/dg-changes/quick-open.js");
  assert.equal(cleanPathInput("file:///home/u/my%20dir/a.txt"), "/home/u/my dir/a.txt");
  assert.equal(cleanPathInput("file:///100%/a.txt"), "/100%/a.txt");
});
