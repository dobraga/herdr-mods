// The conversation of an agent's screen, pure (tested with bun): the messages a Claude Code screen shows and its tail.
// main.js reads the screen (hc read --lines N) and draws the result. Own copy: mods do not import each other.

const RULE = /^[─━═]{10,}$/;
const TAIL_LINES = 40;
const MAX_MESSAGES = 30;
const MAX_TEXT = 4000;
const TOOL_FIRST = /^[A-Za-z_][\w.:-]*\(/;

const trimBlank = (lines) => {
  let a = 0;
  let b = lines.length;
  while (a < b && !lines[a].trim()) a++;
  while (b > a && !lines[b - 1].trim()) b--;
  return lines.slice(a, b);
};

// Screen text to { messages: [{ role: "you" | "agent" | "tool", text }], tail }. With two or more rule lines the screen is
// cut at the second last (the input box and the footer go); else all of it is kept.
export function parseChat(screen) {
  const lines = String(screen ?? "").replace(/\r\n/g, "\n").split("\n").map((l) => l.trimEnd());
  const rules = [];
  lines.forEach((l, i) => { if (RULE.test(l.trim())) rules.push(i); });
  const kept = rules.length >= 2 ? lines.slice(0, rules[rules.length - 2]) : lines;
  const tail = trimBlank(kept.slice(-TAIL_LINES)).join("\n");

  const messages = [];
  let cur = null;
  const finish = () => {
    if (!cur) return;
    const { role } = cur;
    const text = trimBlank(cur.lines).join("\n");
    cur = null;
    if (!text) return;
    const first = text.split("\n")[0];
    if (role === "agent" && (TOOL_FIRST.test(first) || first.includes("(ctrl+o to expand)"))) messages.push({ role: "tool", text: first });
    else messages.push({ role, text });
  };
  for (const line of kept) {
    const m = /^(❯|>) (.*)$/.exec(line);
    const a = /^(●|⏺) (.*)$/.exec(line);
    if (m || a) {
      finish();
      cur = { role: m ? "you" : "agent", lines: [(m ?? a)[2]], cut: false };
    } else if (line.trim() && !/^\s/.test(line)) {
      finish();
    } else if (cur) {
      if (cur.cut) continue;
      if (line.trim().startsWith("⎿")) { cur.cut = true; continue; }
      cur.lines.push(line.startsWith("  ") ? line.slice(2) : line.trimStart());
    }
  }
  finish();

  const last = messages.slice(-MAX_MESSAGES).map((x) => (x.text.length > MAX_TEXT ? { ...x, text: x.text.slice(0, MAX_TEXT - 1) + "…" } : x));
  return { messages: last, tail };
}

// The text of the last agent message, "" when there is none.
export function lastResponse(messages) {
  const list = Array.isArray(messages) ? messages : [];
  for (let i = list.length - 1; i >= 0; i--) if (list[i]?.role === "agent") return list[i].text;
  return "";
}

// Messages to thread items: `you` and `agent` messages stay apart; consecutive `tool` messages merge into one
// `{kind: "tools", lines}` group. A non-array gives [].
export function chatItems(messages) {
  const items = [];
  if (!Array.isArray(messages)) return items;
  for (const m of messages) {
    if (m?.role === "tool") {
      const last = items[items.length - 1];
      if (last?.kind === "tools") last.lines.push(m.text);
      else items.push({ kind: "tools", lines: [m.text] });
    } else if (m?.role === "you" || m?.role === "agent") items.push({ kind: m.role, text: m.text });
  }
  return items;
}
