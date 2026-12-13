// Settings of dg-ports, saved by Settings > Status bar > Ports in data/dg-ports/settings.json and shared as "ports.settings".
export const INTERVALS = [2, 4, 10];
export function portsSettings(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  const ignore = Array.isArray(o.ignore) ? [...new Set(o.ignore.map((x) => String(x).trim()).filter(Boolean))] : [];
  return { enabled: o.enabled !== false, interval: INTERVALS.includes(o.interval) ? o.interval : 4, ignore };
}
export function parsePortsSettings(text) {
  try { return portsSettings(JSON.parse(text || "{}")); } catch { return portsSettings(null); }
}
