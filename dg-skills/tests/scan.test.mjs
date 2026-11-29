import { test } from "node:test";
import assert from "node:assert/strict";
import { rowRank, sortRows, scopeMatches, SCOPE_CHIPS, parseMcpList } from "../mods/dg-skills/scan.js";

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
