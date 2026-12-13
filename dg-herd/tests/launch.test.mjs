import test from "node:test";
import assert from "node:assert/strict";
import { norm, readChatEnabled, launchSpec, modelArgs } from "../mods/dg-herd/launch.js";

const claude = { key: "claude", name: "Claude Code", run: ["claude"] };
const codex = { key: "codex", name: "Codex", run: ["codex"] };
const base = { agentKey: "claude", agent: claude, modelId: null, prompt: "", spaceId: "s1", folder: "/p", otherFolder: null, sel: null, stateText: '{"enabled": false}' };

test("norm maps the aliases and leaves the rest", () => {
  assert.equal(norm("claude-code"), "claude");
  assert.equal(norm("antigravity"), "agy");
  assert.equal(norm("codex"), "codex");
});

test("readChatEnabled", () => {
  for (const t of [null, "{", "{}", '{"enabled": true}', '{"enabled": "no"}']) assert.equal(readChatEnabled(t), true, String(t));
  assert.equal(readChatEnabled('{"enabled": false}'), false);
});

test("TUI with a prompt and the default model", () => {
  const [cmd, a] = launchSpec({ ...base, prompt: "  fix it " });
  assert.equal(cmd, "tab.new");
  assert.deepEqual(a, { name: "Claude Code", space: "s1", argv: ["claude"], task: "fix it" });
  assert.ok(!a.argv.includes("--model"));
});

test("claude with Opus adds --model and the label", () => {
  const [, a] = launchSpec({ ...base, modelId: "claude-opus-5-5" });
  assert.deepEqual(a.argv.slice(-2), ["--model", "claude-opus-5-5"]);
  assert.match(a.name, /· Opus 5\.5$/);
});

test("chat mode on", () => {
  const [cmd, a] = launchSpec({ ...base, stateText: '{"enabled": true}', modelId: "claude-opus-5-5", prompt: "x" });
  assert.equal(cmd, "tab.new");
  assert.equal(a.mod, "chat");
  assert.equal(a.name, "claude");
  assert.equal(a.space, "s1");
  assert.match(a.props.chat, /^c-[0-9a-f]{8}$/);
  assert.equal(a.props.provider, "claude");
  assert.equal(a.props.cwd, "/p");
  assert.equal(a.argv, undefined);
  assert.equal(a.task, undefined);
});

test("chat off on a remote machine, null stateText counts as on", () => {
  const [, remote] = launchSpec({ ...base, stateText: null, sel: "vps" });
  assert.equal(remote.mod, undefined);
  assert.deepEqual(remote.argv, ["claude"]);
  const [, local] = launchSpec({ ...base, stateText: null });
  assert.equal(local.mod, "chat");
});

test("aliased keys act as claude and agy", () => {
  const [, a] = launchSpec({ ...base, agentKey: "claude-code", stateText: null });
  assert.equal(a.props.provider, "claude");
  const [, b] = launchSpec({ ...base, agentKey: "antigravity", agent: { key: "agy", name: "Antigravity", run: ["agy"] }, stateText: null });
  assert.equal(b.props.provider, "agy");
  assert.equal(b.name, "agy");
});

test("pi is never a chat", () => {
  const [, a] = launchSpec({ ...base, agentKey: "pi", agent: { key: "pi", name: "Pi", run: ["pi"] }, stateText: null });
  assert.equal(a.mod, undefined);
  assert.deepEqual(a.argv, ["pi"]);
});

test("other folder opens a new space", () => {
  const [cmd, a] = launchSpec({ ...base, spaceId: "", otherFolder: "/x/y", sel: "vps", prompt: "go" });
  assert.equal(cmd, "space.new");
  assert.deepEqual(a, { folder: "/x/y", machine: "vps", argv: ["claude"], task: "go" });
  const [, b] = launchSpec({ ...base, otherFolder: "/z", stateText: null });
  assert.equal(b.machine, "");
  assert.equal(b.mod, undefined);
});

test("codex with a model id gives no flag; empty prompt gives no task", () => {
  const [, a] = launchSpec({ ...base, agentKey: "codex", agent: codex, modelId: "claude-opus-5-5" });
  assert.deepEqual(a, { name: "Codex", space: "s1", argv: ["codex"] });
  assert.deepEqual(modelArgs("codex", "x"), []);
});
