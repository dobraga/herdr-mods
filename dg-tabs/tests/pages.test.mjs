import { test, expect } from "bun:test";
import { pageTabs, pageShown, pageClickAction, closeAction, tabDrawnActive, newMenuSpec } from "../mods/dg-tabs/pages.js";

const pages = [{ id: "usage", label: "Usage", icon: "u.svg" }, { id: "skills", label: "Skills", icon: "s.svg" }];

test("pageTabs marks the shown page active", () => {
  expect(pageTabs({ id: "skills", pages })).toEqual([
    { id: "usage", label: "Usage", icon: "u.svg", preview: false, active: false },
    { id: "skills", label: "Skills", icon: "s.svg", preview: false, active: true },
  ]);
  expect(pageTabs({ id: "usage", pages: [{ id: "usage", preview: true }] })[0].preview).toBe(true);
  expect(pageTabs({ id: "terminals", pages }).some((p) => p.active)).toBe(false);
});

test("pageTabs tolerates a missing view or pages", () => {
  expect(pageTabs(undefined)).toEqual([]);
  expect(pageTabs({ id: "terminals" })).toEqual([]);
});

test("pageShown is true only for a listed page", () => {
  expect(pageShown({ id: "usage", pages })).toBe(true);
  expect(pageShown({ id: "terminals", pages })).toBe(false);
  expect(pageShown({ id: "files", pages })).toBe(false);
  expect(pageShown(undefined)).toBe(false);
});

test("pageClickAction", () => {
  for (const kind of ["terminal", "file"]) {
    expect(pageClickAction({ kind, id: "t", active: true }, true)).toBe("terminals");
    expect(pageClickAction({ kind, id: "t", active: false }, true)).toBe("terminals");
    expect(pageClickAction({ kind, id: "t", active: true }, false)).toBe("none");
    expect(pageClickAction({ kind, id: "t", active: false }, false)).toBe("none");
  }
  expect(pageClickAction({ kind: "page", id: "usage", active: false }, true)).toBe("focus-page");
  expect(pageClickAction({ kind: "page", id: "usage", active: false }, false)).toBe("focus-page");
  expect(pageClickAction({ kind: "page", id: "usage", active: true }, true)).toBe("none");
});

test("closeAction", () => {
  expect(closeAction({ kind: "page", id: "usage" })).toBe("close-page");
  expect(closeAction({ kind: "terminal", id: "t" })).toBe("tab.close");
  expect(closeAction({ kind: "file", id: "f" })).toBe("tab.close");
});

test("tabDrawnActive", () => {
  expect(tabDrawnActive(true, false)).toBe(true);
  expect(tabDrawnActive(true, true)).toBe(false);
  expect(tabDrawnActive(false, false)).toBe(false);
});

test("newMenuSpec runs the Ctrl+T action when the layout names dg-herd", () => {
  expect(newMenuSpec({ newMenu: "dg-herd" })).toEqual({ run: "mod.open:dg-new-tab" });
});

test("newMenuSpec keeps the classic menu otherwise", () => {
  expect(newMenuSpec(undefined)).toEqual({ mod: "dg-new-menu", kind: "popup", width: 250, height: 512 });
  expect(newMenuSpec({})).toEqual({ mod: "dg-new-menu", kind: "popup", width: 250, height: 512 });
});
