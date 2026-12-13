// The Chat model, pure (tested with node:test; no herdr import): the rows of the Chat list (one per space on the selected
// machine, its agents most urgent first), the blocked count per machine, ages, the muted line of a row and the centre
// header's fields. list.js and header.js read Herdr and draw the result.

import { lastResponse } from "./chat.js";

export const URGENCY = ["blocked", "done", "working", "idle"];
export const STATE_LABEL = { blocked: "Blocked", done: "Waiting", working: "Working", idle: "Idle" };

// The machine an agent address belongs to: `vps/t7` is on `vps`, `t7` is on this computer (""). The rule of dg-agents machine.js.
export const agentMachine = (address) => (typeof address === "string" && address.includes("/") ? address.split("/")[0] : "");

const rank = (a) => { const i = URGENCY.indexOf(a?.status); return i < 0 ? URGENCY.length : i; };
const sinceOf = (a) => (Number.isFinite(a?.since) ? a.since : -Infinity);
// Most urgent first; within a state the newest `since` first (a null `since` last).
const byUrgency = (x, y) => rank(x) - rank(y) || sinceOf(y) - sinceOf(x) || 0;

// Rows of the Chat list: every space on the machine `sel` (a non-string, null or unset, means every machine; a space's
// machine null is ""), with the agents on that machine (address prefix) whose `space` is that space's id.
// Row: {space, name, folder, machine, branch, agents, lead}; `lead` is the first agent, null with none.
// Rows with a lead come first, by the lead's rank and then the lead's newest `since`; spaces with no agent last, in input order.
export function projectsOf(spaces, agents, sel) {
  const filter = typeof sel === "string";
  const list = (Array.isArray(spaces) ? spaces : []).filter((s) => s && (!filter || (s.machine ?? "") === sel));
  const bySpace = new Map();
  for (const a of Array.isArray(agents) ? agents : []) {
    if (!a?.address || (filter && agentMachine(a.address) !== sel)) continue;
    const key = String(a.space ?? "");
    if (!bySpace.has(key)) bySpace.set(key, []);
    bySpace.get(key).push(a);
  }
  const rows = list.map((s) => {
    const agentsOf = [...(bySpace.get(String(s.id)) ?? [])].sort(byUrgency);
    return { space: s.id, name: s.name ?? "", folder: s.folder ?? "", machine: s.machine ?? "", branch: s.branch ?? null, agents: agentsOf, lead: agentsOf[0] ?? null };
  });
  const withLead = rows.filter((r) => r.lead).sort((p, q) => byUrgency(p.lead, q.lead));
  return [...withLead, ...rows.filter((r) => !r.lead)];
}

// Blocked agents per machine, from every agent (not only the selected machine): {"": 2, vps: 1}. Machines with none are left out.
export function blockedByMachine(agents) {
  const out = {};
  for (const a of Array.isArray(agents) ? agents : []) {
    if (a?.status !== "blocked") continue;
    const m = agentMachine(a.address);
    out[m] = (out[m] ?? 0) + 1;
  }
  return out;
}

// The time since `since` (epoch ms): "now" under a minute, then "5m", "2h", "3d". A missing `since` gives "".
export function ageOf(since, now) {
  if (!Number.isFinite(since)) return "";
  const m = Math.floor(Math.max(0, now - since) / 60_000);
  return m < 1 ? "now" : m < 60 ? `${m}m` : m < 1440 ? `${Math.floor(m / 60)}h` : `${Math.floor(m / 1440)}d`;
}

// The muted line of a row: "idle" for an idle lead; else the first line of its last answer (live.chat), else the last
// screen line (live.line), else the state label. No lead gives "No agent".
export function rowLine(lead, live) {
  if (!lead) return "No agent";
  if (lead.status === "idle") return "idle";
  const first = lastResponse(live?.chat?.messages ?? []).split("\n")[0].trim();
  return first || live?.line || STATE_LABEL[lead.status] || String(lead.status ?? "");
}

// The machine as people read it: "" or null is this computer.
export const machineLabel = (name) => (typeof name === "string" && name ? name : "This PC");

// The centre header of the active tab: the agent's icon and state, the space name, the tab name (else the program name)
// and a line `State · age · branch · PR #n · machine`. With no agent: the space name and "No agent in this tab".
export function headerOf({ agent = null, space = null, pane = null, pr = null, now = 0 } = {}) {
  const title = space?.name ?? agent?.space_name ?? "";
  if (!agent) return { icon: null, tint: false, status: null, title, subtitle: "No agent in this tab", meta: [] };
  const meta = [
    STATE_LABEL[agent.status] ?? String(agent.status ?? ""),
    ageOf(agent.since, now),
    pane?.branch ?? "",
    pr ? `PR #${pr.number}` : "",
    machineLabel(space?.machine ?? agentMachine(agent.address)),
  ].filter(Boolean);
  return {
    icon: agent.program?.icon ?? null,
    tint: Boolean(agent.program?.tint),
    status: agent.status ?? null,
    title,
    subtitle: agent.tab_name || agent.program?.name || "",
    meta,
  };
}

// The letter avatar of a project: up to two letters (first letters of the first two words, else the first two letters) and a stable colour slot 0-5 from the name.
export function letterTile(name) {
  const text = String(name ?? "").trim();
  const words = text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const letters = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] ?? "?").slice(0, 2)).toUpperCase();
  let h = 0;
  for (const c of text.toLowerCase()) h = (h * 31 + c.codePointAt(0)) >>> 0;
  return { letters, slot: h % 6 };
}

const baseOf = (p) => String(p ?? "").replace(/[\\/]+$/, "").split(/[\\/]/).pop();

// Saved folders of a machine (`entry` = shared("space-folders")[machine]: {list: [{id, name, path, profile?}], of: {localSpaceId: folderId}}) with a start
// path and no open space: not in `of` for any of `spaces`, and no space whose folder ends the same. `profile` (or null) keeps that profile's folders.
export function closedFolders(spaces, entry, profile) {
  const first = firstProfile(entry);
  const list = Array.isArray(entry?.list) ? entry.list : [];
  const of = entry?.of ?? {};
  const open = new Set();
  const bases = new Set();
  for (const sp of Array.isArray(spaces) ? spaces : []) {
    const local = sp.machine && String(sp.id).startsWith(sp.machine + "/") ? String(sp.id).slice(sp.machine.length + 1) : String(sp.id);
    if (of[local]) open.add(of[local]);
    if (sp.folder) bases.add(baseOf(sp.folder));
  }
  return list
    .filter((f) => f?.path && !open.has(f.id) && !bases.has(baseOf(f.path)) && (!profile || (f.profile ?? first) === profile))
    .map((f) => ({ id: f.id, name: f.name || baseOf(f.path), path: f.path }));
}

// A space or folder with no profile belongs to the machine's first profile, so a profile filter never hides it.
export const firstProfile = (entry) => entry?.profiles?.[0]?.id ?? "personal";

// The profile of a space (dg-spaces' rule): its folder's profile, else its own entry in `spaceProfiles`, else the first profile. `entry` = shared("space-folders")[machine].
export function profileOfSpace(entry, space) {
  const local = space?.machine && String(space.id).startsWith(space.machine + "/") ? String(space.id).slice(space.machine.length + 1) : String(space?.id ?? "");
  const fid = entry?.of?.[local];
  return (fid ? (entry?.list ?? []).find((f) => f.id === fid)?.profile : entry?.spaceProfiles?.[local]) ?? firstProfile(entry);
}
