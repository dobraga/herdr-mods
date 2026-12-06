import { test } from "node:test";
import assert from "node:assert/strict";
import { profileNameFor } from "../mods/dg-tasks/scope.js";

const sf = { "": { profiles: [{ id: "work", name: "Work" }] }, vps: { profiles: [{ id: "c", name: "Client" }] } };

test("this computer's list names the profile", () => assert.equal(profileNameFor(sf, null, "work"), "Work"));
test("a remote's own list wins", () => assert.equal(profileNameFor(sf, "vps", "c"), "Client"));
test("an unknown id is capitalised", () => assert.equal(profileNameFor(sf, null, "zed"), "Zed"));
