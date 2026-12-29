import { scopeEntityReads } from "@brains/entity-service";
import type { OperatorCaller } from "./operator-context-contract";

type ScopableReads = Parameters<typeof scopeEntityReads>[0];

/**
 * The reads a Dashboard viewer's surfaces draw from. A signed-in operator
 * reads as before, at the scope each read names. A viewer nobody signed in
 * reads what the production site publishes: public records their type
 * counts as published, so no draft, contact under review or other
 * unpublished record lends a title, id or count to the public page.
 */
export function viewerEntityReads<T extends ScopableReads>(
  entityService: T,
  caller: OperatorCaller | null,
): T {
  return caller
    ? entityService
    : scopeEntityReads(entityService, {
        publishedOnly: true,
        visibilityScope: "public",
      });
}
