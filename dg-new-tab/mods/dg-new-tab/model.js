// The choices of the New tab launcher. Pure.
const LETTERS = { claude: "c", agy: "a", antigravity: "a", codex: "x", pi: "p" };
export const TERMINAL = { id: "terminal", label: "Terminal", icon: "icons/shell.svg", tint: true, letter: "t" };

export function choicesOf(agents) {
  const used = new Set(["t"]);
  const rest = (Array.isArray(agents) ? agents : []).filter((a) => a?.installed && a.agent !== false).map((a) => {
    let letter = LETTERS[a.key] ?? String(a.name ?? a.key ?? "")[0]?.toLowerCase() ?? "";
    if (used.has(letter)) letter = "";
    used.add(letter);
    return { id: a.key, label: a.name ?? a.key, icon: a.icon, tint: a.tint, letter, agent: a };
  });
  return [TERMINAL, ...rest];
}

const ALIAS = { "claude-code": "claude", antigravity: "agy" };
export const norm = (k) => ALIAS[k] ?? k;

