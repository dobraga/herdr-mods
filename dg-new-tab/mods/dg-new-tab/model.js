// The choices of the New tab launcher. Pure.
const LETTERS = { claude: "c", agy: "a", antigravity: "a", codex: "x", pi: "p" };
export const TERMINAL = { id: "terminal", label: "Terminal", icon: "icons/shell.svg", tint: true, letter: "t" };

export function choicesOf(agents) {
  // Known agents keep their letters whatever the order; others take their first letter only if free and a-z (digits pick by row).
  const reserved = new Set(["t", ...Object.values(LETTERS)]);
  const given = new Set(["t"]);
  const rest = (Array.isArray(agents) ? agents : []).filter((a) => a?.installed && a.agent !== false).map((a) => {
    const own = LETTERS[a.key];
    const first = String(a.name ?? a.key ?? "")[0]?.toLowerCase() ?? "";
    let letter = own ?? (/^[a-z]$/.test(first) && !reserved.has(first) ? first : "");
    if (letter && given.has(letter)) letter = "";
    if (letter) given.add(letter);
    return { id: a.key, label: a.name ?? a.key, icon: a.icon, tint: a.tint, letter, agent: a };
  });
  return [TERMINAL, ...rest];
}

const ALIAS = { "claude-code": "claude", antigravity: "agy" };
export const norm = (k) => ALIAS[k] ?? k;

