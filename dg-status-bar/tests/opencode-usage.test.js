import { test, expect } from "bun:test";
import {
  parseOpencodeUsage,
  fetchOpencodeUsage,
  opencodeConsoleAuth,
  parseOpencodeGoStatus,
  OPENCODE_LIMITS_CMD,
  OPENCODE_CREDENTIALS_CMD,
  OPENCODE_GO_STATUS_URL,
} from "../mods/dg-status-bar/opencode-usage.js";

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

test("opencodeConsoleAuth: takes the signed-in OAuth credential and its org", () => {
  const raw = JSON.stringify({
    data: [
      { id: "cred_1", integrationID: "other", value: { type: "key", key: "sk_x" } },
      {
        id: "cred_2",
        integrationID: "opencode",
        label: "Acme",
        value: { type: "oauth", access: "st_abc", metadata: { orgID: "org_1" } },
      },
    ],
  });
  expect(opencodeConsoleAuth(raw)).toEqual({ token: "st_abc", orgID: "org_1" });
  expect(opencodeConsoleAuth(JSON.stringify({ data: [{ integrationID: "opencode", value: { type: "key", key: "sk_x" } }] }))).toBeNull();
  expect(opencodeConsoleAuth("{bad json")).toBeNull();
});

test("parseOpencodeGoStatus: keeps one decimal from the member's micro-cent meters", () => {
  const r = parseOpencodeGoStatus(
    JSON.stringify({
      product: "go-teams",
      access: {
        meters: {
          fiveHour: { limitMicroCents: "1200000000", usedMicroCents: "14087559", resetsAt: "2026-12-08T17:37:54.000Z" },
          week: { limitMicroCents: "3000000000", usedMicroCents: "14087559", resetsAt: "2026-12-14T00:00:00.000Z" },
          month: { limitMicroCents: "6000000000", usedMicroCents: "14087559", resetsAt: "2026-12-30T13:20:15.000Z" },
        },
      },
    }),
  );
  expect(r?.plan).toBe("go-teams");
  expect(r?.go.rolling).toEqual({ percent: 1.2, limited: false, resetsAt: "2026-12-08T17:37:54.000Z" });
  expect(r?.go.weekly?.percent).toBe(0.5);
  expect(r?.go.monthly?.percent).toBe(0.2);
  expect(parseOpencodeGoStatus(JSON.stringify({ access: { meters: {} } }))).toBeNull();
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
  const calls = [];
  const exec = async (cmd, args, opts) => {
    calls.push({ cmd, args, opts });
    if (args[1].includes("/api/credential")) return { code: 0, stdout: JSON.stringify({ data: [] }), stderr: "" };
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
  expect(calls).toContainEqual({ cmd: "sh", args: ["-c", OPENCODE_LIMITS_CMD], opts: { timeout: 15000, on: "gpu-box" } });
  expect(calls).toContainEqual({ cmd: "sh", args: ["-c", OPENCODE_CREDENTIALS_CMD], opts: { timeout: 10000, on: "gpu-box" } });
  expect(res?.workspace).toBe("Work");
  expect(res?.go?.rolling?.percent).toBe(10);
});

test("fetchOpencodeUsage: prefers the Console per-member status and keeps workspace and budgets", async () => {
  const exec = async (cmd, args) => {
    if (args[1].includes("/api/credential")) {
      return {
        code: 0,
        stdout: JSON.stringify({ data: [{ integrationID: "opencode", value: { type: "oauth", access: "st_abc", metadata: { orgID: "org_1" } } }] }),
        stderr: "",
      };
    }
    return {
      code: 0,
      stdout: JSON.stringify({
        data: {
          workspace: { name: "Work" },
          go: { rolling: { percent: 0 }, weekly: { percent: 0 }, monthly: { percent: 0 } },
          budgets: [{ id: "b1", coverage: "all", spent: 5, limit: 50, resetsAt: 0 }],
        },
      }),
      stderr: "",
    };
  };
  let seen = null;
  const fetchImpl = async (url, opts) => {
    seen = { url, opts };
    return {
      ok: true,
      text: async () =>
        JSON.stringify({
          product: "go-teams",
          access: {
            meters: {
              fiveHour: { limitMicroCents: "1200000000", usedMicroCents: "14087559", resetsAt: "2026-12-08T17:37:54.000Z" },
              week: { limitMicroCents: "3000000000", usedMicroCents: "14087559", resetsAt: "2026-12-14T00:00:00.000Z" },
              month: { limitMicroCents: "6000000000", usedMicroCents: "14087559", resetsAt: "2026-12-30T13:20:15.000Z" },
            },
          },
        }),
    };
  };
  const res = await fetchOpencodeUsage(exec, null, fetchImpl);
  expect(seen.url).toBe(OPENCODE_GO_STATUS_URL);
  expect(seen.opts.headers["x-org-id"]).toBe("org_1");
  expect(seen.opts.headers.Authorization).toBe("Bearer st_abc");
  expect(res?.plan).toBe("go-teams");
  expect(res?.go?.rolling?.percent).toBe(1.2);
  expect(res?.workspace).toBe("Work");
  expect(res?.budgets?.length).toBe(1);
});

test("fetchOpencodeUsage: falls back to the limits route when the Console status fails", async () => {
  const exec = async (cmd, args) => {
    if (args[1].includes("/api/credential")) {
      return {
        code: 0,
        stdout: JSON.stringify({ data: [{ integrationID: "opencode", value: { type: "oauth", access: "st_abc", metadata: { orgID: "org_1" } } }] }),
        stderr: "",
      };
    }
    return {
      code: 0,
      stdout: JSON.stringify({ data: { workspace: { name: "Work" }, go: { rolling: { percent: 10 } }, budgets: [] } }),
      stderr: "",
    };
  };
  const res = await fetchOpencodeUsage(exec, null, async () => ({ ok: false, status: 500, text: async () => "" }));
  expect(res?.go?.rolling?.percent).toBe(10);
  expect(res?.plan).toBeUndefined();
});
