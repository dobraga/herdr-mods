// Pure helpers for the plugin / MCP on-off state. No I/O, no exec, never throws.
// State is read from the F records the scan already collects (parseRecords output):
//   settings.json (global), <cwd>/.claude/settings.json and settings.local.json (project), ~/.claude.json.

export const SCOPES = ["user", "project", "local"];
export const TOGGLE_DISARM_MS = 8000;

export const MCP_HINT = "Claude Code has no CLI to disable a server: use /mcp in a Claude session (per project)";
export const MCP_COPY = "/mcp";
export const PROJECT_SCOPE_HINT = "edits .claude/settings.json (committed)";
export const SCOPE_LABEL = {
  user: "user · all projects",
  project: "project · team, committed file",
  local: "local · only me, here",
};

const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const asArr = (v) => (Array.isArray(v) ? v : []);
const tryJson = (t) => { try { return JSON.parse(t); } catch { return null; } };
const fileRecs = (records) => asArr(records).filter((r) => isObj(r) && r.t === "F");

// The parsed settings object of each scope (null when absent or not JSON).
function settingsByScope(records) {
  const out = { user: null, project: null, local: null };
  for (const r of fileRecs(records)) {
    if (r.kind !== "mcp-json" || r.tool !== "claude") continue;
    const key = r.scope === "global" && r.label === "settings.json" ? "user"
      : r.scope === "project" && r.label === "settings.json" ? "project"
      : r.scope === "project" && r.label === "settings.local.json" ? "local" : null;
    if (key) out[key] = tryJson(r.content);
  }
  return out;
}

function claudeJsonProject(records, cwd) {
  for (const r of fileRecs(records)) {
    if (r.kind !== "claude-json") continue;
    const p = tryJson(r.content)?.projects?.[cwd];
    if (isObj(p)) return p;
  }
  return null;
}

const idOf = (plugin) => (typeof plugin === "string" ? plugin : plugin?.id ?? `${plugin?.name ?? ""}@${plugin?.marketplace ?? ""}`);
const normScope = (s) => (s === "project" || s === "local" ? s : "user");

/** plugin: an inv.plugins row ({name, marketplace, scope}) or an "name@marketplace" id. */
export function pluginState(records, cwd, plugin) {
  const id = idOf(plugin);
  const sets = settingsByScope(records);
  const values = {};
  for (const s of SCOPES) {
    const v = sets[s]?.enabledPlugins?.[id];
    values[s] = typeof v === "boolean" ? v : null;
  }
  const winner = ["local", "project", "user"].find((s) => values[s] !== null) ?? null;
  return {
    id,
    values,
    installScope: normScope(plugin?.scope),
    effective: winner ? values[winner] : true,
    winner,
  };
}

/** Scopes at or above the install scope (user install: user/project/local; project: project/local; local: local). */
export function scopeChoices(state) {
  const i = SCOPES.indexOf(state?.installScope);
  return SCOPES.slice(i < 0 ? 0 : i);
}

/** What CLI auto-detect would touch. */
export const defaultScope = (state) => state?.winner ?? state?.installScope ?? "user";

// Plugin rows carry only the plugin name as label: off when every installed marketplace key of that name is off.
function pluginOffByName(records, cwd, label) {
  const sets = settingsByScope(records);
  const keys = new Set();
  for (const s of SCOPES) for (const k of Object.keys(isObj(sets[s]?.enabledPlugins) ? sets[s].enabledPlugins : {})) if (k.split("@")[0] === label) keys.add(k);
  if (!keys.size) return false;
  return [...keys].every((k) => !pluginState(records, cwd, k).effective);
}

/** MCP row => {off, why}. */
export function mcpState(records, cwd, row) {
  if (!isObj(row)) return { off: false, why: "" };
  const name = String(row.name ?? "");
  const isPlugin = row.scope === "plugin";
  if (isPlugin && (row.pluginOff || pluginOffByName(records, cwd, row.label))) return { off: true, why: "plugin disabled" };
  const proj = claudeJsonProject(records, cwd);
  const names = isPlugin ? [name, `plugin:${row.label}:${name}`] : [name];
  if (asArr(proj?.disabledMcpServers).some((n) => names.includes(n))) return { off: true, why: "disabled for this project (/mcp)" };
  if (row.scope === "project" && row.label === ".mcp.json") {
    const sets = settingsByScope(records);
    const rejected = [...SCOPES.map((s) => sets[s]?.disabledMcpjsonServers), proj?.disabledMcpjsonServers].some((l) => asArr(l).includes(name));
    if (rejected) return { off: true, why: "rejected (.mcp.json)" };
  }
  if (row.disabled === true) return { off: true, why: "disabled in config" };
  return { off: false, why: "" };
}

/**
 * Returns a NEW inv (inputs are not mutated): plugins gain enabled/state/choices/defaultScope;
 * skill and MCP rows of a disabled plugin gain pluginOff; MCP rows gain off/why.
 */
export function annotate(inv, records, cwd) {
  const plugins = asArr(inv?.plugins).map((p) => {
    const state = pluginState(records, cwd, p);
    return { ...p, enabled: state.effective, state, choices: scopeChoices(state), defaultScope: defaultScope(state) };
  });
  const offNames = new Set(plugins.filter((p) => !p.enabled).map((p) => p.name));
  const pluginOff = (r) => r?.scope === "plugin" && offNames.has(r.label);
  const skills = asArr(inv?.skills).map((r) => (pluginOff(r) ? { ...r, pluginOff: true } : r));
  const mcps = asArr(inv?.mcps).map((r) => {
    const row = pluginOff(r) ? { ...r, pluginOff: true } : r;
    return { ...row, ...mcpState(records, cwd, row) };
  });
  return { ...(isObj(inv) ? inv : {}), skills, mcps, plugins };
}

/**
 * Two-step confirm with scope selection. state: null | {id, enable, scope, choices, at}.
 * ev: {type:"open", id, enable, choices, scope} | {type:"scope", scope} | {type:"confirm"} | {type:"cancel"}.
 * Returns {state, run}; run is {id, enable, scope} only on a confirm of an armed, unexpired state.
 * An armed state older than TOGGLE_DISARM_MS counts as null (the caller can also use toggleExpired for a timer tick).
 */
export function toggleClick(state, ev, now = Date.now()) {
  const cur = state && now - state.at < TOGGLE_DISARM_MS ? state : null;
  switch (ev?.type) {
    case "open": {
      if (!ev.id) return { state: null, run: null };
      const choices = asArr(ev.choices).filter((s) => SCOPES.includes(s));
      if (!choices.length) return { state: null, run: null };
      const scope = choices.includes(ev.scope) ? ev.scope : choices[0];
      return { state: { id: ev.id, enable: !!ev.enable, scope, choices, at: now }, run: null };
    }
    case "scope":
      if (!cur || !cur.choices.includes(ev.scope)) return { state: cur, run: null };
      return { state: { ...cur, scope: ev.scope, at: now }, run: null };
    case "confirm":
      return cur ? { state: null, run: { id: cur.id, enable: cur.enable, scope: cur.scope } } : { state: null, run: null };
    default:
      return { state: null, run: null };
  }
}

/** True when an armed state should be dropped (8 s disarm). */
export const toggleExpired = (state, now = Date.now()) => !!state && now - state.at >= TOGGLE_DISARM_MS;

export const pluginToggleArgs = (id, enable, scope) => ["plugin", enable ? "enable" : "disable", String(id), "--scope", String(scope), "--json"];

/** Text shown after a successful toggle. */
export function toggleSuccessText(id, enable, scope) {
  const name = String(id ?? "").split("@")[0];
  return `${enable ? "Enabled" : "Disabled"} ${name} (scope: ${scope}). Running Claude sessions: run /reload-plugins; new sessions pick it up.`;
}

/**
 * Result of `claude plugin enable|disable --json` => {ok, message}. Reads the last JSON line of stdout.
 * ok / failureCode already_in_goal_state is success; exit 0 with no JSON is also success.
 * Otherwise message is `<id>: <message | stderr first line | exit N>`.
 */
export function parseToggleResult(stdout, code, id = "", stderr = "") {
  let j = null;
  const lines = String(stdout ?? "").split("\n").map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0 && !j; i--) {
    const v = lines[i].startsWith("{") ? tryJson(lines[i]) : null;
    if (isObj(v)) j = v;
  }
  // The real CLI (claude 2.1.332) prints {"command","outcome":"ok","plugin","pluginId","scope","message"} on success
  // and {"outcome":"failed","failureCode",...,"alreadyInGoalState"} on failure; `ok` is kept for older fixtures.
  if (j?.outcome === "ok" || j?.ok === true || j?.alreadyInGoalState === true || j?.failureCode === "already_in_goal_state") return { ok: true, message: "" };
  if (!j && code === 0) return { ok: true, message: "" };
  const err = String(stderr ?? "").split("\n").map((l) => l.trim()).find(Boolean);
  const why = (typeof j?.message === "string" && j.message) || err || `exit ${code ?? "?"}`;
  return { ok: false, message: id ? `${id}: ${why}` : why };
}
