import { test, expect } from "bun:test";
import { pollDelay, sampleFailed } from "../mods/dg-status-bar/sysstats.js";

test("pollDelay: interval after no failure, doubles per failure, capped at 5 min", () => {
  expect(pollDelay(0, 3000)).toBe(3000);
  expect(pollDelay(1, 3000)).toBe(6000);
  expect(pollDelay(10, 3000)).toBe(300000);
});

test("sampleFailed: no sample or no cpu/mem/disk is a failure; a 0% value is not", () => {
  expect(sampleFailed(null)).toBe(true);
  expect(sampleFailed({ cpu: null, mem: null, disk: null })).toBe(true);
  expect(sampleFailed({ cpu: 0, mem: null, disk: null })).toBe(false);
});
