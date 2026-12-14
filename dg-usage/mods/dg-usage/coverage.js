// coverage.js: what each reader can and cannot see, as rows for the Coverage card. Pure. Decision 10 of
// docs/tasks/plan-usage-all-agents.md. Every partial or none cell carries a non-empty `why`.
import { providerLabel } from "./ledger.js";

const LIMIT_TEXT = { claude: "status bar", codex: "rate-limit events", antigravity: "agy usage", opencode: "status bar" };
const LIMIT_WHY = {
  claude: "the status bar has not fetched Claude usage yet",
  codex: "no rate_limits in the Codex logs",
  antigravity: "agy is not installed",
  opencode: "no OpenCode plan limits from the status bar",
};

/** True when shared("usage.data").opencode (parsed by parseOpencodeUsage) has Go data: a `go` object or a non-empty `budgets`. */
export function opencodeHasLimits(usage) {
  return !!(usage && (usage.go || (Array.isArray(usage.budgets) && usage.budgets.length)));
}

const cell = (level, text, why = "") => ({ level, text, why });
const none = (why) => cell("none", "–", why || "no data");

/**
 * One row per provider in ledger.providers: {provider, label, status, source, cells: {tokens, cost, model, perSession, limits}},
 * plus notes. limits: {<provider>: {ok: boolean, why?: string}} from the caller; codex defaults to ledger.limits.codex.
 */
export function coverage(ledger, limits = {}) {
  const rows = [];
  const notes = [];
  for (const [provider, info] of Object.entries(ledger?.providers ?? {})) {
    const label = providerLabel(provider);
    const lim = limits[provider] ?? (provider === "codex" ? { ok: !!ledger?.limits?.codex?.windows?.length } : { ok: false });
    const limitsCell = lim.ok ? cell("full", LIMIT_TEXT[provider] ?? "limits") : none(lim.why ?? LIMIT_WHY[provider] ?? "no limits source");
    const source = info?.source ? `${info.source} · ${info.files ?? 0} files` : "–";
    for (const n of info?.notes ?? []) notes.push(`${label}: ${n}`);
    let cells;
    if (info?.status !== "ok") {
      const why = info?.reason ?? "no data";
      cells = { tokens: none(why), cost: none(why), model: none(why), perSession: none(why), limits: limitsCell };
    } else {
      const sessions = Object.values(ledger?.sessions ?? {}).filter((s) => (s.provider ?? "claude") === provider);
      const models = new Set();
      for (const m of Object.values(ledger?.days ?? {})) {
        for (const [k, v] of Object.entries(m)) if ((v.provider ?? "claude") === provider && (v.model ?? k) !== "unknown") models.add(v.model ?? k);
      }
      for (const s of sessions) if (s.model && s.model !== "unknown") models.add(s.model);
      const reasoning = !!info.reports?.reasoning;
      const unpriced = info.unpriced ?? [];
      cells = {
        tokens: cell(reasoning ? "full" : "partial", reasoning ? "in, out, cache, reasoning" : "in, out, cache", reasoning ? "" : "reasoning not reported"),
        cost: !info.cost
          ? none("no cost source")
          : cell(unpriced.length ? "partial" : "full", info.cost === "estimate" ? "est." : info.cost, unpriced.length ? `unpriced: ${unpriced.slice(0, 3).join(", ")}` : ""),
        model: models.size ? cell("full", `${models.size} models`) : none("no model names in the logs"),
        perSession: sessions.length ? cell("full", `${sessions.length} sessions`) : none("no sessions in the kept days"),
        limits: limitsCell,
      };
    }
    rows.push({ provider, label, status: info?.status ?? "n/a", source, cells });
  }
  return { rows, notes };
}
