// Settings > Files > "Ignored names": hides entries in the tree by name.
// keep in sync with dg-file-picker/mods/dg-file-picker/quick-open.js ignoreFilter
const DEFAULT_IGNORE = ["*.pyc", "__pycache__", ".venv", "venv", "node_modules", ".git", ".DS_Store", ".mypy_cache", ".pytest_cache", ".ruff_cache"];

// hiddenBy(settings) -> (name) => true when the entry must be hidden.
export function hiddenBy(settings) {
  if (settings?.ignoreEverywhere === false) return () => false;
  const list = settings?.quickOpenIgnore;
  const pats = (Array.isArray(list) ? list : DEFAULT_IGNORE).map((x) => String(x).trim().replace(/\/+$/, "")).filter(Boolean);
  const names = new Set(), globs = [];
  for (const x of pats) {
    if (x.includes("*")) globs.push(new RegExp("^" + x.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$"));
    else names.add(x);
  }
  return (name) => names.has(name) || globs.some((g) => g.test(name));
}
