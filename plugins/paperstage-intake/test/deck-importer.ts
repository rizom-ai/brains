import type { Importer } from "./editor-page";

/** An importer that reads every file as the same deck of one slide. */
export const deckImporter = (outline: string): Importer => ({
  maxBytes: 100,
  importDeck: async () => ({
    status: "read",
    deck: { outline, slides: 1, notes: 0, pictures: 0 },
  }),
});
