import { test } from "node:test";
import assert from "node:assert/strict";
import { pluginState, scopeChoices, defaultScope, mcpState, annotate, toggleClick, toggleExpired, pluginToggleArgs, parseToggleResult, toggleSuccessText, MCP_COPY, MCP_HINT } from "../mods/dg-skills/toggles.js";

const CWD = "/w/proj";
const F = (kind, scope, label, obj, tool = "claude") => ({ t: "F", kind, tool, scope, label, path: "/p", content: JSON.stringify(obj) });
const user = (o) => F("mcp-json", "global", "settings.json", o);
const proj = (o) => F("mcp-json", "project", "settings.json", o);
const local = (o) => F("mcp-json", "project", "settings.local.json", o);
const cj = (o) => F("claude-json", "global", "~/.claude.json", o);
const P = { name: "prism", marketplace: "mk", scope: "user" };

test("pluginState: precedence local > project > user, unset = enabled", () => {
  assert.deepEqual(pluginState([], CWD, P).values, { user: null, project: null, local: null });
  assert.equal(pluginState([], CWD, P).effective, true);
  const s = pluginState([user({ enabledPlugins: { "prism@mk": false } }), proj({ enabledPlugins: { "prism@mk": true } })], CWD, P);
  assert.deepEqual([s.winner, s.effective], ["project", true]);
  const s2 = pluginState([user({ enabledPlugins: { "prism@mk": true } }), local({ enabledPlugins: { "prism@mk": false } })], CWD, P);
  assert.deepEqual([s2.winner, s2.effective, s2.values.user], ["local", false, true]);
  assert.equal(pluginState([user({ enabledPlugins: { "other@mk": false } })], CWD, P).effective, true);
});

test("scopeChoices per install scope and default choice", () => {
  assert.deepEqual(scopeChoices(pluginState([], CWD, { ...P, scope: "user" })), ["user", "project", "local"]);
  assert.deepEqual(scopeChoices(pluginState([], CWD, { ...P, scope: "project" })), ["project", "local"]);
  assert.deepEqual(scopeChoices(pluginState([], CWD, { ...P, scope: "local" })), ["local"]);
  assert.equal(defaultScope(pluginState([], CWD, { ...P, scope: "project" })), "project");
  assert.equal(defaultScope(pluginState([user({ enabledPlugins: { "prism@mk": false } })], CWD, P)), "user");
  assert.equal(defaultScope(pluginState([local({ enabledPlugins: { "prism@mk": false } })], CWD, P)), "local");
});

test("mcpState: both disabled-name forms, rejected, config, plugin disabled", () => {
  const recs = [cj({ projects: { [CWD]: { disabledMcpServers: ["srv", "plugin:prism:psrv"], disabledMcpjsonServers: ["pj"] }, "/other": { disabledMcpServers: ["x"] } } })];
  assert.deepEqual(mcpState(recs, CWD, { name: "srv", scope: "global" }), { off: true, why: "disabled for this project (/mcp)" });
  assert.equal(mcpState(recs, CWD, { name: "psrv", scope: "plugin", label: "prism" }).why, "disabled for this project (/mcp)");
  assert.equal(mcpState(recs, CWD, { name: "srv", scope: "plugin", label: "prism" }).off, true);
  assert.equal(mcpState(recs, CWD, { name: "x", scope: "global" }).off, false);
  assert.equal(mcpState(recs, CWD, { name: "pj", scope: "project", label: ".mcp.json" }).why, "rejected (.mcp.json)");
  assert.equal(mcpState([local({ disabledMcpjsonServers: ["a"] })], CWD, { name: "a", scope: "project", label: ".mcp.json" }).why, "rejected (.mcp.json)");
  assert.equal(mcpState([], CWD, { name: "pj", scope: "global" }).off, false);
  assert.deepEqual(mcpState([], CWD, { name: "g", scope: "global", disabled: true }), { off: true, why: "disabled in config" });
  const off = [user({ enabledPlugins: { "prism@mk": false } })];
  assert.deepEqual(mcpState(off, CWD, { name: "psrv", scope: "plugin", label: "prism" }), { off: true, why: "plugin disabled" });
});

test("annotate: plugin state, plugin-off propagation, project-install choices, non-mutating", () => {
  const inv = {
    tools: [], skills: [{ name: "s", scope: "plugin", label: "prism" }, { name: "t", scope: "global", label: "" }],
    mcps: [{ name: "m", scope: "plugin", label: "prism" }, { name: "n", scope: "global", label: "" }],
    plugins: [{ name: "prism", marketplace: "mk", scope: "user" }, { name: "pj", marketplace: "mk", scope: "project" }],
  };
  const before = JSON.stringify(inv);
  const out = annotate(inv, [user({ enabledPlugins: { "prism@mk": false } }), proj({ enabledPlugins: { "pj@mk": true } })], CWD);
  assert.equal(JSON.stringify(inv), before);
  assert.equal(out.plugins[0].enabled, false);
  assert.deepEqual(out.plugins[0].choices, ["user", "project", "local"]);
  assert.deepEqual(out.plugins[1].choices, ["project", "local"]);
  assert.equal(out.plugins[1].defaultScope, "project");
  assert.equal(out.skills[0].pluginOff, true);
  assert.equal(out.skills[1].pluginOff, undefined);
  assert.equal(out.mcps[0].pluginOff, true);
  assert.deepEqual([out.mcps[0].off, out.mcps[0].why], [true, "plugin disabled"]);
  assert.equal(out.mcps[1].off, false);
});

test("toggleClick: open, scope, confirm, 8 s disarm", () => {
  const ev = { type: "open", id: "prism@mk", enable: false, choices: ["user", "project", "local"], scope: "project" };
  let r = toggleClick(null, ev, 1000);
  assert.equal(r.run, null);
  assert.equal(r.state.scope, "project");
  r = toggleClick(r.state, { type: "scope", scope: "local" }, 2000);
  assert.equal(r.state.scope, "local");
  assert.equal(toggleClick(r.state, { type: "scope", scope: "bogus" }, 3000).state.scope, "local");
  assert.deepEqual(toggleClick(r.state, { type: "confirm" }, 4000), { state: null, run: { id: "prism@mk", enable: false, scope: "local" } });
  assert.equal(toggleExpired(r.state, 2000 + 7999), false);
  assert.equal(toggleExpired(r.state, 2000 + 8000), true);
  assert.deepEqual(toggleClick(r.state, { type: "confirm" }, 2000 + 8000), { state: null, run: null });
  assert.equal(toggleClick(r.state, { type: "cancel" }, 3000).state, null);
  assert.equal(toggleClick(null, { type: "confirm" }).run, null);
  assert.equal(toggleClick(null, { ...ev, scope: "nope" }, 5).state.scope, "user");
});

test("pluginToggleArgs and texts", () => {
  assert.deepEqual(pluginToggleArgs("a@b", false, "local"), ["plugin", "disable", "a@b", "--scope", "local", "--json"]);
  assert.deepEqual(pluginToggleArgs("a@b", true, "user").slice(0, 2), ["plugin", "enable"]);
  assert.match(toggleSuccessText("prism@mk", false, "local"), /^Disabled prism \(scope: local\)\. .*\/reload-plugins/);
  assert.equal(MCP_COPY, "/mcp");
  assert.match(MCP_HINT, /use \/mcp in a Claude session/);
});

test("parseToggleResult: last JSON line, already_in_goal_state, failures", () => {
  assert.deepEqual(parseToggleResult('noise\n{"ok":false}\n{"ok":true}\n', 0, "p@m"), { ok: true, message: "" });
  assert.equal(parseToggleResult('{"ok":false,"failureCode":"already_in_goal_state","message":"x"}', 1, "p@m").ok, true);
  assert.deepEqual(parseToggleResult('{"ok":false,"message":"not found"}', 1, "p@m"), { ok: false, message: "p@m: not found" });
  assert.equal(parseToggleResult("", 2, "p@m", "\n boom\nmore").message, "p@m: boom");
  assert.equal(parseToggleResult("", 3, "p@m").message, "p@m: exit 3");
  assert.equal(parseToggleResult("not json", 1, "p@m").ok, false);
});

test("parseToggleResult: the real CLI shape uses outcome, not ok", () => {
  const okLine = '{"command":"enable","outcome":"ok","plugin":"prism@prism","pluginId":"prism@prism","scope":"local","message":"Successfully enabled plugin: prism (scope: local)"}';
  assert.deepEqual(parseToggleResult(okLine, 0, "prism@prism"), { ok: true, message: "" });
  assert.equal(parseToggleResult('{"command":"enable","outcome":"failed","failureCode":"already_in_goal_state","alreadyInGoalState":true,"message":"already enabled"}', 1, "p@m").ok, true);
  assert.deepEqual(parseToggleResult('{"command":"disable","outcome":"failed","message":"installed at project scope, not user"}', 1, "p@m"), { ok: false, message: "p@m: installed at project scope, not user" });
});

test("garbage input never throws", () => {
  const junk = [undefined, null, 0, "x", [], {}, [null, 5, "z"], { t: "F", kind: "mcp-json", content: "{bad" }, { t: "F", kind: "claude-json", content: "[1" }];
  for (const j of junk) {
    assert.doesNotThrow(() => {
      pluginState(j, j, j); scopeChoices(j); defaultScope(j); mcpState(j, j, j); annotate(j, j, j);
      toggleClick(j, j, j); toggleExpired(j, j); pluginToggleArgs(j, j, j); parseToggleResult(j, j, j, j); toggleSuccessText(j, j, j);
    });
  }
  assert.equal(annotate(null, null, null).plugins.length, 0);
  assert.equal(pluginState([{ t: "F", kind: "mcp-json", tool: "claude", scope: "global", label: "settings.json", content: "{bad" }], CWD, P).effective, true);
});
