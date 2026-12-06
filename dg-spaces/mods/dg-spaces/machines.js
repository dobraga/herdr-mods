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

// The machine wanted, or this computer when it is not (yet) a choice.
export const pickMachine = (wanted, choices) => (choices.includes(wanted) ? wanted : "");

// A machine's profiles: its own, else this computer's, else the defaults.
export const profilesFor = (all, machine, defaults) =>
  all[machine ?? ""]?.profiles ?? all[""]?.profiles ?? defaults;
