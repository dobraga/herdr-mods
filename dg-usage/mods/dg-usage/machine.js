// Per-machine helpers for the Usage page. Pure, no imports.

/**
 * The state of one machine ("" or null = this computer), created empty on first use.
 * @param {Record<string, any>} slots
 * @param {string | null | undefined} on
 */
export function slotOf(slots, on) {
  const k = on ?? "";
  return (slots[k] ??= {
    ledger: null, scanAt: 0, scanning: false, rescan: false, scanError: null,
    agy: { rows: null, okAt: 0, error: null, missing: false }, agyAt: 0, agyBusy: false, names: {}, home: null,
  });
}

/**
 * The status bar's usage data when it was read on the same machine, else {}.
 * @param {any} ud
 * @param {string | null | undefined} on
 */
export function usageFor(ud, on) {
  return (ud?.machine ?? "") === (on ?? "") ? ud : {};
}

/**
 * Agents of one machine: this computer keeps addresses without a "/", a name keeps `<name>/...`.
 * @param {{address?: string}[]} list
 * @param {string | null | undefined} on
 */
export function agentsOn(list, on) {
  return (list ?? []).filter((a) => {
    const addr = String(a?.address ?? "");
    return on ? addr.startsWith(`${on}/`) : !addr.includes("/");
  });
}

/** "this computer" or the machine name. @param {string | null | undefined} on */
export function machineLabel(on) {
  return on ? on : "this computer";
}
