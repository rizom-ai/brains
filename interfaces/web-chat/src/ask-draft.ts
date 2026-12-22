/** Also inlined into the site box boot, so this must be self-contained.
 * Consume only an explicit, fresh, same-tab handoff for this exact Ask URL.
 * Neither a fragment by itself nor a reload can supply a question. */
export function takeAskDraft(key: string): string {
  const { location, history } = window;
  if (!location.hash.startsWith(`#${key}=`)) return "";
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return "";
    const { target, draft, at } = JSON.parse(raw);
    if (target !== location.href) return "";
    window.sessionStorage.removeItem(key);
    history.replaceState(
      history.state,
      "",
      location.pathname + location.search,
    );
    const age = Date.now() - at;
    return age >= 0 && age < 60000 && typeof draft === "string" ? draft : "";
  } catch {
    // Blocked storage or a malformed handoff must leave Ask usable without prefilling it.
    return "";
  }
}
