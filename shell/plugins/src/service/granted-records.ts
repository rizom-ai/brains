import type { EntitySharingTarget } from "@brains/contracts";
import type { BaseEntity, IEntityService } from "@brains/entity-service";
import {
  entityDisplayTitle,
  type DisplayTitleAdapters,
} from "../entity/display-title";
import {
  isReadable,
  readerViewOf,
  type ReaderView,
  type ReaderViewInput,
} from "./entity-reader";

/** A record someone may read because it is shared with them or their group. */
export interface ReceivedRecord {
  grantId: string;
  entity: BaseEntity;
  view: ReaderView;
}

type Grant = EntitySharingTarget & { grantId: string };

export interface GrantedRecordsDeps {
  entityService: Pick<
    IEntityService,
    "getEntityTypes" | "getEntityTypeConfig" | "readGrantedEntity"
  >;
  adapters: {
    getAdapter(
      entityType: string,
    ):
      | (NonNullable<ReturnType<DisplayTitleAdapters["getAdapter"]>> &
          ReaderViewInput["adapter"])
      | undefined;
  };
}

/** The type's current reader policy, never a list of type names. */
function policy(
  { entityService, adapters }: GrantedRecordsDeps,
  entityType: string,
): Pick<ReaderViewInput, "adapter" | "config"> | undefined {
  if (!entityService.getEntityTypes().includes(entityType)) return undefined;
  const adapter = adapters.getAdapter(entityType);
  if (!adapter) return undefined;
  return { adapter, config: entityService.getEntityTypeConfig(entityType) };
}

/** Whether a type's records may ever reach a reader. */
export function readableType(
  deps: GrantedRecordsDeps,
  entityType: string,
): boolean {
  const rules = policy(deps, entityType);
  return rules !== undefined && isReadable(rules);
}

/** What a record says to a reader, or none when its type is never shared. */
export function recordView(
  deps: GrantedRecordsDeps,
  record: BaseEntity,
): ReaderView | undefined {
  const rules = policy(deps, record.entityType);
  if (!rules) return undefined;
  return readerViewOf({
    ...rules,
    entity: record,
    title: entityDisplayTitle(deps.adapters, record),
  });
}

/** The records behind these grants that still exist and may be read now. */
export async function readGrantedRecords(
  deps: GrantedRecordsDeps,
  grants: () => Promise<Grant[]>,
  grantId?: string,
): Promise<ReceivedRecord[]> {
  const { entityService } = deps;
  const result: ReceivedRecord[] = [];
  for (const grant of await grants()) {
    if (grantId !== undefined && grantId !== grant.grantId) continue;
    if (!entityService.getEntityTypes().includes(grant.entityType)) continue;
    const entity = await entityService.readGrantedEntity(grant);
    // A type excluded since the grant was made stops reading at once.
    const view = entity && recordView(deps, entity);
    if (entity && view) result.push({ grantId: grant.grantId, entity, view });
  }
  if (!result.length) return result;
  // An ordinary edit preserves the sharing key. If revocation preceded
  // that edit, the first lookup alone could disclose the newer version.
  const live = new Set((await grants()).map(({ grantId: id }) => id));
  return result.filter((record) => live.has(record.grantId));
}

/** A shared record as one text: its facts, then its body or its file's text. */
export async function receivedText(
  entityService: Pick<IEntityService, "fileTextOf">,
  { entity, view }: Pick<ReceivedRecord, "entity" | "view">,
): Promise<string> {
  const facts = (view.facts ?? []).map(
    ({ label, value }) => `${label}: ${value}`,
  );
  const reading = view.file
    ? await entityService.fileTextOf(entity)
    : undefined;
  const text = view.file
    ? reading?.status === "read"
      ? reading.text
      : ""
    : (view.body ?? "");
  return [...facts, text].filter(Boolean).join("\n\n");
}
