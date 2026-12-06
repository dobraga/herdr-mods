// Pure helpers for the machine the Settings dialog edits.

// The profile list of machine `m`; falls back to this computer's list, then to `defaults`.
export function profilesOn(sf, m, defaults) {
  const pick = (k) => { const p = sf?.[k]?.profiles; return Array.isArray(p) && p.length ? p : null; };
  const list = pick(m ?? "") ?? pick("") ?? defaults;
  return list.map((x) => ({ ...x }));
}

export const machineLabel = (m) => (m ? m : "This computer");
