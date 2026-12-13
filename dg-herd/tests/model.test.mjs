import { test } from "node:test";
import assert from "node:assert/strict";
import { URGENCY, STATE_LABEL, agentMachine, projectsOf, blockedByMachine, ageOf, rowLine, machineLabel, headerOf } from "../mods/dg-herd/model.js";

const NOW = 1_700_000_000_000;
const MIN = 60_000;

const spaces = [
  { id: "s1", name: "api", folder: "/w/api", machine: null, branch: "feat/a" },
  { id: "s2", name: "web", folder: "/w/web", machine: null, branch: "main" },
  { id: "s3", name: "empty", folder: "/w/empty", machine: null, branch: null },
  { id: "vps/s4", name: "infra", folder: "/srv/infra", machine: "vps", branch: null },
];
const agents = [
  { address: "t1", space: "s1", status: "idle", since: NOW - 1 * MIN },
  { address: "t2", space: "s1", status: "working", since: NOW - 5 * MIN },
  { address: "t3", space: "s2", status: "blocked", since: NOW - 9 * MIN },
  { address: "t4", space: "s2", status: "working", since: NOW - 2 * MIN },
  { address: "vps/t5", space: "vps/s4", status: "blocked", since: NOW - 3 * MIN },
];

test("projectsOf: rows ordered by the lead's urgency, agents most urgent first; a space with no agent last", () => {
  const rows = projectsOf(spaces, agents, null);
  assert.deepEqual(rows.map((r) => r.space), ["vps/s4", "s2", "s1", "s3"], "blocked leads by newest since, then working, then no agent");
  const web = rows.find((r) => r.space === "s2");
  assert.deepEqual(web.agents.map((a) => a.address), ["t3", "t4"]);
  assert.equal(web.lead.address, "t3");
  const api = rows.find((r) => r.space === "s1");
  assert.deepEqual(api.agents.map((a) => a.address), ["t2", "t1"], "working before idle");
  const empty = rows[rows.length - 1];
  assert.deepEqual(empty, { space: "s3", name: "empty", folder: "/w/empty", machine: "", branch: null, agents: [], lead: null });
});

test("projectsOf: within a state the newest since comes first, for agents and for rows", () => {
  const two = [
    { address: "a", space: "s1", status: "working", since: NOW - 10 * MIN },
    { address: "b", space: "s1", status: "working", since: NOW - 1 * MIN },
    { address: "c", space: "s2", status: "working", since: NOW - 4 * MIN },
  ];
  const rows = projectsOf(spaces, two, null);
  assert.deepEqual(rows.find((r) => r.space === "s1").agents.map((a) => a.address), ["b", "a"]);
  assert.deepEqual(rows.map((r) => r.space), ["s1", "s2", "s3", "vps/s4"], "s1's lead is newer than s2's; empty spaces keep their order");
});

test("projectsOf: sel \"vps\" keeps only vps/ agents and spaces; sel \"\" keeps this computer's", () => {
  const vps = projectsOf(spaces, agents, "vps");
  assert.deepEqual(vps.map((r) => r.space), ["vps/s4"]);
  assert.deepEqual(vps[0].agents.map((a) => a.address), ["vps/t5"]);
  assert.equal(vps[0].machine, "vps");
  const local = projectsOf(spaces, agents, "");
  assert.deepEqual(local.map((r) => r.space), ["s2", "s1", "s3"]);
  assert.ok(local.every((r) => r.agents.every((a) => !a.address.includes("/"))));
  assert.deepEqual(projectsOf(undefined, undefined, null), []);
});

test("blockedByMachine: blocked agents counted per address prefix", () => {
  const list = [...agents, { address: "vps/t6", status: "blocked" }, { address: "box/t1", status: "done" }, { address: "t9", status: "blocked" }];
  assert.deepEqual(blockedByMachine(list), { "": 2, vps: 2 });
  assert.deepEqual(blockedByMachine([]), {});
  assert.deepEqual(blockedByMachine(null), {});
});

test("agentMachine: the address prefix, else this computer", () => {
  assert.equal(agentMachine("vps/t7"), "vps");
  assert.equal(agentMachine("t7"), "");
  assert.equal(agentMachine(undefined), "");
});

test("ageOf: now, minutes, hours, days; a null since is empty", () => {
  assert.equal(ageOf(NOW - 30_000, NOW), "now");
  assert.equal(ageOf(NOW + 5000, NOW), "now", "a future since is now");
  assert.equal(ageOf(NOW - 5 * MIN, NOW), "5m");
  assert.equal(ageOf(NOW - 59 * MIN, NOW), "59m");
  assert.equal(ageOf(NOW - 125 * MIN, NOW), "2h");
  assert.equal(ageOf(NOW - 3 * 1440 * MIN, NOW), "3d");
  assert.equal(ageOf(null, NOW), "");
  assert.equal(ageOf(undefined, NOW), "");
});

test("rowLine: idle, the chat answer, the screen line, the state label", () => {
  const chat = { messages: [{ role: "agent", text: "  First line\nsecond" }, { role: "you", text: "ok" }] };
  assert.equal(rowLine({ status: "idle" }, { chat, line: "x" }), "idle");
  assert.equal(rowLine({ status: "done" }, { chat, line: "x" }), "First line");
  assert.equal(rowLine({ status: "working" }, { chat: { messages: [] }, line: "✻ Thinking" }), "✻ Thinking");
  assert.equal(rowLine({ status: "blocked" }, undefined), STATE_LABEL.blocked);
  assert.equal(rowLine({ status: "working" }, {}), "Working");
  assert.equal(rowLine(null, {}), "No agent");
});

test("machineLabel: empty or null is this computer", () => {
  assert.equal(machineLabel(""), "This PC");
  assert.equal(machineLabel(null), "This PC");
  assert.equal(machineLabel("vps"), "vps");
});

test("headerOf: an agent with a PR", () => {
  const agent = { address: "t3", status: "blocked", since: NOW - 7 * MIN, tab_name: "fix login", program: { icon: "icons/claude.svg", tint: true, name: "Claude Code" } };
  const h = headerOf({ agent, space: spaces[0], pane: { branch: "feat/login" }, pr: { number: 42 }, now: NOW });
  assert.deepEqual(h, { icon: "icons/claude.svg", tint: true, status: "blocked", title: "api", subtitle: "fix login", meta: ["Blocked", "7m", "feat/login", "PR #42", "This PC"] });
});

test("headerOf: no PR, no tab name, a remote space; and no agent", () => {
  const agent = { address: "vps/t5", status: "working", since: NOW - 2 * 60 * MIN, tab_name: "", program: { icon: "icons/codex.png", tint: false, name: "Codex" } };
  const h = headerOf({ agent, space: spaces[3], pane: null, pr: null, now: NOW });
  assert.deepEqual(h, { icon: "icons/codex.png", tint: false, status: "working", title: "infra", subtitle: "Codex", meta: ["Working", "2h", "vps"] });
  assert.deepEqual(headerOf({ agent: null, space: spaces[1], now: NOW }), { icon: null, tint: false, status: null, title: "web", subtitle: "No agent in this tab", meta: [] });
});

test("URGENCY and STATE_LABEL keep the dashboard's order and words", () => {
  assert.deepEqual(URGENCY, ["blocked", "done", "working", "idle"]);
  assert.deepEqual(STATE_LABEL, { blocked: "Blocked", done: "Waiting", working: "Working", idle: "Idle" });
});

test("letterTile: initials of two words, else two letters, stable colour slot", async () => {
  const { letterTile } = await import("../mods/dg-herd/model.js");
  assert.equal(letterTile("herdr-mods").letters, "HM");
  assert.equal(letterTile("dotfiles").letters, "DO");
  assert.equal(letterTile("").letters, "?");
  assert.equal(letterTile("dotfiles").slot, letterTile("dotfiles").slot);
  assert.ok(letterTile("x").slot >= 0 && letterTile("x").slot < 6);
});

test("closedFolders: saved folders with a path and no open space", async () => {
  const { closedFolders } = await import("../mods/dg-herd/model.js");
  const entry = { list: [{ id: "a", name: "health", path: "~/src/health-cockpit", profile: "work" }, { id: "b", name: "docs", path: "~/docs/", profile: "work" }, { id: "c", name: "x", path: "~/src/x", profile: "personal" }, { id: "d", name: "nopath" }], of: { s1: "a" } };
  const spaces = [{ id: "server/s1", machine: "server", folder: "/home/u/src/health-cockpit" }];
  assert.deepEqual(closedFolders(spaces, entry, null).map((f) => f.id), ["b", "c"]);
  assert.deepEqual(closedFolders(spaces, entry, "work").map((f) => f.id), ["b"]);
  assert.deepEqual(closedFolders([], null, null), []);
});

test("profileOfSpace: folder profile, else the space's own", async () => {
  const { profileOfSpace } = await import("../mods/dg-herd/model.js");
  const entry = { list: [{ id: "f", profile: "work" }], of: { s1: "f" }, spaceProfiles: { s2: "personal" } };
  assert.equal(profileOfSpace(entry, { id: "server/s1", machine: "server" }), "work");
  assert.equal(profileOfSpace(entry, { id: "s2" }), "personal");
  assert.equal(profileOfSpace(entry, { id: "s3" }), "personal"); // no profile: the first one
});
