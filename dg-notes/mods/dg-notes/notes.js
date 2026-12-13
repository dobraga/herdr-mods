// Pure helpers for dg-notes (no imports, so Node/Bun tests load it directly).

export const DEFAULT_NOTES_SUBDIR = "data/notes/spaces";

/** Turn a space or machine name into a safe filename slug. */
export function slugify(raw) {
  const normalized = String(raw ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  return normalized
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
}

/** Deterministic Markdown filename for a Herdr space. */
export function noteFileName(space) {
  if (!space || typeof space !== "object") return null;
  const trimmed = String(space.name ?? "").trim();
  const base = trimmed === "~"
    ? "home"
    : slugify(trimmed) || slugify(space.id) || "note";
  const machine = typeof space.machine === "string" && space.machine.trim()
    ? `@${slugify(space.machine) || "remote"}`
    : "";
  return `${base}${machine}.md`;
}

/** Normalize raw notes settings ({ dir }). */
export function cleanNotesSettings(raw) {
  const dir = typeof raw?.dir === "string" ? raw.dir.trim() : "";
  return { dir };
}

/** Resolve the directory where space notes live. */
export function resolveNotesDir(rawSettings, appHomeDir, homeDir) {
  const { dir } = cleanNotesSettings(rawSettings);
  const cleanApp = String(appHomeDir ?? "").replace(/\/+$/, "");
  const cleanHome = String(homeDir ?? "").replace(/\/+$/, "");
  if (!dir) return `${cleanApp}/${DEFAULT_NOTES_SUBDIR}`;
  if (dir === "~") return cleanHome || "/";
  if (dir.startsWith("~/")) return `${cleanHome}/${dir.slice(2)}`.replace(/\/+$/, "") || "/";
  if (dir === "/") return "/";
  return dir.replace(/\/+$/, "");
}

/** True when a writeTextFile error indicates an optimistic-concurrency mismatch. */
export function isConflictError(err) {
  const msg = String(err?.message ?? err ?? "").toLowerCase();
  return msg.includes("stale") || msg.includes("match") || msg.includes("conflict") || msg.includes("expected");
}
