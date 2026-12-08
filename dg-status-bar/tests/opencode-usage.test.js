import { test, expect } from "bun:test";
import { parseOpencodeUsage, fetchOpencodeUsage, OPENCODE_LIMITS_CMD } from "../mods/dg-status-bar/opencode-usage.js";

test("parseOpencodeUsage: parses Go meters, clamps percent, and converts resetsAt to ISO", () => {
  const r = parseOpencodeUsage(
    JSON.stringify({
      location: { directory: "/tmp" },
      data: {
        workspace: { id: "org_1", name: "Acme Org", usageURL: "https://opencode.ai/console/org_1" },
        go: {
          rolling: { percent: 12.6, limited: false, resetsAt: 1796749617627 },
          weekly: { percent: 140, limited: true, resetsAt: 1797206400000 },
          monthly: { percent: -5, limited: false, resetsAt: 1798636815000 },
        },
        budgets: [],
      },
    }),
  );
  expect(r).toEqual({
    workspace: "Acme Org",
    go: {
      rolling: { percent: 12.6, limited: false, resetsAt: new Date(1796749617627).toISOString() },
      weekly: { percent: 100, limited: true, resetsAt: new Date(1797206400000).toISOString() },
      monthly: { percent: 0, limited: false, resetsAt: new Date(1798636815000).toISOString() },
    },
    budgets: [],
    error: null,
  });
});

test("parseOpencodeUsage: returns null when data is null or empty", () => {
  expect(parseOpencodeUsage(JSON.stringify({ location: { directory: "/tmp" }, data: null }))).toBeNull();
  expect(parseOpencodeUsage(JSON.stringify({ data: { workspace: { id: "org_1" }, budgets: [] } }))).toBeNull();
});

test("parseOpencodeUsage: parses Console budgets with and without Go", () => {
  const payload = {
    data: {
      workspace: { id: "org_1" },
      budgets: [
        { id: "b1", coverage: "all", spent: 12.5, limit: 50, models: [], vendors: [], resetsAt: 1798636815000 },
        { id: "b2", coverage: "models", spent: 3, limit: 10, models: [{ providerID: "anthropic", modelID: "claude-sonnet", name: "Sonnet" }], vendors: [], resetsAt: 0 },
        { id: "b3", coverage: "models", spent: 1, limit: 0, models: [], vendors: ["openai"], resetsAt: 1798636815000 },
      ],
    },
  };
  const r = parseOpencodeUsage(JSON.stringify(payload));
  expect(r).toEqual({
    workspace: "org_1",
    go: null,
    budgets: [
      { id: "b1", label: "Console budget", spent: 12.5, limit: 50, percent: 25, resetsAt: new Date(1798636815000).toISOString() },
      { id: "b2", label: "Sonnet", spent: 3, limit: 10, percent: 30, resetsAt: null },
    ],
    error: null,
  });
});

test("fetchOpencodeUsage: hides when opencode is not installed (exit 127 or ENOENT)", async () => {
  expect(await fetchOpencodeUsage(async () => ({ code: 127, stdout: "", stderr: "opencode not found" }))).toBeNull();
  expect(await fetchOpencodeUsage(async () => { throw new Error("ENOENT: no such file"); })).toBeNull();
});

test("fetchOpencodeUsage: returns error on non-zero exit or malformed JSON", async () => {
  expect(await fetchOpencodeUsage(async () => ({ code: 1, stdout: "", stderr: "server unavailable\ndetail" }))).toEqual({ error: "server unavailable" });
  expect(await fetchOpencodeUsage(async () => ({ code: 0, stdout: "{bad json", stderr: "" }))).toMatchObject({ error: expect.any(String) });
});

test("fetchOpencodeUsage: forwards machine option `on` and parses valid payload", async () => {
  let seen = null;
  const exec = async (cmd, args, opts) => {
    seen = { cmd, args, opts };
    return {
      code: 0,
      stdout: JSON.stringify({
        data: {
          workspace: { id: "org_1", name: "Work" },
          go: {
            rolling: { percent: 10, limited: false, resetsAt: 1796749617627 },
            weekly: { percent: 20, limited: false, resetsAt: 1797206400000 },
            monthly: { percent: 5, limited: false, resetsAt: 1798636815000 },
          },
          budgets: [],
        },
      }),
      stderr: "",
    };
  };
  const res = await fetchOpencodeUsage(exec, "gpu-box");
  expect(seen).toEqual({ cmd: "sh", args: ["-c", OPENCODE_LIMITS_CMD], opts: { timeout: 15000, on: "gpu-box" } });
  expect(res?.workspace).toBe("Work");
  expect(res?.go?.rolling?.percent).toBe(10);
});
