import { test, expect } from "bun:test";
import { coverage, opencodeHasLimits } from "../mods/dg-usage/coverage.js";

const LEDGER = {
  days: {
    "2026-12-10": {
      "claude-opus-5-5": { provider: "claude", model: "claude-opus-5-5", in: 1, out: 1 },
      "antigravity:gemini-4-hydrogen": { provider: "antigravity", model: "gemini-4-hydrogen", in: 1, out: 1 },
    },
  },
  sessions: { a: { provider: "claude", model: "claude-opus-5-5" }, "antigravity:x": { provider: "antigravity", model: "unknown" } },
  providers: {
    claude: { status: "ok", source: "~/.claude/projects", files: 4, reports: { reasoning: true, cacheWrite: true }, cost: "estimate", unpriced: [], notes: [] },
    codex: { status: "n/a", reason: "no data on this machine", source: "~/.codex/sessions", files: 0, reports: {}, cost: null, unpriced: [], notes: [] },
    antigravity: { status: "ok", source: "~/.gemini/antigravity-cli/brain", files: 2, reports: { reasoning: false }, cost: "estimate", unpriced: ["a", "b", "c", "d"], notes: ["priced as gemini-4-hydrogen"] },
    opencode: { status: "ok", source: "~/.local/share/opencode/opencode.db", files: 1, reports: { reasoning: true }, cost: null, unpriced: [], notes: [] },
  },
};

test("coverage: partial and n/a cells always carry a reason", () => {
  const { rows, notes } = coverage(LEDGER, { claude: { ok: true }, antigravity: { ok: false, why: "agy is not installed" }, opencode: { ok: false } });
  expect(rows.map((r) => r.provider)).toEqual(["claude", "codex", "antigravity", "opencode"]);
  for (const r of rows) {
    for (const c of Object.values(r.cells)) {
      expect(["full", "partial", "none"]).toContain(c.level);
      if (c.level !== "full") expect(c.why.length).toBeGreaterThan(0);
    }
  }
  const by = Object.fromEntries(rows.map((r) => [r.provider, r]));
  expect(by.claude.cells.tokens).toMatchObject({ level: "full", text: "in, out, cache, reasoning" });
  expect(by.claude.cells.cost).toMatchObject({ level: "full", text: "est." });
  expect(by.claude.cells.limits).toMatchObject({ level: "full", text: "status bar" });
  expect(by.claude.source).toBe("~/.claude/projects · 4 files");
  // n/a provider: every data cell none with its reason
  for (const k of ["tokens", "cost", "model", "perSession"]) expect(by.codex.cells[k]).toMatchObject({ level: "none", why: "no data on this machine" });
  expect(by.codex.cells.limits.why).toBe("no rate_limits in the Codex logs");
  // antigravity: partial tokens and cost (first 3 unpriced), no model names, limits reason from the caller
  expect(by.antigravity.cells.tokens).toMatchObject({ level: "partial", why: "reasoning not reported" });
  expect(by.antigravity.cells.cost).toMatchObject({ level: "partial", why: "unpriced: a, b, c" });
  expect(by.antigravity.cells.model).toMatchObject({ level: "full", text: "1 models" });
  expect(by.antigravity.cells.limits.why).toBe("agy is not installed");
  // opencode without cost and without limits
  expect(by.opencode.cells.cost.level).toBe("none");
  expect(by.opencode.cells.limits.why).toBe("no OpenCode plan limits from the status bar");
  expect(notes).toEqual(["Antigravity: priced as gemini-4-hydrogen"]);
  // OpenCode limits cell follows the status bar data
  expect(opencodeHasLimits({ go: { rolling: null }, budgets: [] })).toBe(true);
  expect(opencodeHasLimits({ go: null, budgets: [{ id: "b" }] })).toBe(true);
  expect(opencodeHasLimits({ go: null, budgets: [] })).toBe(false);
  expect(opencodeHasLimits(null)).toBe(false);
  expect(coverage(LEDGER, { opencode: { ok: opencodeHasLimits({ go: {} }) } }).rows[3].cells.limits).toMatchObject({ level: "full", text: "status bar" });
  expect(coverage({}, {})).toEqual({ rows: [], notes: [] });
});

test("coverage: single pass over ledger sessions", () => {
  let reads = 0;
  const sessionsData = {
    a: { provider: "claude", model: "claude-opus-5-5" },
    b: { provider: "claude", model: "claude-sonnet-5-5" },
    c: { provider: "codex", model: "gpt-5.3-codex" },
    d: { provider: "antigravity", model: "unknown" },
  };
  const makeLedger = (providers) => ({
    days: LEDGER.days,
    providers,
    get sessions() {
      reads += 1;
      return sessionsData;
    },
  });

  // 0 reads when no provider is "ok"
  const naLedger = makeLedger({
    claude: { status: "n/a", reason: "none" },
    codex: { status: "n/a", reason: "none" },
  });
  coverage(naLedger, {});
  expect(reads).toBe(0);

  // 1 read even when 3 providers are "ok"
  const okLedger = makeLedger({
    claude: { status: "ok", reports: {}, cost: "estimate" },
    codex: { status: "ok", reports: {}, cost: "estimate" },
    antigravity: { status: "ok", reports: {}, cost: "estimate" },
  });
  const { rows } = coverage(okLedger, {});
  expect(reads).toBe(1);
  const by = Object.fromEntries(rows.map((r) => [r.provider, r]));
  expect(by.claude.cells.perSession.text).toBe("2 sessions");
  expect(by.claude.cells.model.text).toBe("2 models");
  expect(by.codex.cells.perSession.text).toBe("1 sessions");
  expect(by.codex.cells.model.text).toBe("1 models");
  expect(by.antigravity.cells.perSession.text).toBe("1 sessions");
  expect(by.antigravity.cells.model.text).toBe("1 models");
});
