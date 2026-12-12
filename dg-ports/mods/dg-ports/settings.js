// Settings of dg-ports, saved by Settings > Ports in data/dg-ports/settings.json and shared as "ports.settings".
export const INTERVALS = [2, 4, 10];
export function portsSettings(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  return { enabled: o.enabled !== false, interval: INTERVALS.includes(o.interval) ? o.interval : 4 };
}
export function parsePortsSettings(text) {
  try { return portsSettings(JSON.parse(text || "{}")); } catch { return portsSettings(null); }
}
