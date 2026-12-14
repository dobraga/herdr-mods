// Which machine the sidebar shows, and whose profiles it lists. Pure (no herdr
// imports) so it can be tested.

// "" is this computer, then every other machine's name, sorted: the ones `hc
// machine ls` lists (already without temporary ones) and any a space is on.
export const machineChoices = (hcMachines, spaceList) => [
  "",
  ...[...new Set([...hcMachines.map((m) => m.name), ...spaceList.map((s) => s.machine)].filter(Boolean))].sort(),
];

// The dropdown only shows when there is a machine besides this computer.
export const showMachinePicker = (choices) => choices.length > 1;

// How the header switches machines: "none" (only this computer), "chips" or "dropdown". setting: "auto"
// (chips with exactly 2 machines, a dropdown with 3 or more), "chips" or "dropdown"; anything else counts as "auto".
export const machineSwitch = (setting, choices) =>
  !showMachinePicker(choices) ? "none"
    : setting === "chips" || setting === "dropdown" ? setting
    : choices.length === 2 ? "chips" : "dropdown";

// A machine chip's text: "Local" for this computer, else the name cut to `max` characters (the hover label has it whole).
export const chipLabel = (name, max = 10) => (!name ? "Local" : name.length > max ? `${name.slice(0, max - 1)}…` : name);

// The machine wanted, or this computer when it is not (yet) a choice.
export const pickMachine = (wanted, choices) => (choices.includes(wanted) ? wanted : "");

// A machine's profiles: its own, else this computer's, else the defaults.
export const profilesFor = (all, machine, defaults) =>
  all[machine ?? ""]?.profiles ?? all[""]?.profiles ?? defaults;

// Whether a folder shows folded. setting "manual" (or anything else): its stored state. "accordion": folded unless it holds
// the active space. The stored state is only read here, never changed by the setting.
export const foldedView = (setting, stored, holdsActive) =>
  setting === "accordion" ? !holdsActive : Boolean(stored);

// Whether the layout puts one picker (kind "server" or "profile") in a dg-nav block (the foot row or the
// icon column): compose.js marks it with content.props[kind] === true, or selector === true for both.
export const pickerElsewhere = (node, kind) =>
  Boolean(node && typeof node === "object" && (
    (node.content?.mod === "dg-nav" && (node.content?.props?.[kind] ?? node.content?.props?.selector) === true)
    || (Array.isArray(node.children) && node.children.some((c) => pickerElsewhere(c, kind)))));
