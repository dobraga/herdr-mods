import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rgArgs, gitGrepArgs, parseOutput, groupByFile, highlightRanges, ignoreMatcher, ignoreArgs, applyIgnore } from "../mods/dg-changes/search.js";

test("rgArgs full flag list and toggles", () => {
  assert.deepEqual(rgArgs({ query: "foo", ignore: [] }), [
    "--no-config", "--null", "--line-number", "--column", "--no-heading", "--color", "never",
    "--hidden", "--no-ignore", "--glob", "!.git", "--max-count", "100", "--max-columns", "300", "--max-columns-preview",
    "-i", "-F", "-e", "foo"]);
  assert.ok(rgArgs({ query: "foo", matchCase: true }).includes("-s"));
  assert.ok(!rgArgs({ query: "foo", matchCase: true }).includes("-i"));
  assert.ok(!rgArgs({ query: "foo", regex: true }).includes("-F"));
  assert.ok(rgArgs({ query: "foo", word: true }).includes("-w"));
  assert.ok(!rgArgs({ query: "foo" }).includes("-w"));
});

test("gitGrepArgs mirrors rgArgs", () => {
  assert.deepEqual(gitGrepArgs({ query: "foo", ignore: [] }), [
    "--no-optional-locks", "grep", "--no-color", "-z", "-n", "--column", "-I", "--untracked", "--no-exclude-standard", "-i", "-F", "-e", "foo", "--"]);
  const c = gitGrepArgs({ query: "foo", matchCase: true, regex: true, word: true, ignore: [] });
  assert.ok(c.includes("-E") && c.includes("-w") && !c.includes("-i") && !c.includes("-F"));
});

test("edge: no -I for rg, leading-dash query, ignore excludes", () => {
  assert.ok(!rgArgs({ query: "x" }).includes("-I"));
  const a = rgArgs({ query: "-foo", ignore: [] });
  assert.deepEqual(a.slice(-2), ["-e", "-foo"]);
  const g = gitGrepArgs({ query: "-foo", ignore: [] });
  assert.equal(g[g.indexOf("-e") + 1], "-foo");
  const list = ["node_modules", "*.pyc", "build/"];
  const r = rgArgs({ query: "x", ignore: list });
  assert.deepEqual(r.slice(r.indexOf("-e") - 6, r.indexOf("-e")), ["--glob", "!node_modules", "--glob", "!*.pyc", "--glob", "!build"]);
  const gg = gitGrepArgs({ query: "x", ignore: list });
  assert.deepEqual(gg.slice(gg.indexOf("--") + 1), [
    ":(exclude,glob)**/node_modules", ":(exclude,glob)**/node_modules/**",
    ":(exclude,glob)**/*.pyc", ":(exclude,glob)**/*.pyc/**",
    ":(exclude,glob)**/build", ":(exclude,glob)**/build/**"]);
  assert.deepEqual(ignoreArgs("rg", []), []);
  assert.deepEqual(ignoreArgs("git", []), []);
  assert.ok(rgArgs({ query: "x" }).includes("!node_modules"), "undefined ignore = default list");
});

test("parse: rg and git agree", () => {
  const want = [{ path: "a/b.js", line: 6, col: 7, text: "text" }];
  assert.deepEqual(parseOutput("a/b.js\x006:7:text\n", "rg").matches, want);
  assert.deepEqual(parseOutput("a/b.js\x006\x007\x00text\n", "git").matches, want);
});

test("parse: colons, CRLF, no trailing newline, ./ prefix", () => {
  assert.deepEqual(parseOutput("a:b/c.js\x001:2:x\n", "rg").matches[0].path, "a:b/c.js");
  assert.equal(parseOutput("f\x001:2:a:b:c\n", "rg").matches[0].text, "a:b:c");
  assert.equal(parseOutput("f\x001\x002\x00a:b\n", "git").matches[0].text, "a:b");
  assert.equal(parseOutput("f\x001:2:text\r\n", "rg").matches[0].text, "text");
  assert.equal(parseOutput("f\x001\x002\x00text\r\n", "git").matches[0].text, "text");
  assert.equal(parseOutput("f\x001:2:last", "rg").matches.length, 1);
  assert.equal(parseOutput("./src/f.js\x001:2:x\n", "rg").matches[0].path, "src/f.js");
  assert.deepEqual(parseOutput("", "rg"), { matches: [], capped: false });
});

test("parse: cap 500 after ignore filtering", () => {
  const out = Array.from({ length: 600 }, (_, i) => `f${i}.js\x00${i + 1}:1:x\n`).join("");
  const r = parseOutput(out, "rg");
  assert.equal(r.matches.length, 500);
  assert.equal(r.capped, true);
  assert.equal(parseOutput(out.split("\n").slice(0, 500).join("\n"), "rg").capped, false);
  // 600 ignored hits first must not consume the cap
  const ign = Array.from({ length: 600 }, (_, i) => `node_modules/p/f${i}.js\x001:1:x\n`).join("");
  const r2 = parseOutput(ign + "src/a.js\x001:1:x\n", "rg");
  assert.deepEqual(r2.matches.map((m) => m.path), ["src/a.js"]);
  assert.equal(r2.capped, false);
  assert.equal(parseOutput(out, "rg", { max: 10, ignore: [] }).matches.length, 10);
});

test("groupByFile keeps engine order and counts", () => {
  const m = (path, line) => ({ path, line, col: 1, text: "" });
  const g = groupByFile([m("b", 1), m("a", 1), m("b", 2), m("c", 1), m("a", 5), m("b", 9)]);
  assert.deepEqual(g.map((x) => [x.path, x.matches.length]), [["b", 3], ["a", 2], ["c", 1]]);
  assert.deepEqual(g[0].matches.map((x) => x.line), [1, 2, 9]);
});

test("highlightRanges", () => {
  assert.deepEqual(highlightRanges({ text: "Foo foo FOO", query: "foo" }), [[0, 3], [4, 7], [8, 11]]);
  assert.deepEqual(highlightRanges({ text: "Foo foo", query: "foo", matchCase: true }), [[4, 7]]);
  assert.deepEqual(highlightRanges({ text: "foobar foo", query: "foo", word: true }), [[7, 10]]);
  assert.deepEqual(highlightRanges({ text: "a fooo b", query: "fo+", regex: true }), [[2, 6]]);
  // invalid JS regex falls back to the engine column
  assert.deepEqual(highlightRanges({ text: "abc(?<!x", query: "(?<!", regex: true, col: 4 }), [[3, 7]]);
  // "é" is 2 bytes: byte col 4 (1-based) is UTF-16 index 2
  assert.deepEqual(highlightRanges({ text: "éaX", query: "(?<!", regex: true, col: 4 }), [[2, 3]]);
  assert.deepEqual(highlightRanges({ text: "x", query: "" }), []);
});

test("ignoreMatcher", () => {
  const d = ignoreMatcher(undefined);
  assert.ok(d("x/node_modules/y.js") && d("a.pyc") && d(".git/config") && !d("src/a.js"));
  const none = ignoreMatcher([]);
  assert.ok(!none("node_modules/a.js"));
  const m = ignoreMatcher(["build/", " docs ", "*.log"]);
  assert.ok(m("build/x.js") && m("a/build") && m("docs/a") && m("x/y.log"));
  assert.ok(!m("rebuild/x.js") && !m("a.log.txt") && !m("src/build.js"));
  assert.deepEqual(applyIgnore([{ path: "a.pyc" }, { path: "b.js" }], undefined), [{ path: "b.js" }]);
});

function repo() {
  const dir = mkdtempSync(join(tmpdir(), "psearch-"));
  const git = (...a) => execFileSync("git", ["-C", dir, ...a], { encoding: "utf8" });
  git("init", "-q");
  writeFileSync(join(dir, ".gitignore"), "cache/\n*.json\nnode_modules/\n");
  mkdirSync(join(dir, "src"));
  mkdirSync(join(dir, "cache"));
  mkdirSync(join(dir, "node_modules/p"), { recursive: true });
  writeFileSync(join(dir, "src/a.js"), "const needle = 1;\n");
  writeFileSync(join(dir, "cache/data.json"), "{\"needle\": 3}\n");
  writeFileSync(join(dir, "node_modules/p/i.js"), "const needle = 2;\n");
  return dir;
}
const run = (cmd, args, cwd) => spawnSync(cmd, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }) /* stdin must not be a pipe, or rg searches it instead of the cwd */;

test("integration: git grep", () => {
  const dir = repo();
  const list = ["node_modules"];
  const none = run("git", gitGrepArgs({ query: "needle", ignore: [] }), dir);
  assert.equal(none.status, 0);
  assert.equal(parseOutput(none.stdout, "git", { ignore: [] }).matches.length, 3);
  const r = run("git", gitGrepArgs({ query: "needle", ignore: list }), dir);
  assert.equal(r.status, 0);
  const p = parseOutput(r.stdout, "git", { ignore: list });
  assert.deepEqual(
    p.matches.map((m) => [m.path, m.line, m.col]).sort((a, b) => a[0].localeCompare(b[0])),
    [["cache/data.json", 1, 3], ["src/a.js", 1, 7]],
  );
  const nm = run("git", gitGrepArgs({ query: "zzzzqq", ignore: list }), dir);
  assert.equal(nm.status, 1);
  assert.deepEqual(parseOutput(nm.stdout, "git").matches, []);
});

const hasRg = spawnSync("rg", ["--version"]).status === 0;
test("integration: rg", { skip: !hasRg && "rg not on PATH" }, () => {
  const dir = repo();
  const list = ["node_modules"];
  const r = run("rg", rgArgs({ query: "needle", ignore: list }), dir);
  assert.equal(r.status, 0);
  const p = parseOutput(r.stdout, "rg", { ignore: list });
  assert.deepEqual(
    p.matches.map((m) => [m.path, m.line, m.col]).sort((a, b) => a[0].localeCompare(b[0])),
    [["cache/data.json", 1, 3], ["src/a.js", 1, 7]],
  );
  assert.equal(parseOutput(run("rg", rgArgs({ query: "needle", ignore: [] }), dir).stdout, "rg", { ignore: [] }).matches.length, 3);
  const nm = run("rg", rgArgs({ query: "zzzzqq", ignore: list }), dir);
  assert.equal(nm.status, 1);
  assert.deepEqual(parseOutput(nm.stdout, "rg").matches, []);
});

test("highlightRanges offsets survive characters whose lower case changes length", async () => {
  const { highlightRanges } = await import("../mods/dg-changes/search.js");
  assert.deepEqual(highlightRanges({ text: "İİ foo bar", query: "foo" }), [[3, 6]]);
});
