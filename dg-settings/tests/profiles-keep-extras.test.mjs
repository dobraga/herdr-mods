import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeSpaceFolders } from "../mods/dg-settings/machine.js";

const disk = {
  list: [{ id: "f1", name: "F", profile: "work", section: "s1" }, { id: "f2", name: "G", profile: null }],
  of: { sp1: "f1" },
  spaceProfiles: { sp1: "work", sp2: "personal" },
  pinnedSpaces: ["sp1"],
  sections: [{ id: "s1", name: "Clients", folded: false }],
  futureKey: { a: 1 },
};

test("saving profiles keeps pins, sections, a folder's section and unknown keys", () => {
  const out = mergeSpaceFolders(disk, null, [{ id: "p", name: "P" }], null, 5);
  assert.deepEqual(out.pinnedSpaces, ["sp1"]);
  assert.deepEqual(out.sections, disk.sections);
  assert.equal(out.list[0].section, "s1");
  assert.deepEqual(out.futureKey, { a: 1 });
  assert.deepEqual(out.profiles, [{ id: "p", name: "P" }]);
  assert.equal(out.at, 5);
});

test("deleting a profile clears it from folders and spaces but keeps the extras", () => {
  const out = mergeSpaceFolders(disk, null, [], "work", 5);
  assert.equal(out.list[0].profile, null);
  assert.equal(out.list[0].section, "s1");
  assert.deepEqual(out.spaceProfiles, { sp2: "personal" });
  assert.deepEqual(out.pinnedSpaces, ["sp1"]);
});

test("a shared copy without extras does not erase the ones on disk", () => {
  const shared = { list: disk.list, of: disk.of, spaceProfiles: disk.spaceProfiles };
  assert.deepEqual(mergeSpaceFolders(disk, shared, [], null, 5).sections, disk.sections);
});

test("a file without extras is written as before", () => {
  const out = mergeSpaceFolders(null, { list: [{ id: "f" }], of: { a: "f" } }, [{ id: "p" }], null, 7);
  assert.deepEqual(out, { list: [{ id: "f" }], of: { a: "f" }, spaceProfiles: {}, profiles: [{ id: "p" }], at: 7 });
  assert.deepEqual(mergeSpaceFolders(null, null, [], null, 1), { list: [], of: {}, spaceProfiles: {}, profiles: [], at: 1 });
});
