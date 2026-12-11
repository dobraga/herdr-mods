import { test, expect } from "bun:test";
import { readExtras, isPinned, pin, unpin, addSection, renameSection, toggleSection, moveSection, deleteSection, setFolderSection, sidebarOrder } from "../mods/dg-spaces/pins.js";
import { foldedView } from "../mods/dg-spaces/machines.js";

const base = () => ({
  list: [{ id: "a", name: "Alpha", folded: false }, { id: "b", name: "Beta", folded: true }, { id: "c", name: "Gamma" }],
  of: { s1: "a", s2: "b" },
  at: 1,
});

test("a file without extras reads as no pins and no sections", () => {
  expect(readExtras(base())).toEqual({ pinnedSpaces: [], sections: [] });
  expect(readExtras({ pinnedSpaces: "x", sections: [null, { name: "no id" }] })).toEqual({ pinnedSpaces: [], sections: [] });
});

test("a file without extras keeps today's order: every folder, in list order, with no header", () => {
  const d = base();
  expect(sidebarOrder(d.list, readExtras(d), ["s1", "s2", "s3"])).toEqual([{ kind: "folders", folders: d.list }]);
});

test("pin and unpin keep `of`, so an unpinned space goes back to its folder", () => {
  const d = base();
  const pinned = pin(d, "s1");
  expect(pinned.pinnedSpaces).toEqual(["s1"]);
  expect(pinned.of).toEqual(d.of);
  expect(isPinned(pinned, "s1")).toBe(true);
  expect(pin(pinned, "s1").pinnedSpaces).toEqual(["s1"]);
  const back = unpin(pinned, "s1");
  expect(back.pinnedSpaces).toEqual([]);
  expect(back.of).toEqual(d.of);
  expect(back.list).toEqual(d.list);
});

test("Pinned comes first, in pin order, and only for spaces that exist", () => {
  const d = pin(pin(pin(base(), "s2"), "gone"), "s1");
  const order = sidebarOrder(d.list, readExtras(d), ["s1", "s2"]);
  expect(order[0]).toEqual({ kind: "pinned", ids: ["s2", "s1"] });
  expect(order.at(-1).kind).toBe("folders");
  expect(sidebarOrder(d.list, readExtras(d), ["s3"])[0].kind).toBe("folders");
});

test("sections in list order with their folders, then the folders in none", () => {
  let d = addSection(base(), "x", "Client work", "b");
  d = addSection(d, "y", "Side");
  d = setFolderSection(d, "c", "y");
  const order = sidebarOrder(d.list, readExtras(d), []);
  expect(order.map((b) => b.kind)).toEqual(["section", "section", "folders"]);
  expect(order[0].section).toEqual({ id: "x", name: "Client work", folded: false });
  expect(order[0].folders.map((f) => f.id)).toEqual(["b"]);
  expect(order[1].folders.map((f) => f.id)).toEqual(["c"]);
  expect(order[2].folders.map((f) => f.id)).toEqual(["a"]);
  const moved = moveSection(d, "y", -1);
  expect(sidebarOrder(moved.list, readExtras(moved), []).slice(0, 2).map((b) => b.section.id)).toEqual(["y", "x"]);
  expect(moveSection(moved, "y", -1).sections.map((s) => s.id)).toEqual(["y", "x"]);
});

test("delete a section: its folders lose `section`, the others keep theirs", () => {
  let d = addSection(base(), "x", "X", "a");
  d = addSection(d, "y", "Y", "b");
  const after = deleteSection(d, "x");
  expect(after.sections.map((s) => s.id)).toEqual(["y"]);
  expect("section" in after.list.find((f) => f.id === "a")).toBe(false);
  expect(after.list.find((f) => f.id === "b").section).toBe("y");
  expect(after.of).toEqual(d.of);
});

test("a folder whose section is gone counts as in none", () => {
  const d = { ...base(), list: [{ id: "a", name: "A", section: "lost" }, { id: "b", name: "B" }] };
  expect(sidebarOrder(d.list, readExtras(d), [])).toEqual([{ kind: "folders", folders: d.list }]);
});

test("rename and fold a section; None and an unknown section take a folder out", () => {
  let d = addSection(base(), "x", "Old", "a");
  d = toggleSection(renameSection(d, "x", "New"), "x");
  expect(readExtras(d).sections).toEqual([{ id: "x", name: "New", folded: true }]);
  expect("section" in setFolderSection(d, "a", null).list[0]).toBe(false);
  expect("section" in setFolderSection(d, "a", "nope").list[0]).toBe(false);
});

test("Accordion is untouched: a folder's fold still goes by foldedView alone", () => {
  const d = addSection(pin(base(), "s1"), "x", "X", "b");
  const b = d.list.find((f) => f.id === "b");
  expect(foldedView("accordion", b.folded, false)).toBe(true);
  expect(foldedView("accordion", b.folded, true)).toBe(false);
  expect(foldedView("manual", b.folded, false)).toBe(true);
  expect(foldedView("manual", d.list[0].folded, false)).toBe(false);
  // The ops never write a folder's stored `folded`.
  expect(d.list.map((f) => f.folded)).toEqual(base().list.map((f) => f.folded));
});
