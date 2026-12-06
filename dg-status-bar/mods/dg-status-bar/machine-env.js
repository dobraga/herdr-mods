// Pure helpers: make the system stats, usage and agent count follow the machine picked in dg-spaces
// (shared "space-folders.machine": "" or missing is this computer, a name is a remote machine).
export const machineOn = (sel) => (typeof sel === "string" && sel ? sel : null);

export function machineEnv(env, on, mac) {
  if (!on) return env;
  return {
    ...env,
    mac,
    exec: (cmd, args, opts = {}) => env.exec(cmd, args, { ...opts, on }),
    readTextFile: (path, opts = {}) => env.readTextFile(path, { ...opts, on }),
  };
}

export const agentsOn = (list, sel) =>
  typeof sel === "string" ? list.filter((a) => (a.address.includes("/") ? a.address.split("/")[0] : "") === sel) : list;

export const forgeStale = (state, on) => Boolean(state) && (state.machine ?? "") !== (on ?? "");

export function forgeFailure(on, message, prev) {
  return {
    machine: on ?? "",
    prs: [],
    byBranch: {},
    summaryByProfile: {},
    configuredProfiles: [],
    errors: {},
    events: [],
    helperError: String(message || "forge-helper failed"),
    pollIntervalSec: prev?.pollIntervalSec ?? 90,
    updatedAt: new Date().toISOString(),
  };
}
