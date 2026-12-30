import {
  noteEntryRead,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import type { ToolContext } from "@brains/mcp-service";
import { outsidePeerContent } from "@brains/operation-context";
import { slugify } from "@brains/utils/string-utils";
import { outOfSystemTools } from "./entity-action-policy";
import { notFoundHere } from "./tool-helpers";
import type { SystemServices } from "./types";

type LookupServices = Pick<
  SystemServices,
  "entityService" | "entityRegistry" | "permissionService"
>;

/** The type and name a lookup was given. */
interface AskedFor {
  entityType: string;
  identifier: string;
}

/**
 * The entries of other types with a name the asked type has none by, or
 * nothing.
 * People call a thing by their own word for it: a case study is a project to
 * whoever made it, and looking only among projects ends the request. Only an
 * exact id or title counts, among what the asker may see from here.
 */
export async function sameNameElsewhere(
  services: LookupServices,
  context: ToolContext,
  { entityType, identifier }: AskedFor,
): Promise<string | undefined> {
  const { entityService } = services;
  const visibilityScope = permissionToVisibilityScope(
    context.userPermissionLevel,
  );
  const published =
    visibilityScope === "public" ? { publishedOnly: true as const } : {};
  const ids = new Set([identifier, slugify(identifier)].filter(Boolean));

  const named = async (type: string): Promise<BaseEntity | undefined> => {
    for (const id of ids) {
      const byId = await entityService.getEntityRaw({
        entityType: type,
        id,
        visibilityScope,
        ...published,
      });
      if (byId) return byId;
    }
    const [byTitle] = await entityService.listEntities({
      entityType: type,
      options: {
        limit: 1,
        filter: { metadata: { title: identifier }, visibilityScope },
        ...published,
      },
    });
    return byTitle;
  };

  const found = (
    await outsidePeerContent(() =>
      Promise.all(
        entityService
          .getEntityTypes()
          .filter(
            (type) => type === entityType || !outOfSystemTools(services, type),
          )
          .map(named),
      ),
    )
  ).filter((entity) => entity !== undefined);
  if (
    found.length === 0 ||
    found.some((entity) => entity.entityType === entityType)
  )
    return undefined;
  for (const entity of found) noteEntryRead(entity);
  const names = found.map((entity) => `${entity.entityType}/${entity.id}`);
  return `That name belongs to ${names.join(" and ")}: go on with ${names.length === 1 ? "that entry" : "the one that fits what was asked"}.`;
}

/** The answer to a lookup that missed: where that name is instead, if anywhere. */
export async function notFoundOrElsewhere(
  services: LookupServices,
  context: ToolContext,
  asked: AskedFor,
  error: string,
): Promise<string> {
  const elsewhere = await sameNameElsewhere(services, context, asked);
  return elsewhere ? `${error}. ${elsewhere}` : notFoundHere(error, context);
}
