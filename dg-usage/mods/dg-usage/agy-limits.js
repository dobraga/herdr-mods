// agy-limits.js: Antigravity plan limits from `agy usage --json`. Pure, no imports.
//
// Shape confirmed against one real run on 2026-12-11 (exit 0, about 3 s; key names only recorded here):
//   { conversation_id, status: "SUCCESS", response, duration_seconds, num_turns,
//     usage: { input_tokens, output_tokens, thinking_tokens, cache_read_tokens, total_tokens },   <- ignored
//     command: { name: "usage", data: { description, groups: [
//       { name: "Gemini Models" | "Claude and GPT models", description?, buckets: [
//         { id, name: "Weekly Limit Remaining" | "Five Hour Limit Remaining", description?,
//           window: "weekly" | "5h", remaining_fraction: number (0..1, an int 1 when full), reset_time?: ISO } ] } ] } } }
// `reset_time` was missing on one bucket and `disabled` on all of them, so both are optional here.

/** [{group, window, pctUsed, resetsAt, disabled}] (pctUsed = 100 minus the remaining percent), or null on any
 *  non-SUCCESS status or unparsable input. */
export function parseAgyUsage(text) {
  let d;
  try {
    d = JSON.parse(text ?? "");
  } catch {
    return null;
  }
  if (d?.status !== "SUCCESS") return null;
  const groups = d?.command?.data?.groups;
  if (!Array.isArray(groups)) return null;
  const rows = [];
  for (const g of groups) {
    for (const b of Array.isArray(g?.buckets) ? g.buckets : []) {
      const f = b?.remaining_fraction;
      if (typeof f !== "number" || !Number.isFinite(f)) continue;
      const used = 100 - f * 100;
      rows.push({
        group: String(g.name ?? "Antigravity"),
        window: String(b.window ?? b.name ?? ""),
        pctUsed: Math.max(0, Math.min(100, Math.round(used * 10) / 10)),
        resetsAt: typeof b.reset_time === "string" ? b.reset_time : null,
        disabled: b.disabled === true,
      });
    }
  }
  return rows;
}

const LABELS = { "5h": "Five Hour", weekly: "Weekly" };
export const windowLabel = (w) => LABELS[w] ?? String(w ?? "");
