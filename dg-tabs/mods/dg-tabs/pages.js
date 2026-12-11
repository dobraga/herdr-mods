// Page tabs: pure helpers for the tabs dg-nav lists in `nav.view.pages`.
// navView = {id, pages: [{id, label, icon}], ...}; id is the shown page or "terminals".

export function pageTabs(navView) {
  const id = navView?.id;
  return (navView?.pages ?? []).map((p) => ({ id: p.id, label: p.label ?? p.id, icon: p.icon, preview: Boolean(p.preview), active: id === p.id }));
}

// True when the main area shows one of the listed pages.
export function pageShown(navView) {
  return (navView?.pages ?? []).some((p) => p.id === navView?.id);
}

// tab = {kind: "terminal" | "file" | "page", id, active}. Which dg-nav command a click needs.
export function pageClickAction(tab, shown) {
  if (tab.kind === "page") return shown && tab.active ? "none" : "focus-page";
  return shown ? "terminals" : "none";
}

// "close-page" runs dg-nav.close-page:<id>; "tab.close" closes a terminal or file tab.
export function closeAction(tab) {
  return tab.kind === "page" ? "close-page" : "tab.close";
}

// No terminal tab is drawn active while a page is shown.
export function tabDrawnActive(isActive, shown) {
  return Boolean(isActive) && !shown;
}
