import { test } from "node:test";
import assert from "node:assert/strict";
import { TOP, MID, BOTTOM, layout, passing } from "../mods/dg-changes/lanes.js";

const c = (sha, ...parents) => ({ sha, parents });

test("linear history is one lane", () => {
  const { rows, width } = layout([c("c", "b"), c("b", "a"), c("a")]);
  assert.equal(width, 1);
  assert.deepEqual(rows.map((r) => r.lane), [0, 0, 0]);
  assert.equal(new Set(rows.map((r) => r.color)).size, 1);
});

test("a merge opens a second lane and closes it at the shared parent", () => {
  const { rows, width } = layout([c("m", "b", "x"), c("x", "a"), c("b", "a"), c("a")]);
  assert.equal(width, 2);
  assert.equal(rows[0].lines.some((l) => l[0] === 0 && l[2] === 1 && l[3] === BOTTOM), true);
  assert.equal(rows[1].lane, 1);
  assert.equal(rows[2].lane, 0);
  // x's lane ends at a (a sits in lane 0): line from lane 1 into lane 0
  const last = rows[3];
  assert.equal(last.lane, 0);
  assert.equal(last.lines.some((l) => l[0] === 1 && l[1] === TOP && l[2] === 0 && l[3] === MID), true);
  assert.deepEqual(passing(last), []);
});

test("octopus merge uses three lanes", () => {
  const { rows, width } = layout([c("m", "a", "b", "d"), c("a"), c("b"), c("d")]);
  assert.equal(width, 3);
  assert.deepEqual(passing(rows[0]).map((p) => p.lane).sort(), [0, 1, 2]);
});

test("a missing parent leaves a line ending at BOTTOM", () => {
  const { rows } = layout([c("b", "gone"), c("a")]);
  assert.equal(rows[0].lines.some((l) => l[3] === BOTTOM && l[2] === 0), true);
});

test("a loose WORK commit gives loose=1 lines down to HEAD", () => {
  const { rows } = layout([{ sha: "work", parents: ["h"], loose: true }, c("h", "p"), c("p")]);
  assert.equal(rows[0].lines.every((l) => l[5] === 1), true);
  assert.equal(rows[1].lines.some((l) => l[1] === TOP && l[5] === 1), true);
  assert.equal(rows[2].lines.every((l) => l[5] === 0), true);
});

test("passing dedupes by lane and excludes lanes that end at the row", () => {
  const row = { lines: [
    [0, TOP, 0, BOTTOM, 3, 0],
    [0, MID, 0, BOTTOM, 3, 0],
    [1, TOP, 0, MID, 4, 0],
    [2, TOP, 2, BOTTOM, 5, 0],
  ] };
  assert.deepEqual(passing(row), [{ lane: 0, color: 3 }, { lane: 2, color: 5 }]);
});
