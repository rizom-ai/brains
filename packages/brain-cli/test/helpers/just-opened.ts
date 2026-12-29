import type { EntityService } from "@brains/entity-service";
import { isRecord } from "@brains/utils/is-record";

/**
 * A Studio save or delete names the version the editor opened. A test that
 * sends one without it acts as an editor who opened the entry just now: the
 * stored version's hash is filled in.
 */
export async function asJustOpened(
  service: Pick<EntityService, "getEntityRaw">,
  method: string,
  path: string,
  body: unknown,
): Promise<unknown> {
  const [route, query] = path.split("?");
  if ((method !== "PUT" && method !== "DELETE") || route !== "entities")
    return body;
  if (!isRecord(body) || body["baseContentHash"] !== undefined) return body;
  // A save names its entry in its body; a delete in its query.
  const params = new URLSearchParams(query);
  const entityType = method === "PUT" ? body["entityType"] : params.get("type");
  const id = method === "PUT" ? body["id"] : params.get("id");
  if (typeof entityType !== "string" || typeof id !== "string") return body;
  const stored = await service.getEntityRaw({
    entityType,
    id,
    visibilityScope: "restricted",
    source: true,
  });
  return { ...body, baseContentHash: stored?.contentHash ?? "no-such-version" };
}
