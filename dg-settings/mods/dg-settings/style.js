// Pure helpers of the Style page (no imports, so node tests load them).

const CORNERS = ["square", "soft", "round"];
const DENSITIES = ["compact", "default", "comfortable"];
const HEADERS = ["tile", "plain"];
const FRAMES = ["card", "flat"];
const SURFACES = ["background", "chrome", "surface", "raised"];

// Keeps only the valid corners, density, header, frame and surface of a raw style object.
export function cleanStyle(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  if (CORNERS.includes(raw.corners)) out.corners = raw.corners;
  if (DENSITIES.includes(raw.density)) out.density = raw.density;
  if (HEADERS.includes(raw.header)) out.header = raw.header;
  if (FRAMES.includes(raw.frame)) out.frame = raw.frame;
  if (SURFACES.includes(raw.surface)) out.surface = raw.surface;
  return out;
}

export const isHex = (s) => typeof s === "string" && /^#[0-9a-f]{6}$/i.test(s);

// Herdr's settings.json text: empty counts as {}; invalid JSON or a non-object is { ok: false }.
export function parseSettingsText(text) {
  if (!String(text ?? "").trim()) return { ok: true, value: {} };
  try {
    const v = JSON.parse(text);
    if (v && typeof v === "object" && !Array.isArray(v)) return { ok: true, value: v };
  } catch {}
  return { ok: false };
}

// A copy of the settings with colors.accent set (hex) or removed (null); `colors` goes when it ends up empty.
export function withAccent(obj, hex) {
  const out = { ...obj };
  const colors = { ...(obj?.colors && typeof obj.colors === "object" ? obj.colors : {}) };
  if (hex) colors.accent = hex;
  else delete colors.accent;
  if (Object.keys(colors).length) out.colors = colors;
  else delete out.colors;
  return out;
}
