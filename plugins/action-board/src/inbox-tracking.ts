import type { OperatorCaller } from "@brains/sdk/services";
import type { z } from "@brains/utils/zod";
import {
  ACTION_ITEM_ENTITY_TYPE,
  ACTION_ITEM_INBOX_SOURCE,
  inboxCardId,
} from "@brains/action-items";
import type { BoardContext, CardView } from "./board-context";
import type { boardQuerySchema } from "./board-data";

/** A Board link is not authority to read the Admin Inbox. Look up only
 * a current item, never text supplied in a URL or an original message. */
export async function inboxPreview(
  context: BoardContext,
  caller: OperatorCaller,
  query: z.output<typeof boardQuerySchema>,
  view: CardView,
): Promise<
  | {
      sourceId: string;
      entityType: string;
      entityId: string;
      title: string;
      summary: string;
      tracked: boolean;
    }
  | undefined
> {
  const {
    trackSource: sourceId,
    trackType: entityType,
    trackId: entityId,
  } = query;
  if (
    !sourceId ||
    !entityType ||
    !entityId ||
    sourceId === ACTION_ITEM_INBOX_SOURCE
  )
    return undefined;
  const ref = { sourceId, entityType, entityId };
  const card = await context.entityService.getEntity({
    entityType: ACTION_ITEM_ENTITY_TYPE,
    id: inboxCardId(ref),
    ...view,
  });
  if (card) return { ...ref, title: "", summary: "", tracked: true };
  if (caller.permission !== "admin" || caller.conversation) return undefined;
  const source = context.inbox.getSource(sourceId);
  if (!source) return undefined;
  const item = (await source.list()).find(
    ({ entityRef }) =>
      entityRef?.entityType === entityType && entityRef.entityId === entityId,
  );
  if (!item) return undefined;
  return {
    ...ref,
    title: item.title.slice(0, 160),
    summary: (item.summary ?? "").slice(0, 500),
    tracked: false,
  };
}

/** Only the item's identity travels in the link. */
export function trackHref(
  boardUrl: string,
  sourceId: string,
  item: {
    entityRef?: { entityType: string; entityId: string } | undefined;
  },
): string | undefined {
  if (!item.entityRef) return undefined;
  const query = new URLSearchParams({
    trackSource: sourceId,
    trackType: item.entityRef.entityType,
    trackId: item.entityRef.entityId,
  });
  return `${boardUrl}?${query.toString()}`;
}
