import { test } from "node:test";
import assert from "node:assert/strict";
import { serverChoices, lettersOf, pendingOf, othersPending, pickValue, followFocus } from "../mods/dg-nav/servers.js";

const MACHINES = [
  { name: null, layout: "ready" },
  { name: "vps", layout: "ready" },
  { name: "box", layout: "unavailable" },
];
const SPACES = [
  { id: "1", machine: null },
  { id: "vps/2", machine: "vps" },
  { id: "vps/3", machine: "vps" },
  { id: "lab/4", machine: "lab" },
];

test("serverChoices: this computer first, then machines and space machines, unique and sorted", () => {
  const c = serverChoices(MACHINES, SPACES);
  assert.deepEqual(c.map((x) => x.name), ["", "box", "lab", "vps"]);
  assert.equal(c[0].label, "This computer");
  assert.equal(c[3].label, "vps");
  assert.deepEqual(c.map((x) => x.projects), [1, 0, 1, 2]);
});

test("serverChoices: offline from layout unavailable; a machine known only from a space is online", () => {
  const c = serverChoices(MACHINES, SPACES);
  const online = Object.fromEntries(c.map((x) => [x.name, x.online]));
  assert.deepEqual(online, { "": true, box: false, lab: true, vps: true });
});

test("serverChoices: nothing known is this computer alone", () => {
  assert.deepEqual(serverChoices([], []).map((x) => x.name), [""]);
  assert.deepEqual(serverChoices(undefined, null).map((x) => x.name), [""]);
});

test("lettersOf: PC for this computer, else the first two letters, upper case", () => {
  assert.equal(lettersOf(""), "PC");
  assert.equal(lettersOf(null), "PC");
  assert.equal(lettersOf("vps"), "VP");
  assert.equal(lettersOf("my-box"), "MY");
  assert.equal(lettersOf("a.b"), "AB");
  assert.equal(serverChoices(MACHINES, SPACES)[0].letters, "PC");
});

test("pendingOf and othersPending: one machine's count; every other machine's sum", () => {
  const map = { "": 2, vps: 3, lab: 1 };
  assert.equal(pendingOf(map, ""), 2);
  assert.equal(pendingOf(map, null), 2);
  assert.equal(pendingOf(map, "vps"), 3);
  assert.equal(pendingOf(map, "box"), 0);
  assert.equal(pendingOf(undefined, "vps"), 0);
  assert.equal(othersPending(map, "vps"), 3);
  assert.equal(othersPending(map, ""), 4);
  assert.equal(othersPending(map, null), 4);
  assert.equal(othersPending(undefined, null), 0);
  assert.equal(othersPending({ "": -1, vps: "x" }, null), 0);
});

test("pickValue: the name with 2+ choices; null for offline, unknown and a single choice", () => {
  const c = serverChoices(MACHINES, SPACES);
  assert.equal(pickValue(c, "vps"), "vps");
  assert.equal(pickValue(c, ""), "");
  assert.equal(pickValue(c, "box"), null);
  assert.equal(pickValue(c, "nosuch"), null);
  const single = serverChoices([{ name: null, layout: "ready" }], [{ id: "1", machine: null }]);
  assert.equal(single.length, 1);
  assert.equal(pickValue(single, ""), null);
});

test("followFocus: the active machine when it changed and there are 2+ choices, else undefined", () => {
  const c = serverChoices(MACHINES, SPACES);
  assert.equal(followFocus(c, "", "vps"), "vps");
  assert.equal(followFocus(c, "vps", ""), "");
  assert.equal(followFocus(c, undefined, ""), "");
  // Unchanged: nothing written, so a machine picked with no space on it stays selected.
  assert.equal(followFocus(c, "", ""), undefined);
  assert.equal(followFocus(c, "vps", "vps"), undefined);
  assert.equal(followFocus(serverChoices([], []), "", "vps"), undefined);
});

test("profile switcher: cycle and letters, no all", async () => {
  const { nextProfile, currentProfile, profileLetters, profileList, DEFAULT_PROFILES } = await import("../mods/dg-nav/servers.js");
  const ps = DEFAULT_PROFILES;
  assert.equal(currentProfile(ps, null), "personal");
  assert.equal(currentProfile(ps, "gone"), "personal");
  assert.equal(nextProfile(ps, null), "work");
  assert.equal(nextProfile(ps, "personal"), "work");
  assert.equal(nextProfile(ps, "work"), "personal");
  assert.equal(profileLetters(ps, "work"), "WO");
  assert.deepEqual(profileList({}, "server"), ps);
});
