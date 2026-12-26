import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  quickRows, createSearch, fuzzyScore, parseTokens, buildEntries, rowAction, openTarget, ignoreFilter, listFiles, parseProbeOutput,
} from "../mods/dg-file-picker/quick-open.js";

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
  const lsCalls = exec.calls.filter(([cmd, args]) => cmd === "git" && args.includes("--cached"));
  assert.equal(lsCalls.length, 2);
  for (const [, args] of lsCalls) {
    assert.ok(!args.includes("--exclude-standard"));
    const nmIdx = args.indexOf("node_modules");
    assert.ok(nmIdx > 0 && args[nmIdx - 1] === "-x");
  }
  exec.calls.length = 0;
  const all = await listFiles(exec, "/repo/sub", null, { ignore: [] });
  assert.deepEqual(all.files, ["a.js", "node_modules/x.js", "b.pyc", "svc/m.js"]);
  const allLsCalls = exec.calls.filter(([cmd, args]) => cmd === "git" && args.includes("--cached"));
  for (const [, args] of allLsCalls) {
    assert.ok(!args.includes("--exclude-standard"));
    assert.ok(!args.includes("-x"));
  }
});

test("listFiles outside a repo falls back to rg --files", async () => {
  const exec = fakeExec((cmd) => (cmd === "git" ? fail() : cmd === "rg" ? ok("a.js\0.venv/z.py\0b.md\0") : fail()));
  const res = await listFiles(exec, "/plain", null);
  assert.equal(res.root, "/plain");
  assert.deepEqual(res.files, ["a.js", "b.md"]);
  const rgCall = exec.calls.find(([cmd]) => cmd === "rg");
  assert.ok(rgCall);
  const [, rgFlags] = rgCall;
  assert.ok(rgFlags.includes("--no-config"));
  assert.ok(rgFlags.includes("--no-ignore"));
  const gitGlob = rgFlags.indexOf("!.git");
  assert.ok(gitGlob > 0 && rgFlags[gitGlob - 1] === "--glob");
  const nmGlob = rgFlags.indexOf("!node_modules");
  assert.ok(nmGlob > 0 && rgFlags[nmGlob - 1] === "--glob");
});

test("integration: listFiles includes .gitignore'd files while excluding Ignored names", async () => {
  const dir = mkdtempSync(join(tmpdir(), "qopen-"));
  try {
    execFileSync("git", ["-C", dir, "init", "-q"]);
    writeFileSync(join(dir, ".gitignore"), "cache/\n*.json\nnode_modules/\n");
    mkdirSync(join(dir, "src"), { recursive: true });
    mkdirSync(join(dir, "cache/tube_feeding/llm"), { recursive: true });
    mkdirSync(join(dir, "node_modules/p"), { recursive: true });
    writeFileSync(join(dir, "src/a.js"), "const x = 1;\n");
    writeFileSync(join(dir, "cache/tube_feeding/llm/agreement_summary.json"), "{}\n");
    writeFileSync(join(dir, "node_modules/p/i.js"), "const y = 2;\n");

    const exec = async (cmd, args, opts = {}) => {
      const r = spawnSync(cmd, args, { cwd: opts.cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
      return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
    };
    const res = await listFiles(exec, dir, null);
    assert.ok(res.files.includes("src/a.js"));
    assert.ok(res.files.includes("cache/tube_feeding/llm/agreement_summary.json"));
    assert.ok(!res.files.includes("node_modules/p/i.js"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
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
  const { fuzzyScore, parseTokens } = await import("../mods/dg-file-picker/quick-open.js");
  assert.equal(fuzzyScore(parseTokens("^main$"), "mainframe.js", "mainframe.js"), -1);
  assert.ok(fuzzyScore(parseTokens("^main$"), "main", "main") > 0);
});

test("path helpers: cleanPathInput, isDirectPath, splitParent, shortDir", async () => {
  const q = await import("../mods/dg-file-picker/quick-open.js");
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
  const { cleanPathInput } = await import("../mods/dg-file-picker/quick-open.js");
  assert.equal(cleanPathInput("file:///home/u/my%20dir/a.txt"), "/home/u/my dir/a.txt");
  assert.equal(cleanPathInput("file:///100%/a.txt"), "/100%/a.txt");
});

for (const file of ["icon-for.js", "icon-map.js"]) {
  test(`dg-file-picker keeps an identical copy of dg-files ${file}`, () => {
    const a = readFileSync(new URL(`../mods/dg-file-picker/${file}`, import.meta.url), "utf8");
    const b = readFileSync(new URL(`../../dg-files/mods/dg-files/${file}`, import.meta.url), "utf8");
    assert.equal(a, b);
  });
}

test("createSearch in slices matches quickRows, and narrowing matches a full scan", () => {
  const many = buildEntries(Array.from({ length: 2500 }, (_, i) => `src/m${i % 7}/file_${i}.js`));
  const run = (filter, prev = null) => {
    const s = createSearch({ files: many, filter, prev });
    while (!s.step(100));
    return s;
  };
  const first = run("m1");
  assert.deepEqual(first.rows(), quickRows({ files: many, filter: "m1" }));
  assert.deepEqual(run("m1 9", first).rows(), run("m1 9").rows());
  const neg = run("!m1");
  assert.deepEqual(run("!m12", neg).rows(), run("!m12").rows());
});
