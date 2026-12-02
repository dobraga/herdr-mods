// Pure helpers for "open at line" (no herdr or gpui imports, so node can test them).
// A jump is {path, line, query, seq}: `line` is 1-based, `query` the literal text to put in the find bar
// (dg-file-view's find is a case-insensitive literal search), `seq` tells one request from the next.
// It travels in the slot (`file-view.slots[slotId].jump`) so a tab that is already open sees it; `path` is
// kept so a preview slot retargeted to another file (other fields kept by Object.assign) does not apply it.

// Top-level `line` / `query` props -> a jump for `path`, or null when neither is given.
// `seq` is passed in (main.js uses Date.now()) so this stays pure.
export function jumpFromProps(p, seq) {
  if (!p || typeof p.path !== "string" || !p.path) return null;
  const line = Number(p.line);
  const hasLine = Number.isFinite(line) && line > 0;
  const query = typeof p.query === "string" ? p.query : "";
  if (!hasLine && !query) return null;
  return { path: p.path, line: hasLine ? Math.floor(line) : 0, query, seq };
}

// The slot's jump when it is still to be applied: it has a seq other than the last one applied, and it
// belongs to the file the slot shows now. Otherwise null.
export function pendingJump(slot, appliedSeq) {
  const j = slot?.jump;
  if (!j || typeof j !== "object" || j.seq == null) return null;
  if (j.seq === appliedSeq) return null;
  if (j.path !== slot.path) return null;
  return j;
}

// UTF-16 offset of the start of 1-based `line` in `lines`, the file split on "\n" (the same split main.js
// uses for the find list, so a CRLF line keeps its "\r" and counts it). Each line adds its length + 1 for
// the "\n". Line 0, negative, missing or NaN -> 0; past the end -> the start of the last line.
export function lineStart(lines, line) {
  const n = Array.isArray(lines) ? lines.length : 0;
  const want = Math.floor(Number(line));
  if (!n || !Number.isFinite(want) || want < 1) return 0;
  const last = Math.min(want, n) - 1;
  let offset = 0;
  for (let i = 0; i < last; i++) offset += (lines[i] ?? "").length + 1;
  return offset;
}

// `slots` with the `jump` field removed from slot `id` only. Returns the same object when there is nothing
// to remove (no slot, no jump, or `seq` given and the stored jump is a newer one), so callers can skip
// setShared on identity.
export function consumeJump(slots, id, seq) {
  const slot = slots?.[id];
  if (!slot || !("jump" in slot)) return slots;
  if (seq !== undefined && slot.jump?.seq !== seq) return slots;
  const { jump: _drop, ...rest } = slot;
  return { ...slots, [id]: rest };
}
