/** The event the chrome's command chip sends to open the palette. */
export const OPEN_STUDIO_PALETTE_EVENT = "studio:open-palette";

/** Open the palette from anywhere in Studio, as the chrome's chip does. */
export function openStudioPalette(): void {
  window.dispatchEvent(new Event(OPEN_STUDIO_PALETTE_EVENT));
}

/** A deliberate lookup from Chat, scoped to entries rather than commands. */
export function searchSavedEntries(question: string): void {
  window.dispatchEvent(
    new CustomEvent(OPEN_STUDIO_PALETTE_EVENT, { detail: question }),
  );
}

/** The event the chrome's Ask sends: about the open entry, or a new question. */
export const OPEN_STUDIO_ASK_EVENT = "studio:open-ask";

/** Ask from anywhere in Studio, as the chrome's Ask does. */
export function openStudioAsk(): void {
  window.dispatchEvent(new Event(OPEN_STUDIO_ASK_EVENT));
}
