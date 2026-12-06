import { test } from "node:test";
import assert from "node:assert/strict";
import { profileNameFor, TASKS_REL, tasksNote } from "../mods/dg-tasks/scope.js";

const sf = { "": { profiles: [{ id: "work", name: "Work" }] }, vps: { profiles: [{ id: "c", name: "Client" }] } };

test("this computer's list names the profile", () => assert.equal(profileNameFor(sf, null, "work"), "Work"));
test("a remote's own list wins", () => assert.equal(profileNameFor(sf, "vps", "c"), "Client"));
test("an unknown id is capitalised", () => assert.equal(profileNameFor(sf, null, "zed"), "Zed"));

test("TASKS_REL", () => assert.equal(TASKS_REL, ".config/herdr-app/data/tasks"));
test("tasksNote not installed on a machine", () => {
  const n = tasksNote("vps", "herdr-tasks is not installed there");
  assert.ok(n.includes("not installed on vps") && n.includes("./install.sh dg-tasks"));
});
test("tasksNote not installed locally", () => assert.ok(tasksNote(null, "spawn ENOENT").includes("herdr-tasks is not installed:")));
test("tasksNote unreachable", () => assert.ok(tasksNote("vps", "the machine is unreachable").startsWith("Cannot reach vps")));
test("tasksNote other", () => assert.equal(tasksNote(null, "other"), "other"));
