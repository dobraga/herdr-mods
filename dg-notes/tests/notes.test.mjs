import { test, expect } from "bun:test";
import {
  DEFAULT_NOTES_SUBDIR,
  slugify,
  noteFileName,
  cleanNotesSettings,
  resolveNotesDir,
  isConflictError,
} from "../mods/dg-notes/notes.js";

test("slugify normalizes accents, symbols, and edge punctuation", () => {
  expect(slugify("Herdr Mods")).toBe("herdr-mods");
  expect(slugify("Anotações / Geral (v2)")).toBe("anotacoes-geral-v2");
  expect(slugify("  ..my_repo.ts-- ")).toBe("my_repo.ts");
  expect(slugify("///")).toBe("");
  expect(slugify(null)).toBe("");
});

test("noteFileName maps spaces to deterministic .md filenames", () => {
  expect(noteFileName(null)).toBe(null);
  expect(noteFileName({ id: "s1", name: "herdr-mods" })).toBe("herdr-mods.md");
  expect(noteFileName({ id: "s2", name: "Projeto Café" })).toBe("projeto-cafe.md");
  expect(noteFileName({ id: "s3", name: "~" })).toBe("home.md");
  expect(noteFileName({ id: "sp_99", name: "///" })).toBe("sp_99.md");
  expect(noteFileName({ id: "s4", name: "api", machine: "Work VPS" })).toBe("api@work-vps.md");
  expect(noteFileName({ id: "s5", name: "~", machine: "box1" })).toBe("home@box1.md");
});

test("cleanNotesSettings trims dir and defaults to empty string", () => {
  expect(cleanNotesSettings(null)).toEqual({ dir: "" });
  expect(cleanNotesSettings({ dir: 123 })).toEqual({ dir: "" });
  expect(cleanNotesSettings({ dir: "  ~/notes/  " })).toEqual({ dir: "~/notes/" });
});

test("resolveNotesDir expands default, ~, ~/sub, and strips trailing slashes", () => {
  const app = "/home/user/.config/herdr-app";
  const home = "/home/user";
  expect(resolveNotesDir(null, app, home)).toBe(`/home/user/.config/herdr-app/${DEFAULT_NOTES_SUBDIR}`);
  expect(resolveNotesDir({ dir: "" }, app, home)).toBe(`/home/user/.config/herdr-app/${DEFAULT_NOTES_SUBDIR}`);
  expect(resolveNotesDir({ dir: "~" }, app, home)).toBe("/home/user");
  expect(resolveNotesDir({ dir: "~/Notes/herdr/" }, app, home)).toBe("/home/user/Notes/herdr");
  expect(resolveNotesDir({ dir: "/tmp/my-notes///" }, app, home)).toBe("/tmp/my-notes");
  expect(resolveNotesDir({ dir: "/" }, app, home)).toBe("/");
});

test("isConflictError detects optimistic write mismatches", () => {
  expect(isConflictError(new Error("file is stale on disk"))).toBe(true);
  expect(isConflictError("expected content did not match")).toBe(true);
  expect(isConflictError(new Error("permission denied"))).toBe(false);
});
