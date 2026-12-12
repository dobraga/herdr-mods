import { test } from "node:test";
import assert from "node:assert/strict";
import { runsFromShared } from "../mods/dg-inbox/shared-runs.js";

const now = 1_000_000;
const fresh = { at: now - 5000, on: null, runs: [{ id: "r1" }], tasks: [{ id: "t1", folder: "/f" }] };

test("runsFromShared: fresh runs of the same machine are used", () => {
  const got = runsFromShared(fresh, null, now);
  assert.deepEqual(got.runs, [{ id: "r1" }]);
  assert.equal(got.taskFolder.get("t1"), "/f");
  assert.deepEqual([...got.taskIds], ["t1"]);
  assert.deepEqual(runsFromShared({ ...fresh, on: "box" }, "box", now).runs, [{ id: "r1" }]);
});

test("runsFromShared: stale, missing, broken or another machine gives null", () => {
  assert.equal(runsFromShared({ ...fresh, at: now - 45001 }, null, now), null);
  assert.equal(runsFromShared(undefined, null, now), null);
  assert.equal(runsFromShared({ at: now, on: null }, null, now), null);
  assert.equal(runsFromShared("nope", null, now), null);
  assert.equal(runsFromShared({ ...fresh, runs: "x" }, null, now), null);
  assert.equal(runsFromShared(fresh, "box", now), null);
});

test("runsFromShared: missing tasks gives an empty folder map", () => {
  const got = runsFromShared({ at: now, on: null, runs: [] }, null, now);
  assert.equal(got.taskFolder.size, 0);
  assert.equal(got.taskIds, null); // unknown task list: no waiting run is hidden as an orphan
});

test("runsFromShared: keeps the first 100 runs", () => {
  const runs = Array.from({ length: 150 }, (_, i) => ({ id: `r${i}` }));
  assert.equal(runsFromShared({ at: now, on: null, runs }, null, now).runs.length, 100);
});
