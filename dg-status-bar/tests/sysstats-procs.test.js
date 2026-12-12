import { test, expect } from "bun:test";
import { parsePs, topProcs, parseSwapMac, parseDu, parseHerdrTree, parseMeminfoBytes } from "../mods/dg-status-bar/sysstats.js";
import { parseMacRaw, anchorMacPosition } from "../mods/dg-status-bar/media.js";

test("parsePs skips the header, keeps names with spaces, takes the basename", () => {
  const ps = "  PID %CPU   RSS COMM\n  10  5.0  2048 /usr/bin/node\n  11 12.5  1024 Google Chrome Helper\nnot a row\n";
  expect(parsePs(ps)).toEqual([{ pid: 10, cpu: 5, rssKb: 2048, name: "node" }, { pid: 11, cpu: 12.5, rssKb: 1024, name: "Google Chrome Helper" }]);
});

test("topProcs sorts by cpu and by memory and limits", () => {
  const p = [{ pid: 1, cpu: 1, rssKb: 30, name: "a" }, { pid: 2, cpu: 9, rssKb: 10, name: "b" }, { pid: 3, cpu: 5, rssKb: 20, name: "c" }];
  const t = topProcs(p, 2);
  expect(t.cpu.map((x) => x.pid)).toEqual([2, 3]);
  expect(t.mem.map((x) => x.pid)).toEqual([1, 3]);
});

test("parseSwapMac reads M and G units, null when absent", () => {
  expect(parseSwapMac("vm.swapusage: total = 2048.00M  used = 1.50G  free = 546.50M")).toEqual({ total: 2048 * 2 ** 20, used: 1.5 * 2 ** 30 });
  expect(parseSwapMac("nothing")).toBeNull();
});

test("parseMeminfoBytes: null parts when a field is missing", () => {
  const r = parseMeminfoBytes("MemTotal: 1000 kB\nMemAvailable: 400 kB\n");
  expect(r.mem).toEqual({ used: 600 * 1024, total: 1000 * 1024 });
  expect(r.swap).toBeNull();
});

test("parseDu drops the root line and sorts by size", () => {
  expect(parseDu("10\t/h/a\n50\t/h/b\n99\t/h\njunk\n", "/h")).toEqual([{ path: "/h/b", kb: 50 }, { path: "/h/a", kb: 10 }]);
});

test("parseHerdrTree groups an agent's subtree under its kind; null without a Herdr root", () => {
  const ps = [
    "  PID  PPID   RSS COMM ARGS",
    "  1     0   1000 herdr-app /usr/bin/herdr-app",
    "  2     1   5000 claude claude --resume",
    "  3     2   3000 node node helper.js",
    "  4     1    500 zsh -zsh",
  ].join("\n");
  const r = parseHerdrTree(ps);
  const by = Object.fromEntries(r.kinds.map((k) => [k.label, k]));
  expect(by["Claude sessions"].kb).toBe(8000); // the helper counts under its agent
  expect(by["Claude sessions"].n).toBe(1);
  expect(by["Herdr app"].kb).toBe(1000);
  expect(by.Shells.kb).toBe(500);
  expect(parseHerdrTree("  PID PPID RSS COMM ARGS\n 5 0 100 zsh -zsh")).toBeNull();
});

test("parseMacRaw and anchorMacPosition: extrapolates while playing, clamps to the length, resets on a new snapshot", () => {
  const raw = JSON.stringify({ kMRMediaRemoteNowPlayingInfoTitle: "T", kMRMediaRemoteNowPlayingInfoPlaybackRate: 1, kMRMediaRemoteNowPlayingInfoDuration: 10, kMRMediaRemoteNowPlayingInfoElapsedTime: 2 });
  const p = parseMacRaw(raw);
  expect(p.status).toBe("Playing");
  expect(p.lengthUs).toBe(10e6);
  expect(parseMacRaw("not json")).toBeNull();
  expect(parseMacRaw("{}")).toBeNull();
  const t0 = 1_000_000;
  expect(anchorMacPosition(p, t0).positionUs).toBe(2e6);
  expect(anchorMacPosition(p, t0 + 3000).positionUs).toBe(5e6);
  expect(anchorMacPosition(p, t0 + 60000).positionUs).toBe(10e6); // clamped
  const paused = { ...p, status: "Paused", positionUs: 4e6 };
  expect(anchorMacPosition(paused, t0 + 90000).positionUs).toBe(4e6);
});
