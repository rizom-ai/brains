import {
  peopleGroupCreatedChannel,
  peopleGroupNameKey,
  sameGroups,
} from "@brains/contracts";
import {
  entityCreatedChannel,
  entityRenamedChannel,
  entityUpdatedChannel,
  internalFullScope,
  type BaseEntity,
  type IEntityService,
} from "@brains/entity-service";
import type { IMessageBus } from "@brains/messaging-service";
import type { Logger } from "@brains/utils/logger";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import type { AuthBackend } from "../contracts/auth";
import { initialSyncCompletedChannel } from "../system-channels";

/** A record names the groups it is kept for; the audit names this service
 * for the grants that follow from it, since no account gives them. */
const RECORD_GROUPS_SERVICE = "record-groups";

type Address = Pick<BaseEntity, "entityType" | "id">;

/** What the groups of a record are read and written through. */
export interface RecordGroupsDeps {
  entityService: Pick<
    IEntityService,
    "getEntityRaw" | "updateEntity" | "sharingTarget"
  >;
  auth: { get(): AuthBackend | undefined };
}

interface RecordGroupsSweepDeps extends RecordGroupsDeps {
  entityService: RecordGroupsDeps["entityService"] &
    Pick<IEntityService, "listRecordsWithGroups" | "readGrantedEntity">;
  logger: Logger;
}

const addressKey = ({ entityType, id }: Address): string =>
  JSON.stringify([entityType, id]);

function readRecord(
  { entityService }: Pick<RecordGroupsDeps, "entityService">,
  { entityType, id }: Address,
): Promise<BaseEntity | null> {
  return entityService.getEntityRaw({
    entityType,
    id,
    visibilityScope: internalFullScope("a record's own people groups"),
  });
}

// Each run reads the record again, so the last one after the last write
// settles what that write says, never what an earlier one said.
const settling = new KeyedSerialQueue();

/**
 * Bring a record's group grants to the groups it names: what the record
 * says is what its groups may read, bound to the instance it is now. A name
 * no group has yet is left alone. Running it again changes nothing, and
 * without an auth backend there is nothing to bring anywhere.
 */
export function reconcileGroups(
  deps: RecordGroupsDeps,
  address: Address,
): Promise<void> {
  return settling.run(addressKey(address), async () => {
    const auth = deps.auth.get();
    if (!auth) return;
    const record = await readRecord(deps, address);
    const names =
      record && record.visibility !== "public" ? (record.groups ?? []) : [];
    const target =
      record && names.length > 0
        ? await deps.entityService.sharingTarget(record, true)
        : null;
    // Written again since the read: that write brings its own run.
    if (names.length > 0 && !target) return;
    await auth.entityReadGrants.settleGroups(
      RECORD_GROUPS_SERVICE,
      {
        entityType: address.entityType,
        entityId: address.id,
        sharingKey: target?.sharingKey ?? null,
      },
      names,
    );
  });
}

// Records whose groups an Admin is changing in the Share panel: the panel
// grants or ends under the Admin's own name, and reconciles once it is done.
const held = new Map<string, number>();

/** Write a record without its grants following yet; the caller reconciles. */
export async function holdingGrants<T>(
  address: Address,
  write: () => Promise<T>,
): Promise<T> {
  const key = addressKey(address);
  held.set(key, (held.get(key) ?? 0) + 1);
  try {
    return await write();
  } finally {
    const left = (held.get(key) ?? 1) - 1;
    if (left > 0) held.set(key, left);
    else held.delete(key);
  }
}

/** How often a write that named no version starts over behind another. */
const MAX_ATTEMPTS = 4;

/**
 * A record whose groups were changed: the hash of the version that was read,
 * the hash of the one written over it, and the record as it now is.
 */
export interface GroupsChange {
  replaced: string;
  written: string;
  record: BaseEntity;
}

/**
 * Change the groups a record names, and return it as it then is. Nothing
 * when the record is gone, public, or no longer the version expected; a
 * change that names no version starts over behind another write.
 */
export async function changeGroups(
  deps: Pick<RecordGroupsDeps, "entityService">,
  address: Address,
  change: (names: readonly string[]) => string[],
  expectedContentHash?: string,
  attempts: number = MAX_ATTEMPTS,
): Promise<GroupsChange | null> {
  const record = await readRecord(deps, address);
  if (
    !record ||
    record.visibility === "public" ||
    (expectedContentHash !== undefined &&
      record.contentHash !== expectedContentHash)
  )
    return null;
  const groups = change(record.groups ?? []);
  const replaced = record.contentHash;
  if (sameGroups(record.groups, groups))
    return { replaced, written: replaced, record };
  const result = await deps.entityService.updateEntity({
    entity: { ...record, groups },
    options: {
      expectedContentHash: replaced,
      readAudience: record,
      carriesNoReadContent: true,
    },
  });
  if (result.skipReason !== "content-conflict") {
    const now = await readRecord(deps, address);
    return (
      now && { replaced, written: result.contentHash ?? replaced, record: now }
    );
  }
  if (expectedContentHash !== undefined) return null;
  if (attempts <= 1)
    throw new Error(
      `${address.entityType} "${address.id}" kept changing while its groups were written`,
    );
  return changeGroups(deps, address, change, undefined, attempts - 1);
}

/** The change that names one more group. */
export function withGroup(
  name: string,
): (names: readonly string[]) => string[] {
  return (names) => [...names, name];
}

/** The change that leaves one group out. */
export function withoutGroup(
  name: string,
): (names: readonly string[]) => string[] {
  const key = peopleGroupNameKey(name);
  return (names) => names.filter((one) => peopleGroupNameKey(one) !== key);
}

async function reconcileEach(
  deps: RecordGroupsSweepDeps,
  addresses: readonly Address[],
): Promise<void> {
  for (const address of addresses)
    await reconcileGroups(deps, address).catch((error: unknown) => {
      deps.logger.error("Could not settle who a record is kept for", {
        entityType: address.entityType,
        id: address.id,
        error,
      });
    });
}

/** Every record that names a group, and every one a group is given. */
async function sweep(deps: RecordGroupsSweepDeps): Promise<void> {
  const auth = deps.auth.get();
  if (!auth) return;
  const addresses = new Map(
    (await deps.entityService.listRecordsWithGroups()).map(
      ({ entityType, id }) => [
        addressKey({ entityType, id }),
        { entityType, id },
      ],
    ),
  );
  for (const { id: groupId } of await auth.peopleGroups.list())
    for (const { entityType, entityId } of await auth.entityReadGrants.forGroup(
      groupId,
    )) {
      const address = { entityType, id: entityId };
      addresses.set(addressKey(address), address);
    }
  await reconcileEach(deps, [...addresses.values()]);
}

/**
 * Keep group grants with the records that name them, in the process that
 * serves the brain: after each record written or renamed there or by the
 * worker, after the content repository's first import, and when a group is
 * created that records already name.
 */
export function followRecordGroups(
  deps: RecordGroupsSweepDeps & { messageBus: IMessageBus },
): () => void {
  const { messageBus, logger } = deps;
  const settle = (work: Promise<void>): Promise<{ success: true }> =>
    work
      .catch((error: unknown) => {
        logger.error("Could not settle who records are kept for", { error });
      })
      .then(() => ({ success: true as const }));
  const written = (address: Address): Promise<void> =>
    held.has(addressKey(address))
      ? Promise.resolve()
      : reconcileEach(deps, [address]);
  const subscriptions = [
    ...[entityCreatedChannel, entityUpdatedChannel].map((channel) =>
      messageBus.observe(channel.name, ({ payload }) => {
        const change = channel.schema.safeParse(payload);
        return settle(
          change.success
            ? written({
                entityType: change.data.entityType,
                id: change.data.entityId,
              })
            : Promise.resolve(),
        );
      }),
    ),
    messageBus.observe(entityRenamedChannel.name, ({ payload }) => {
      const change = entityRenamedChannel.schema.safeParse(payload);
      if (!change.success) return settle(Promise.resolve());
      const { entityType, entityId, previousId } = change.data;
      // The new id takes the grants over; none stays at the old one.
      return settle(
        reconcileEach(
          deps,
          [entityId, previousId].map((id) => ({ entityType, id })),
        ),
      );
    }),
    messageBus.observe(initialSyncCompletedChannel.name, () =>
      settle(sweep(deps)),
    ),
    messageBus.observe(peopleGroupCreatedChannel.name, ({ payload }) => {
      const created = peopleGroupCreatedChannel.schema.safeParse(payload);
      return settle(
        created.success
          ? reconcileNaming(deps, created.data.name)
          : Promise.resolve(),
      );
    }),
  ];
  return () => {
    for (const unsubscribe of subscriptions) unsubscribe();
  };
}

async function reconcileNaming(
  deps: RecordGroupsSweepDeps,
  name: string,
): Promise<void> {
  const key = peopleGroupNameKey(name);
  await reconcileEach(
    deps,
    (await deps.entityService.listRecordsWithGroups()).filter(({ groups }) =>
      groups.some((one) => peopleGroupNameKey(one) === key),
    ),
  );
}

/**
 * Write the groups of records shared with one before records named them.
 * Once per brain: later, a grant whose record does not name its group is one
 * that has to end, never a name to write back.
 */
export async function nameGrantedGroups(
  deps: RecordGroupsSweepDeps,
): Promise<void> {
  const auth = deps.auth.get();
  if (!auth) return;
  for (const { id: groupId, name } of await auth.peopleGroups.list())
    for (const target of await auth.entityReadGrants.forGroup(groupId)) {
      // Only the instance the group was given.
      if (!(await deps.entityService.readGrantedEntity(target))) continue;
      const address = { entityType: target.entityType, id: target.entityId };
      await holdingGrants(address, () =>
        changeGroups(deps, address, withGroup(name)),
      ).catch((error: unknown) => {
        deps.logger.error(
          "A record could not name the group it is shared with; that access ends",
          { ...address, group: name, error },
        );
      });
    }
}
