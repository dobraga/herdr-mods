import { test } from "node:test";
import assert from "node:assert/strict";
import { rowRank, sortRows, scopeMatches, SCOPE_CHIPS, parseMcpList, parseRecords, buildInventory, buildSpecs, SCAN_SCRIPT } from "../mods/dg-skills/scan.js";

const row = (name, scope, label = "", extra = {}) => ({ name, scope, label, ...extra });

test("rowRank: local/project first, personal global (incl. Shared) next, plugin, builtin last", () => {
  assert.equal(rowRank(row("a", "project")), 0);
  assert.equal(rowRank(row("a", "local")), 0);
  assert.equal(rowRank(row("a", "global")), 1);
  assert.equal(rowRank(row("a", "global", "")), 1);
  assert.equal(rowRank(row("a", "global", "builtin")), 3);
  assert.equal(rowRank(row("a", "plugin", "claude-mem")), 2);
  assert.equal(rowRank(row("a", "plugin", "builtin")), 3);
});

test("sortRows: rank, then case-insensitive name, then label; stable; does not mutate", () => {
  const input = [
    row("zeta", "global", "builtin"),
    row("Beta", "global"),
    row("alpha", "plugin", "p"),
    row("shared-one", "global"),
    row("apple", "project"),
    row("Apple", "global"),
    row("b", "plugin", "x"),
    row("b", "plugin", "a"),
  ];
  const before = input.slice();
  const out = sortRows(input);
  assert.deepEqual(input, before, "input not mutated");
  assert.deepEqual(out.map((r) => `${r.scope}:${r.label}:${r.name}`), [
    "project::apple",
    "global::Apple",
    "global::Beta",
    "global::shared-one",
    "plugin:p:alpha",
    "plugin:a:b",
    "plugin:x:b",
    "global:builtin:zeta",
  ]);
});

test("sortRows: equal names keep input order (stable)", () => {
  const a = row("same", "global", "", { id: 1 });
  const b = row("same", "global", "", { id: 2 });
  const c = row("same", "global", "", { id: 3 });
  assert.deepEqual(sortRows([a, b, c]).map((r) => r.id), [1, 2, 3]);
  assert.deepEqual(sortRows([c, a, b]).map((r) => r.id), [3, 1, 2]);
});

test("sortRows: tolerates missing name/label", () => {
  assert.deepEqual(sortRows([{ scope: "global" }, row("a", "global")]).map((r) => r.name ?? null), [null, "a"]);
});

test("SCOPE_CHIPS lists All, Project, Global, Plugin, Builtin in order", () => {
  assert.deepEqual(SCOPE_CHIPS.map((c) => c.title), ["All", "Project", "Global", "Plugin", "Builtin"]);
});

test("scopeMatches: all, project (incl. local), global (not builtin), plugin, builtin", () => {
  const proj = row("p", "project");
  const loc = row("l", "local");
  const glo = row("g", "global");
  const shared = row("s", "global", "");
  const bi = row("b", "global", "builtin");
  const plug = row("x", "plugin", "claude-mem");
  assert.equal(scopeMatches(bi, "all"), true);
  assert.equal(scopeMatches(proj, "project"), true);
  assert.equal(scopeMatches(loc, "project"), true);
  assert.equal(scopeMatches(glo, "project"), false);
  assert.equal(scopeMatches(glo, "global"), true);
  assert.equal(scopeMatches(shared, "global"), true);
  assert.equal(scopeMatches(bi, "global"), false, "builtin excluded from global");
  assert.equal(scopeMatches(plug, "global"), false);
  assert.equal(scopeMatches(plug, "plugin"), true);
  assert.equal(scopeMatches(bi, "builtin"), true);
  assert.equal(scopeMatches(glo, "builtin"), false);
  assert.equal(scopeMatches(plug, "builtin"), false);
  assert.equal(scopeMatches(glo, "nope"), false);
});

test("parseMcpList: statuses incl. disabled for this project", () => {
  const out = parseMcpList([
    "Checking MCP server health...",
    "claude.ai Gmail: https://gmail.mcp.claude.com/mcp - ✓ Connected",
    "claude.ai Drive: https://drive.mcp.claude.com/mcp?x=1 - ! Needs authentication",
    "claude.ai Slack: https://slack.mcp.claude.com/mcp - ✗ Failed to connect",
    "claude.ai Notion: https://notion.mcp.claude.com/mcp - ⊘ Disabled for this project",
    "claude.ai Old: https://old.example.com/mcp - ✗ Disconnected",
  ].join("\n"));
  assert.deepEqual(out.map((s) => [s.name, s.status]), [
    ["Gmail", "connected"],
    ["Drive", "auth"],
    ["Slack", "failed"],
    ["Notion", "disabled"],
    ["Old", "failed"],
  ]);
  assert.equal(out[0].url, "https://gmail.mcp.claude.com/mcp");
});

test("parseMcpList: disabled line without the glyph, and empty input", () => {
  assert.equal(parseMcpList("claude.ai X: https://x.test/mcp - Disabled for this project")[0].status, "disabled");
  assert.deepEqual(parseMcpList(""), []);
  assert.deepEqual(parseMcpList(undefined), []);
});

test("sortRows: inside each group pinned, then scheduled, then others, each A-Z; groups keep their order", () => {
  const state = { Zp: "pinned", Ap2: "pinned", Ms: "scheduled", Pz: "pinned", Bs: "scheduled" };
  const input = [
    row("alpha", "global"), row("Zp", "global"), row("Ms", "global"), row("Ap2", "global"), row("Bs", "global"),
    row("plug", "plugin", "p"), row("Pz", "plugin", "p"),
    row("proj", "project"), row("Pz", "project"),
    row("bi", "global", "builtin"), row("Zp", "global", "builtin"),
  ];
  // same name in two groups: key by scope too
  const stateOf = (r) => (r.name === "Pz" ? (r.scope === "plugin" ? "pinned" : undefined) : state[r.name]);
  const out = sortRows(input, stateOf).map((r) => `${r.scope}:${r.label}:${r.name}`);
  assert.deepEqual(out, [
    "project::proj", "project::Pz",
    "global::Ap2", "global::Zp", "global::Bs", "global::Ms", "global::alpha",
    "plugin:p:Pz", "plugin:p:plug",
    "global:builtin:Zp", "global:builtin:bi",
  ]);
});

test("sortRows: without a lookup, or rows without an entry, count as other", () => {
  assert.deepEqual(sortRows([row("b", "global"), row("a", "global")]).map((r) => r.name), ["a", "b"]);
  assert.deepEqual(sortRows([row("b", "global"), row("a", "global")], () => null).map((r) => r.name), ["a", "b"]);
});

const nul = (...f) => f.join("\0") + "\0";
const skillRec = (tool, scope, dir, name) => nul("S", tool, scope, "", dir, "", `---\nname: ${name}\ndescription: d\n---`);
const tRec = (tool, scope, path) => nul("T", tool, scope, path);
const mcpRec = (tool, path, json) => nul("F", "mcp-json", tool, "global", "settings.json", path, JSON.stringify(json));
const tmom = nul(
  "T", "claude", "global", "/h/.claude/skills") + skillRec("claude", "global", "/h/.claude/skills/c1", "c1")
  + tRec("agy", "global", "/h/.gemini/skills") + skillRec("agy", "global", "/h/.gemini/skills/g1", "g1")
  + nul("T", "agy", "global", "/h/.gemini/antigravity-cli/builtin/skills") + nul("S", "agy", "global", "builtin", "/h/.gemini/antigravity-cli/builtin/skills/b1", "", "---\nname: b1\ndescription: d\n---")
  + tRec("shared", "global", "/h/.agents/skills") + skillRec("shared", "global", "/h/.agents/skills/s1", "s1");
const codexPart = tRec("codex", "global", "/h/.codex/skills") + skillRec("codex", "global", "/h/.codex/skills/browser-harness", "browser-harness")
  + nul("T", "codex", "global", "/h/.codex/config.toml") + nul("F", "mcp-toml", "codex", "global", "config.toml", "/h/.codex/config.toml", "[mcp_servers.x]\ncommand = \"x\"");

test("buildInventory: no codex T record => no codex rows, servers or chip; claude, agy, builtin and shared unaffected", () => {
  const inv = buildInventory(parseRecords(tmom + skillRec("codex", "global", "/h/.codex/skills/browser-harness", "browser-harness")), "/p");
  assert.deepEqual(inv.tools.map((t) => t.id), ["claude", "agy", "shared"]);
  assert.deepEqual(inv.skills.map((s) => s.name).sort(), ["b1", "c1", "g1", "s1"]);
  assert.equal(inv.skills.some((s) => s.tools.has("codex")), false);
  assert.deepEqual(inv.mcps, []);
  assert.equal(inv.skills.find((s) => s.name === "b1").label, "builtin");
});

test("buildInventory: project-scoped skills of an absent tool are not listed either", () => {
  const rec = skillRec("codex", "project", "/p/.codex/skills/x", "x") + skillRec("gemini", "project", "/p/.gemini/skills/y", "y") + tRec("gemini", "project", "/p/.gemini/skills");
  const inv = buildInventory(parseRecords(rec), "/p");
  assert.deepEqual(inv.skills.map((s) => s.name), ["y"]);
  assert.deepEqual(inv.tools.map((t) => t.id), ["gemini"]);
});

test("buildInventory: with the codex T record present, codex skills, MCP servers and chip appear", () => {
  const inv = buildInventory(parseRecords(tmom + codexPart), "/p");
  assert.deepEqual(inv.tools.map((t) => t.id), ["claude", "agy", "codex", "shared"]);
  assert.ok(inv.skills.some((s) => s.name === "browser-harness" && s.tools.has("codex")));
  assert.deepEqual(inv.mcps.map((m) => m.name), ["x"]);
});

test("buildInventory: plugin records from the second scan are gated the same way (claude only)", () => {
  const plug = nul("T", "claude", "plugin", "/pl/skills") + nul("S", "claude", "plugin", "pl", "/pl/skills/k", "", "---\nname: k\ndescription: d\n---");
  assert.deepEqual(buildInventory(parseRecords(tmom), "/p", parseRecords(plug)).skills.map((s) => s.name).includes("k"), true);
  const noT = parseRecords(plug).filter((r) => r.t !== "T");
  assert.deepEqual(buildInventory([], "/p", noT).skills, [], "no T record, no rows");
});

test("SCAN_SCRIPT: presence is command -v or ~/.local/bin, shared always allowed", () => {
  assert.match(SCAN_SCRIPT, /command -v "\$1"/);
  assert.match(SCAN_SCRIPT, /\$HOME\/\.local\/bin\/\$1/);
  assert.match(SCAN_SCRIPT, /shared\) ;;/);
  assert.ok(buildSpecs("/p").every((s) => ["claude", "agy", "codex", "gemini", "shared"].includes(s.tool)));
});

test("MCP args: separate-arg secrets, KEY=VAL and bearer headers are redacted; CRLF frontmatter parses", async () => {
  const { describeServer, parseFrontmatter } = await import("../mods/dg-skills/scan.js");
  const t = describeServer("x", { command: "npx", args: ["srv", "--api-key", "hunter2hunter2", "-e", "API_TOKEN=abc123secret", "--header", "Authorization: Bearer abcdef"] }).target;
  for (const leak of ["hunter2hunter2", "abc123secret", "abcdef"]) assert.ok(!t.includes(leak), leak);
  assert.deepEqual(parseFrontmatter("---\r\nname: my-skill\r\ndescription: does things\r\n---\r\nbody", "f"), { name: "my-skill", description: "does things" });
});

test("parseCodexToml: stdio and http servers, env keys without values, unrelated sections ignored", async () => {
  const { parseCodexToml } = await import("../mods/dg-skills/scan.js");
  const r = parseCodexToml('[mcp_servers.foo]\ncommand = "npx"\nargs = ["-y", "pkg"]\n[mcp_servers.foo.env]\nTOKEN = "s3cr3t"\n[other]\nx = 1\n[mcp_servers."bar baz"]\nurl = "http://h"\n');
  assert.deepEqual(r.map((s) => [s.name, s.transport, s.target, s.envKeys]), [["foo", "stdio", "npx -y pkg", ["TOKEN"]], ["bar baz", "http", "http://h", []]]);
  assert.ok(!JSON.stringify(r).includes("s3cr3t"));
});

test("parseCodexToml: trailing comments after headers and values", async () => {
  const { parseCodexToml } = await import("../mods/dg-skills/scan.js");
  const r = parseCodexToml('[mcp_servers.a] # my server\ncommand = "x" # c\nargs = ["#not", "y"]\n');
  assert.deepEqual(r.map((s) => [s.name, s.target]), [["a", "x #not y"]]);
});
