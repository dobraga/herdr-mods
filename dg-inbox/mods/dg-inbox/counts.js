// The Inbox badge's numbers. Pure.
import { needsYouCount } from "./items.js";

/** `items`: the Inbox's rows; `alerts`: the cards array of shared("agents.alerts") (every undismissed card, not only the drawn ones); `profile`: the active profile or null. */
export function inboxCounts({ items, alerts, profile = null }) {
  return { needsYou: needsYouCount(items ?? [], profile), alerts: Array.isArray(alerts) ? alerts.length : 0 };
}
