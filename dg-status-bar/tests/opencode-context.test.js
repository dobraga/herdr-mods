import { test, expect } from "bun:test";
import { parseOpencodeContext, opencodeSessionOf, fetchOpencodeContext, opencodeContextCmd } from "../mods/dg-status-bar/opencode-context.js";

const payload = (data) => JSON.stringify({ data });

test("parseOpencodeContext: percent from estimatedTotal over the model window", () => {
  const r = parseOpencodeContext(
    payload({
      sessionID: "ses_1",
      estimatedTotal: 169224,
      window: { measured: 169600, limit: 1000000, model: { id: "deepseek-v4.1-flash", providerID: "opencode-go", variant: "high" } },
    }),
  );
  expect(r).toEqual({ model: "deepseek-v4.1-flash · high", ctx_pct: 17, ctx_tokens: 169224, ctx_size: 1000000 });
});

test("parseOpencodeContext: falls back to window.measured and clamps", () => {
  expect(parseOpencodeContext(payload({ window: { measured: 990000, limit: 1000000 } }))).toMatchObject({
    ctx_pct: 99,
    ctx_tokens: 990000,
    model: null,
  });
  expect(parseOpencodeContext(payload({ estimatedTotal: 2000000, window: { limit: 1000000 } }))?.ctx_pct).toBe(100);
});

test("parseOpencodeContext: null without data or a positive window limit", () => {
  expect(parseOpencodeContext(JSON.stringify({ data: null }))).toBeNull();
  expect(parseOpencodeContext(payload({ estimatedTotal: 10, window: { limit: 0 } }))).toBeNull();
});

test("opencodeSessionOf: reads the session id from the terminal report or its records", () => {
  expect(opencodeSessionOf({ report: { app: "opencode", state: "idle", id: "ses_abc" } })).toBe("ses_abc");
  expect(opencodeSessionOf({ records: { ses_fromrecords: { app: "opencode" } } })).toBe("ses_fromrecords");
  expect(opencodeSessionOf({ report: { app: "opencode", state: "idle" } })).toBeNull();
  expect(opencodeSessionOf({ report: { id: "ses_$(rm -rf)" } })).toBeNull();
  expect(opencodeSessionOf(null)).toBeNull();
});

test("opencodeSessionOf: with several recorded sessions, the report title names the live one", () => {
  const terminal = {
    title: "OC | New chat",
    report: { app: "opencode", title: "New chat" },
    records: { ses_old: { title: "Old chat" }, ses_new: { title: "New chat" } },
  };
  expect(opencodeSessionOf(terminal)).toBe("ses_new");
});

test("opencodeContextCmd: asks the session's context usage from the OpenCode server", () => {
  const cmd = opencodeContextCmd("ses_abc");
  expect(cmd).toContain('api GET "/api/experimental/session/ses_abc/context/usage"');
  expect(cmd).toContain("--standalone");
});

test("fetchOpencodeContext: forwards the machine and parses the reply", async () => {
  let seen = null;
  const exec = async (cmd, args, opts) => {
    seen = { cmd, args, opts };
    return { code: 0, stdout: payload({ estimatedTotal: 250000, window: { limit: 1000000, model: { id: "glm-5.3" } } }), stderr: "" };
  };
  const res = await fetchOpencodeContext(exec, "ses_abc", "gpu-box");
  expect(seen).toEqual({ cmd: "sh", args: ["-c", opencodeContextCmd("ses_abc")], opts: { timeout: 8000, on: "gpu-box" } });
  expect(res).toEqual({ model: "glm-5.3", ctx_pct: 25, ctx_tokens: 250000, ctx_size: 1000000 });
});

test("fetchOpencodeContext: null when opencode is missing, errors, or no session is known", async () => {
  expect(await fetchOpencodeContext(async () => ({ code: 127, stdout: "", stderr: "opencode not found" }), "ses_abc")).toBeNull();
  expect(await fetchOpencodeContext(async () => ({ code: 1, stdout: "", stderr: "no such session" }), "ses_abc")).toBeNull();
  expect(await fetchOpencodeContext(async () => ({ code: 0, stdout: "{bad json", stderr: "" }), "ses_abc")).toBeNull();
  expect(await fetchOpencodeContext(async () => ({ code: 0, stdout: payload({}), stderr: "" }), null)).toBeNull();
});
