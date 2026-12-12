import { test, expect } from "bun:test";
import { MODES, parseMode, marksFrom, sortEntries, accordionClose, revealTarget, repoFor, folderName, joinPath, takeAsk } from "../mods/dg-changes/files-model.js";

test("parseMode round-trips and falls back to files", () => {
  for (const m of MODES) expect(parseMode(m)).toBe(m);
  expect(parseMode(null)).toBe("files");
  expect(parseMode("x")).toBe("files");
  expect(parseMode("search")).toBe("search");
});

test("takeAsk returns a fresh ask and refuses stale, unknown and malformed ones", () => {
  const ask = { mode: "search", at: 20 };
  expect(takeAsk(ask, { lastAt: 10, now: 25 })).toBe(ask);
  expect(takeAsk(ask, { lastAt: 20, now: 25 })).toBeNull();
  expect(takeAsk(ask, { lastAt: 30, now: 35 })).toBeNull();
  expect(takeAsk(ask, { lastAt: 10, now: 6000 })).toBeNull();
  expect(takeAsk({ mode: "bogus", at: 20 }, { lastAt: 10, now: 25 })).toBeNull();
  expect(takeAsk(null, { lastAt: 10, now: 25 })).toBeNull();
  expect(takeAsk({ mode: "search" }, { lastAt: 10, now: 25 })).toBeNull();
});

test("takeAsk passes find through for a files ask and leaves it unset for a plain one", () => {
  const find = { mode: "files", find: true, at: 20 };
  expect(takeAsk(find, { lastAt: 10, now: 25 })).toBe(find);
  expect(takeAsk(find, { lastAt: 10, now: 25 }).find).toBe(true);
  const plain = { mode: "files", at: 20 };
  expect(takeAsk(plain, { lastAt: 10, now: 25 })).toBe(plain);
  expect(takeAsk(plain, { lastAt: 10, now: 25 }).find).toBeUndefined();
});

test("marksFrom maps porcelain codes", () => {
  const out = ["?? a", "A  b", "UU c", " D d", " M e"].join("\0") + "\0";
  expect(marksFrom(out, "/r", 100)).toEqual({ "/r/a": "A", "/r/b": "A", "/r/c": "U", "/r/d": "D", "/r/e": "M" });
});

test("marksFrom edges: empty and limit", () => {
  expect(marksFrom("", "/r", 10)).toEqual({});
  expect(Object.keys(marksFrom("?? a\0?? b\0?? c\0", "/r", 2))).toEqual(["/r/a", "/r/b"]);
});

test("sortEntries puts folders first then by name, without mutating", () => {
  const input = [{ name: "b", dir: false }, { name: "z", dir: true }, { name: "a", dir: false }, { name: "a", dir: true }];
  const out = sortEntries(input);
  expect(out).toEqual([{ name: "a", dir: true }, { name: "z", dir: true }, { name: "a", dir: false }, { name: "b", dir: false }]);
  expect(out).not.toBe(input);
  expect(input[0].name).toBe("b");
});

test("accordionClose keeps the path and its relatives", () => {
  const open = new Set(["a", "a/b", "a/b/x", "c", "c/d"]);
  expect(accordionClose(open, "a/b").sort()).toEqual(["c", "c/d"]);
  expect(accordionClose(new Set(), "a")).toEqual([]);
});

test("revealTarget", () => {
  const base = { spaceId: "s1", root: "/w/p", lastSeq: 0, since: 0 };
  expect(revealTarget({ spaceId: "s1", root: "/w/p", dir: "src", seq: 5 }, base)).toEqual({ dir: "src", seq: 5 });
  expect(revealTarget({ spaceId: "s1", root: "/w", dir: "p/src", seq: 5 }, base)).toEqual({ dir: "src", seq: 5 });
  expect(revealTarget({ spaceId: "s2", root: "/w/p", dir: "src", seq: 5 }, base)).toBeNull();
  expect(revealTarget({ spaceId: "s1", root: "/other", dir: "src", seq: 5 }, base)).toBeNull();
  expect(revealTarget({ spaceId: "s1", root: "/w/p", dir: "src", seq: 5 }, { ...base, lastSeq: 5 })).toBeNull();
  expect(revealTarget({ spaceId: "s1", root: "/w/p", dir: "src", seq: 5 }, { ...base, since: 9 })).toBeNull();
  expect(revealTarget(undefined, base)).toBeNull();
});

test("repoFor picks the longest root on a path boundary", () => {
  const a = { root: "/w/a" }, w = { root: "/w" };
  expect(repoFor([a], "/w/a/src")).toBe(a);
  expect(repoFor([w, a], "/w/a/src")).toBe(a);
  expect(repoFor([a], "/w/ab")).toBeNull();
  expect(repoFor([a], "/x")).toBeNull();
});

test("folderName", () => {
  expect(folderName("/x/proj")).toBe("proj");
  expect(folderName("/x/proj/")).toBe("proj");
  expect(folderName("C:\\x\\proj")).toBe("proj");
  expect(folderName(undefined)).toBe("");
});

test("joinPath uses the root's separator and strips trailing ones", () => {
  expect(joinPath("/w/a/", "b/c")).toBe("/w/a/b/c");
  expect(joinPath("C:\\w\\a", "b")).toBe("C:\\w\\a\\b");
  expect(joinPath(undefined, "b")).toBe("b");
});

test("marksFrom marks merge conflicts U, including AA and AU", () => {
  const m = marksFrom("AA both\0AU x\0UD y\0?? z\0", "/r", 10);
  expect(Object.values(m)).toEqual(["U", "U", "U", "A"]);
});
