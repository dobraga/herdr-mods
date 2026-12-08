// Pure OpenCode usage limits fetcher and parser (no gpui-kit or herdr imports).

export const OPENCODE_LIMITS_CMD =
  'b=""; b=$(command -v opencode 2>/dev/null) || for p in "$HOME/.opencode/bin/opencode" "$HOME/.local/bin/opencode" /opt/homebrew/bin/opencode /usr/local/bin/opencode; do [ -x "$p" ] && b="$p" && break; done; ' +
  '[ -x "$b" ] || { echo "opencode not found" >&2; exit 127; }; ' +
  '"$b" api GET /api/experimental/usage/limits 2>/dev/null || exec "$b" api --standalone GET /api/experimental/usage/limits';

function toIso(ms) {
  return typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

function normMeter(m) {
  if (!m || typeof m !== "object") return null;
  return {
    percent: Math.max(0, Math.min(100, Number(m.percent ?? 0))),
    limited: Boolean(m.limited),
    resetsAt: toIso(m.resetsAt),
  };
}

function budgetLabel(b) {
  if (b.coverage === "all") return "Console budget";
  if (b.models?.length === 1 && b.models[0]?.name) return b.models[0].name;
  if (b.vendors?.length) return b.vendors.join(", ");
  return "Model budget";
}

export function parseOpencodeUsage(raw) {
  const parsed = JSON.parse(raw);
  const d = parsed?.data;
  if (d == null) return null;

  let go = null;
  if (d.go && typeof d.go === "object") {
    const rolling = normMeter(d.go.rolling);
    const weekly = normMeter(d.go.weekly);
    const monthly = normMeter(d.go.monthly);
    if (rolling || weekly || monthly) go = { rolling, weekly, monthly };
  }

  const budgets = (Array.isArray(d.budgets) ? d.budgets : [])
    .filter((b) => Number(b?.limit) > 0)
    .map((b) => ({
      id: String(b.id ?? ""),
      label: budgetLabel(b),
      spent: Number(b.spent ?? 0),
      limit: Number(b.limit),
      percent: Math.max(0, Math.min(100, Math.round((Number(b.spent ?? 0) / Number(b.limit)) * 100))),
      resetsAt: toIso(b.resetsAt),
    }));

  if (!go && !budgets.length) return null;
  return {
    workspace: d.workspace?.name ?? d.workspace?.id ?? null,
    go,
    budgets,
    error: null,
  };
}

export async function fetchOpencodeUsage(exec, on) {
  try {
    const res = await exec("sh", ["-c", OPENCODE_LIMITS_CMD], on ? { timeout: 15000, on } : { timeout: 15000 });
    if (res.code === 127 || /not found|ENOENT|no such file/i.test(res.stderr ?? "")) return null;
    if (res.code !== 0) {
      return { error: (res.stderr ?? "").trim().split("\n")[0] || "opencode usage failed" };
    }
    try {
      return parseOpencodeUsage(res.stdout);
    } catch (e) {
      return { error: String(e || "Failed to parse OpenCode usage") };
    }
  } catch (e) {
    if (/not found|ENOENT|no such file/i.test(String(e))) return null;
    return { error: String(e || "Failed to fetch OpenCode usage") };
  }
}
