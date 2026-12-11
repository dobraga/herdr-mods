// Pure OpenCode usage limits fetcher and parser (no gpui-kit or herdr imports).

const OPENCODE_BIN =
  'b=""; b=$(command -v opencode 2>/dev/null) || for p in "$HOME/.opencode/bin/opencode" "$HOME/.local/bin/opencode" /opt/homebrew/bin/opencode /usr/local/bin/opencode; do [ -x "$p" ] && b="$p" && break; done; ' +
  '[ -x "$b" ] || { echo "opencode not found" >&2; exit 127; }; ';

// Shell command for one OpenCode server request, against the running service or a private one.
export function opencodeApiCmd(path) {
  const q = `"${path}"`;
  return `${OPENCODE_BIN}"$b" api GET ${q} 2>/dev/null || exec "$b" api --standalone GET ${q}`;
}

export const OPENCODE_LIMITS_CMD = opencodeApiCmd("/api/experimental/usage/limits");
export const OPENCODE_CREDENTIALS_CMD = opencodeApiCmd("/api/credential");

// The Console's per-member Go status. The public /inference/go/v1/usage route reports the
// workspace's Go meters, which stay at zero on Go Teams (one allowance per member), and floors
// each percent, so a 0.5% week reads 0 there. This one keeps the member's meters and one decimal.
export const OPENCODE_GO_STATUS_URL = "https://opencode.ai/console/api/go/status";

function toIso(ms) {
  return typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : null;
}

// resetsAt comes as epoch ms from the OpenCode server and as ISO 8601 from the Console.
function asIso(v) {
  if (typeof v === "string" && v) return v;
  return toIso(Number(v));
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

// The signed-in OpenCode OAuth credential, from the server's own /api/credential: the Console
// status needs its access token and org id, exactly what the CLI's login already stored.
export function opencodeConsoleAuth(raw) {
  try {
    const rows = JSON.parse(raw)?.data;
    const row = (Array.isArray(rows) ? rows : []).find(
      (r) => r?.integrationID === "opencode" && r?.value?.type === "oauth" && typeof r.value.access === "string",
    );
    const token = row?.value?.access;
    const orgID = row?.value?.metadata?.orgID;
    if (!token?.startsWith("st_") || typeof orgID !== "string" || !orgID) return null;
    return { token, orgID };
  } catch {
    return null;
  }
}

function consoleMeter(m) {
  const limit = Number(m?.limitMicroCents ?? 0);
  const used = Number(m?.usedMicroCents ?? 0);
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(used)) return null;
  return {
    percent: Math.max(0, Math.min(100, Math.round((used / limit) * 1000) / 10)),
    limited: false,
    resetsAt: asIso(m?.resetsAt),
  };
}

export function parseOpencodeGoStatus(raw) {
  const d = JSON.parse(raw);
  const meters = d?.access?.meters;
  if (!meters) return null;
  const go = {
    rolling: consoleMeter(meters.fiveHour),
    weekly: consoleMeter(meters.week),
    monthly: consoleMeter(meters.month),
  };
  if (!go.rolling && !go.weekly && !go.monthly) return null;
  return { plan: typeof d?.product === "string" ? d.product : null, go };
}

async function fetchLimits(exec, on) {
  try {
    const res = await exec("sh", ["-c", OPENCODE_LIMITS_CMD], on ? { timeout: 15000, on } : { timeout: 15000 });
    if (res.code === 127 || /not found|ENOENT|no such file/i.test(res.stderr ?? "")) return { missing: true };
    if (res.code !== 0) return { error: (res.stderr ?? "").trim().split("\n")[0] || "opencode usage failed" };
    try {
      return parseOpencodeUsage(res.stdout) ?? { empty: true };
    } catch (e) {
      return { error: String(e || "Failed to parse OpenCode usage") };
    }
  } catch (e) {
    if (/not found|ENOENT|no such file/i.test(String(e))) return { missing: true };
    return { error: String(e || "Failed to fetch OpenCode usage") };
  }
}

async function fetchConsoleGo(exec, on, fetchImpl) {
  try {
    const res = await exec("sh", ["-c", OPENCODE_CREDENTIALS_CMD], on ? { timeout: 10000, on } : { timeout: 10000 });
    if (res.code !== 0) return null;
    const auth = opencodeConsoleAuth(res.stdout);
    if (!auth) return null;
    const r = await fetchImpl(OPENCODE_GO_STATUS_URL, {
      headers: { Authorization: `Bearer ${auth.token}`, "x-org-id": auth.orgID, Accept: "application/json" },
    });
    if (!r?.ok) return null;
    return parseOpencodeGoStatus(await r.text());
  } catch {
    return null;
  }
}

export async function fetchOpencodeUsage(exec, on, fetchImpl = globalThis.fetch) {
  const [limits, consoleGo] = await Promise.all([fetchLimits(exec, on), fetchConsoleGo(exec, on, fetchImpl)]);
  if (consoleGo?.go) {
    return {
      workspace: limits?.workspace ?? null,
      go: consoleGo.go,
      budgets: limits?.budgets ?? [],
      plan: consoleGo.plan,
      error: null,
    };
  }
  if (limits?.missing || limits?.empty) return null;
  return limits;
}
