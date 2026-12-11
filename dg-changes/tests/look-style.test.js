import { test, expect, mock } from "bun:test";

const store = {};
mock.module("gpui-kit", () => ({ div: () => null, svg: () => null }));
mock.module("gpui-base", () => ({ h_flex: () => null, v_flex: () => null }));
mock.module("herdr", () => ({ shared: (k) => store[k] }));

const { styleOf, style } = await import("../mods/dg-changes/look.js");

test("defaults match today's numbers", () => {
  const s = styleOf(undefined);
  expect([s.corners, s.density, s.header]).toEqual(["soft", "default", "tile"]);
  expect([s.headerH, s.field, s.control]).toEqual([46, 28, 24]);
  expect([s.r(8), s.r(9)]).toEqual([8, 9]);
});

test("density, corners and header pick", () => {
  const c = styleOf({ density: "compact" });
  expect([c.headerH, c.field, c.control]).toEqual([38, 24, 20]);
  const f = styleOf({ density: "comfortable" });
  expect([f.headerH, f.field, f.control]).toEqual([52, 32, 28]);
  expect(styleOf({ corners: "square" }).r(8)).toBe(0);
  const r = styleOf({ corners: "round" });
  expect([r.r(8), r.r(9)]).toEqual([12, 14]);
  expect(styleOf({ header: "plain" }).header).toBe("plain");
});

test("style() follows the shared value", () => {
  expect(style().density).toBe("default");
  store["style.settings"] = { density: "compact" };
  expect(style().headerH).toBe(38);
  store["style.settings"] = { density: "comfortable" };
  expect(style().headerH).toBe(52);
  delete store["style.settings"];
});

test("unknown values fall back to the defaults", () => {
  const s = styleOf({ corners: "x", density: 3, header: null });
  expect([s.corners, s.density, s.header]).toEqual(["soft", "default", "tile"]);
  expect(styleOf({ corners: "toString" }).corners).toBe("soft");
  expect(styleOf({ density: "constructor" }).density).toBe("default");
});
