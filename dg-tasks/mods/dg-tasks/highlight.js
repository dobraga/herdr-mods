// Tiny shell tokenizer for a read-only colored preview of a command. Returns lines of [{ text, kind }]; trailing
// whitespace stays attached to the token so the lines can be laid out as wrapping chips.
const TOKEN = /\s+|#.*|'[^']*'?|"(?:\\.|[^"\\])*"?|\$\{[^}]*\}?|\$[A-Za-z_]\w*|\|\||&&|[|;&]|\d*>>?(?:&\d)?|<|--?[A-Za-z][\w-]*(?:=\S*)?|[^\s|;&<>'"$#]+/y;

export function highlight(command) {
  return String(command ?? "").split("\n").map((line) => {
    const out = [];
    let at = 0, cmd = true;
    TOKEN.lastIndex = 0;
    while (at < line.length) {
      TOKEN.lastIndex = at;
      const m = TOKEN.exec(line);
      const text = m ? m[0] : line[at];
      at += text.length;
      if (/^\s/.test(text)) { if (out.length) out[out.length - 1].text += text; else out.push({ text, kind: "plain" }); continue; }
      let kind = "plain";
      if (text[0] === "#") kind = "comment";
      else if (text[0] === "'" || text[0] === '"') kind = "string";
      else if (text[0] === "$") kind = "var";
      else if (/^(\|\||&&|[|;&])$/.test(text)) kind = "op";
      else if (/^(\d*>>?(&\d)?|<)$/.test(text)) kind = "op";
      else if (/^--?[A-Za-z]/.test(text)) kind = "flag";
      else if (cmd) kind = "cmd";
      if (kind === "op" && /^(\|\||&&|[|;&])$/.test(text)) cmd = true;
      else if (kind !== "op") cmd = false;
      out.push({ text, kind });
    }
    return out;
  });
}
