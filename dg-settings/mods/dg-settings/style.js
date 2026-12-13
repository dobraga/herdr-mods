// Pure helpers of the Style page (no imports, so node tests load them).

const CORNERS = ["square", "soft", "round"];
const DENSITIES = ["compact", "default", "comfortable"];
const HEADERS = ["tile", "plain"];
const FRAMES = ["card", "flat"];
const SURFACES = ["background", "chrome", "surface", "raised"];

// The rail and strip icons that can be hidden: a copy of dg-nav's ITEMS ids, labels and keys (mods cannot import each other).
export const NAV_ITEMS = [
  { id: "spaces", label: "Spaces", key: 1 },
  { id: "files", label: "Files", key: 2 },
  { id: "git", label: "Git", key: 3 },
  { id: "tasks", label: "Tasks", key: 4 },
  { id: "inbox", label: "Inbox", key: 5 },
  { id: "notes", label: "Notes", key: "n" },
  { id: "dashboard", label: "Dashboard", key: 6 },
  { id: "usage", label: "Usage", key: 7 },
  { id: "skills", label: "Skills", key: 8 },
];

// The unique item ids of an array, in NAV_ITEMS order; unknown ids and non-arrays give [].
export function cleanNavHidden(raw) {
  if (!Array.isArray(raw)) return [];
  return NAV_ITEMS.map((i) => i.id).filter((id) => raw.includes(id));
}

// `list` cleaned, with `id` added when absent or removed when present (an unknown id changes nothing).
export function toggleNavHidden(list, id) {
  const cur = cleanNavHidden(list);
  if (!NAV_ITEMS.some((i) => i.id === id)) return cur;
  return cleanNavHidden(cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]);
}

export const STYLE_KEYS = ["corners", "density", "header", "frame", "surface", "navHidden"];

// The Look presets of the Style page: each sets the five panel keys at once. workbench = look.js styleOf defaults.
export const THEMES = {
  workbench: { corners: "soft", density: "default", header: "tile", frame: "card", surface: "background" },
  herdr: { corners: "soft", density: "compact", header: "plain", frame: "flat", surface: "chrome" },
};

// The preset whose five keys all equal `s` (a resolved style, as styleOf returns), or null; other keys are ignored.
export function themeOf(s) {
  if (!s || typeof s !== "object") return null;
  for (const [name, p] of Object.entries(THEMES)) if (Object.keys(p).every((k) => s[k] === p[k])) return name;
  return null;
}

// Keeps only the valid corners, density, header, frame and surface of a raw style object (and the hidden nav items).
export function cleanStyle(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  if (CORNERS.includes(raw.corners)) out.corners = raw.corners;
  if (DENSITIES.includes(raw.density)) out.density = raw.density;
  if (HEADERS.includes(raw.header)) out.header = raw.header;
  if (FRAMES.includes(raw.frame)) out.frame = raw.frame;
  if (SURFACES.includes(raw.surface)) out.surface = raw.surface;
  const hidden = cleanNavHidden(raw.navHidden);
  if (hidden.length) out.navHidden = hidden;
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
