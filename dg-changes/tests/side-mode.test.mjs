import { test, expect } from "bun:test";
import { modeForSide, chipsForSide } from "../mods/dg-changes/files-model.js";

test("files side keeps files and search, else files", () => {
  expect(modeForSide("files", "files")).toBe("files");
  expect(modeForSide("files", "search")).toBe("search");
  expect(modeForSide("files", "changes")).toBe("files");
  expect(modeForSide("files", "history")).toBe("files");
});

test("changes side keeps changes and history, else changes", () => {
  expect(modeForSide("changes", "changes")).toBe("changes");
  expect(modeForSide("changes", "history")).toBe("history");
  expect(modeForSide("changes", "files")).toBe("changes");
  expect(modeForSide("changes", "search")).toBe("changes");
});

test("an unknown or missing side leaves the mode", () => {
  for (const side of ["prs", "", null, undefined]) expect(modeForSide(side, "history")).toBe("history");
});

test("chipsForSide", () => {
  expect(chipsForSide("files")).toEqual(["files", "search"]);
  expect(chipsForSide("changes")).toEqual(["changes", "history"]);
  expect(chipsForSide(null)).toEqual(["files", "changes", "history", "search"]);
  expect(chipsForSide("prs")).toEqual(["files", "changes", "history", "search"]);
});
