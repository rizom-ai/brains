import { paperstageScript as script } from "paperstage";

/** Served as a real file (template staticAssets), since a script-src CSP blocks data: URIs. */
export const PAPERSTAGE_SCRIPT_SRC = "/scripts/paperstage.js";

/** Carry the reader's step into an editable copy. Only the player's local
 * edit action is dynamic; ordinary links keep their authored destination. */
export const EDIT_STEP_SCRIPT = `document.addEventListener('click', (event) => {
  const link = event.target.closest?.('a.ps-action');
  const position = window.paperstage?.position;
  if (!link || !Number.isInteger(position) || position < 0) return;
  const url = new URL(link.href);
  if (url.origin !== location.origin || url.pathname !== '/write' || !url.searchParams.has('from')) return;
  url.searchParams.set('step', String(position + 1));
  link.href = url.href;
}, true);`;

export const paperstageScript: string = `${script}\n;${EDIT_STEP_SCRIPT}`;
