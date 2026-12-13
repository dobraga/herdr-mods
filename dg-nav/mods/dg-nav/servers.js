// The server switcher of the chat shape, pure (tested in Node): which machines the bar offers,
// their letters and pending counts, and the value dg-nav writes to shared("space-folders.machine")
// (the key dg-agents, dg-tasks, dg-status-bar, dg-inbox, dg-prs and dg-herd read; "" is this
// computer, null is no filter). main.js draws the button and the popup and runs the picks.

// This computer first (name ""), then each named machine of machines() and each space.machine,
// unique and sorted. `online` = its machines() layout is not "unavailable" (a machine known only
// from a space counts as online); `projects` = its spaces in spaces().
export function serverChoices(machineList, spaceList) {
  const ms = Array.isArray(machineList) ? machineList : [];
  const sp = Array.isArray(spaceList) ? spaceList : [];
  const names = [...new Set([...ms.map((m) => m?.name), ...sp.map((s) => s?.machine)].filter(Boolean))].sort();
  return ["", ...names].map((name) => {
    const m = ms.find((x) => (x?.name ?? "") === name);
    return {
      name,
      label: name || "This computer",
      letters: lettersOf(name),
      online: m?.layout !== "unavailable",
      projects: sp.filter((s) => (s?.machine ?? "") === name).length,
    };
  });
}

// Two letters for the button and the popup tiles: `PC` for this computer, else the first two letters
// (or digits) of the name, upper case.
export function lettersOf(name) {
  if (!name) return "PC";
  const s = String(name);
  return (s.replace(/[^a-z0-9]/gi, "").slice(0, 2) || s.slice(0, 2)).toUpperCase();
}

const n = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

// The blocked agents of one machine in shared("herd.blocked") ({"": n, vps: m}).
export const pendingOf = (map, name) => n(map?.[name ?? ""]);

// The blocked agents on every machine but `sel` (null is this computer): the button's count pill.
export function othersPending(map, sel) {
  if (!map || typeof map !== "object") return 0;
  const cur = sel ?? "";
  return Object.entries(map).reduce((sum, [k, v]) => (k === cur ? sum : sum + n(v)), 0);
}

// The value to write to space-folders.machine when `name` is picked: its name with 2+ choices, null
// (no filter) with one; null as well when it is unknown or offline (main.js does nothing then).
export function pickValue(choices, name) {
  const list = Array.isArray(choices) ? choices : [];
  const c = list.find((x) => x.name === (name ?? ""));
  if (!c || !c.online) return null;
  return list.length > 1 ? c.name : null;
}

// Follow focus (the 500 ms timer): the new key value when the active space's machine (`?? ""`)
// differs from the previous tick's and there are 2+ choices, else undefined (write nothing, so a
// machine picked with no space on it stays selected until a space there is selected).
export function followFocus(choices, prevMachine, activeMachine) {
  if (!Array.isArray(choices) || choices.length < 2) return undefined;
  return activeMachine !== prevMachine ? activeMachine : undefined;
}

// The profiles a machine offers in the profile switcher: shared("space-folders")[machine].profiles, else this computer's, else Personal and Work.
export const DEFAULT_PROFILES = [{ id: "personal", name: "Personal" }, { id: "work", name: "Work" }];
export const profileList = (all, machine) => all?.[machine ?? ""]?.profiles ?? all?.[""]?.profiles ?? DEFAULT_PROFILES;

// The profile in use: `cur` when the machine offers it, else the first one (there is no "all").
export function currentProfile(profiles, cur) {
  const ids = (Array.isArray(profiles) ? profiles : []).map((p) => p.id);
  return ids.includes(cur) ? cur : (ids[0] ?? null);
}

// The next profile in the cycle, back to the first after the last.
export function nextProfile(profiles, cur) {
  const ids = (Array.isArray(profiles) ? profiles : []).map((p) => p.id);
  if (!ids.length) return null;
  return ids[(ids.indexOf(currentProfile(profiles, cur)) + 1) % ids.length];
}

// The button's letters: the first two letters of the profile's name.
export const profileLetters = (profiles, cur) => {
  if (!cur) return "--";
  const name = (profiles ?? []).find((p) => p.id === cur)?.name ?? cur;
  return String(name).slice(0, 2).toUpperCase();
};
