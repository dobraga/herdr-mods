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
  const providers = Object.entries(ledger?.providers ?? {});
  const sessionCount = new Map();
  const modelsBy = new Map();
  const addModel = (p, m) => {
    if (!m || m === "unknown") return;
    let set = modelsBy.get(p);
    if (!set) modelsBy.set(p, (set = new Set()));
    set.add(m);
  };
  if (providers.some(([, info]) => info?.status === "ok")) {
    for (const s of Object.values(ledger?.sessions ?? {})) {
      const p = s.provider ?? "claude";
      sessionCount.set(p, (sessionCount.get(p) ?? 0) + 1);
      addModel(p, s.model);
    }
    for (const m of Object.values(ledger?.days ?? {})) {
      for (const [k, v] of Object.entries(m)) {
        addModel(v.provider ?? "claude", v.model ?? k);
      }
    }
  }
  for (const [provider, info] of providers) {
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
      const nModels = modelsBy.get(provider)?.size ?? 0;
      const nSessions = sessionCount.get(provider) ?? 0;
      const reasoning = !!info.reports?.reasoning;
      const unpriced = info.unpriced ?? [];
      cells = {
        tokens: cell(reasoning ? "full" : "partial", reasoning ? "in, out, cache, reasoning" : "in, out, cache", reasoning ? "" : "reasoning not reported"),
        cost: !info.cost
          ? none("no cost source")
          : cell(unpriced.length ? "partial" : "full", info.cost === "estimate" ? "est." : info.cost, unpriced.length ? `unpriced: ${unpriced.slice(0, 3).join(", ")}` : ""),
        model: nModels ? cell("full", `${nModels} models`) : none("no model names in the logs"),
        perSession: nSessions ? cell("full", `${nSessions} sessions`) : none("no sessions in the kept days"),
        limits: limitsCell,
      };
    }
    rows.push({ provider, label, status: info?.status ?? "n/a", source, cells });
  }
  return { rows, notes };
}
