import { test, expect } from "bun:test";
import { parseAgyUsage, windowLabel } from "../mods/dg-usage/agy-limits.js";

// Synthetic `agy usage --json` output: the real group names and windows, invented numbers and times.
const sample = {
  conversation_id: "demo",
  status: "SUCCESS",
  response: "",
  usage: { input_tokens: 0, output_tokens: 0 },
  command: {
    name: "usage",
    data: {
      description: "demo",
      groups: [
        {
          name: "Gemini Models",
          buckets: [
            { id: "a", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: 0.8, reset_time: "2030-01-08T00:00:00Z" },
            { id: "b", name: "Five Hour Limit Remaining", window: "5h", remaining_fraction: 1, reset_time: "2030-01-01T05:00:00Z" },
          ],
        },
        {
          name: "Claude and GPT models",
          buckets: [
            { id: "c", name: "Weekly Limit Remaining", window: "weekly", remaining_fraction: 0.375, reset_time: "2030-01-08T00:00:00Z" },
            { id: "d", name: "Five Hour Limit Remaining", window: "5h", remaining_fraction: 0.65, disabled: true },
          ],
        },
      ],
    },
  },
};

test("parses groups and buckets: pctUsed = 100 minus remaining percent", () => {
  const rows = parseAgyUsage(JSON.stringify(sample));
  expect(rows).toEqual([
    { group: "Gemini Models", window: "weekly", pctUsed: 20, resetsAt: "2030-01-08T00:00:00Z", disabled: false },
    { group: "Gemini Models", window: "5h", pctUsed: 0, resetsAt: "2030-01-01T05:00:00Z", disabled: false },
    { group: "Claude and GPT models", window: "weekly", pctUsed: 62.5, resetsAt: "2030-01-08T00:00:00Z", disabled: false },
    { group: "Claude and GPT models", window: "5h", pctUsed: 35, resetsAt: null, disabled: true },
  ]);
});

test("null on a non-SUCCESS status, broken JSON, empty text or a missing groups list", () => {
  expect(parseAgyUsage(JSON.stringify({ ...sample, status: "ERROR" }))).toBe(null);
  expect(parseAgyUsage("{not json")).toBe(null);
  expect(parseAgyUsage("")).toBe(null);
  expect(parseAgyUsage(null)).toBe(null);
  expect(parseAgyUsage(JSON.stringify({ status: "SUCCESS" }))).toBe(null);
});

test("a bucket without a numeric remaining_fraction is skipped; values are clamped to 0..100", () => {
  const odd = structuredClone(sample);
  odd.command.data.groups[0].buckets = [
    { window: "5h", remaining_fraction: "x" },
    { window: "weekly", remaining_fraction: 1.5 },
  ];
  odd.command.data.groups[1].buckets = [{ window: "weekly", remaining_fraction: -0.2 }];
  expect(parseAgyUsage(JSON.stringify(odd))).toEqual([
    { group: "Gemini Models", window: "weekly", pctUsed: 0, resetsAt: null, disabled: false },
    { group: "Claude and GPT models", window: "weekly", pctUsed: 100, resetsAt: null, disabled: false },
  ]);
});

test("window labels follow the mockup", () => {
  expect(windowLabel("5h")).toBe("Five Hour");
  expect(windowLabel("weekly")).toBe("Weekly");
  expect(windowLabel("monthly")).toBe("monthly");
});
