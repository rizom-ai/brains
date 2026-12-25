import type {
  AuthPrincipal,
  EntitySharingTarget,
  PeopleGroup,
} from "@brains/contracts";
import {
  internalFullScope,
  isVisibleWithinScope,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import { digestJson } from "@brains/utils/hash";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import type { ServicePluginContext } from "./context";
import type { ReaderView } from "./entity-reader";
import {
  readableType,
  readGrantedRecords,
  receivedText,
  recordView,
  type GrantedRecordsDeps,
  type ReceivedRecord,
} from "./granted-records";
import { groupsOfMember, keptForMember, membershipsOf } from "./kept-targets";
import {
  changeGroups,
  holdingGrants,
  reconcileGroups,
  withGroup,
  withoutGroup,
} from "./record-groups";

export type { ReaderView } from "./entity-reader";
export type { ReceivedRecord } from "./granted-records";

type Action =
  | { action: "prepare" }
  | {
      action: "grant";
      personId: string;
      operationId: string;
      confirmation: string;
    }
  | {
      action: "grant-group";
      groupId: string;
      operationId: string;
      confirmation: string;
    }
  | {
      action: "revoke";
      grantId: string;
      operationId: string;
      confirmation: string;
    };

interface Panel {
  additional: boolean;
  changedGrantId?: string;
  notified?: boolean;
  confirmation: string;
  /** The version this describes: sharing with a group writes the record. */
  contentHash: string;
  candidates: { personId: string; name: string; role: string }[];
  readers: { grantId: string; name: string; role: string }[];
  /** Groups not yet given this record, each with who is in it now. */
  groups: { groupId: string; name: string; members: string[] }[];
  /** Groups given this record: whoever is in one reads it. */
  groupReaders: { grantId: string; name: string; members: string[] }[];
}

interface Audience {
  acknowledgement: string;
  ending?: string[];
}

/** A people group a record can be kept for. */
export interface KeepingGroup {
  groupId: string;
  name: string;
}

/** A record with its groups: those of them this person may name. */
export interface KeptRecord {
  entity: BaseEntity;
  groups: KeepingGroup[];
}

/** Ending individual access needs an Admin, however often the editor retries. */
type AudienceCheck = Audience | { adminRequired: true };

/** An Admin must be able to distinguish namesakes before sharing or revoking. */
function readerNames(people: AuthPrincipal[]): Map<string, string> {
  const names = new Map<string, number>();
  for (const { displayName } of people)
    names.set(displayName, (names.get(displayName) ?? 0) + 1);
  return new Map(
    people.map(({ personId, displayName, userId }) => [
      personId,
      names.get(displayName) === 1 ? displayName : `${displayName} (${userId})`,
    ]),
  );
}

/** Server-only bridge. The host resolves a new browser principal per request.
 * Never put a key, a supplied person ID or an unrestricted entity read on the
 * recipient path. The grant ID is only a selector within that person's set. */
export interface ServiceEntitySharing {
  /** Rank only text already projected for this reader. No global index access. */
  textSimilarity: ServicePluginContext["entityService"]["textSimilarity"];
  /**
   * What a record says to a reader, or none when its type is never shared.
   * A view is never proof of access.
   */
  view(record: BaseEntity): ReaderView | undefined;
  /** Whether a type's records may ever reach a reader: its policy, not a list. */
  readable(entityType: string): boolean;
  /** A shared record as one text: its facts, then its body or file's text. */
  text(record: Pick<ReceivedRecord, "entity" | "view">): Promise<string>;
  /**
   * Run an interactive write (an editor save, a Board action, a grant) after
   * every earlier one on the same record: its read, audience check and save.
   */
  write: typeof sharingWrite;
  /**
   * The signed-in person's current grants, each with its reader view. One
   * kept for a group they are in is marked: its members work on it together.
   */
  received(
    principal: AuthPrincipal,
    grantId?: string,
  ): Promise<(ReceivedRecord & { kept?: true })[]>;
  /**
   * The groups this person can keep a record for: the ones they are in, and
   * for an Admin every one. None for a Public account.
   */
  groups(principal: AuthPrincipal): Promise<KeepingGroup[]>;
  /**
   * The names of the groups this person is a member of, for what their groups
   * let them do: an Admin's own, not every one, and none for a Public or
   * inactive account. Membership is read at the call: ask once per request
   * and never keep it for another. Nothing is read, and there are none, while
   * the brain grants no group an action.
   */
  memberGroupNames(principal: AuthPrincipal): Promise<string[]>;
  /**
   * A restricted record kept for a group this person can name, as its source,
   * whatever their role reads. Membership is read now; a view is still
   * required, so a type that never reaches a reader is never kept.
   */
  kept(
    principal: AuthPrincipal,
    address: Pick<BaseEntity, "entityType" | "id">,
  ): Promise<KeptRecord | null>;
  /**
   * What a Trusted member's groups are given, for a read's own
   * `keptTargets`: it admits these records beside what their role reads.
   * One per record, of types that may reach a reader. None for an Admin, who
   * reads by role, nor for a Public or inactive account. Membership is read
   * at the call: ask once per request and never keep the result for another,
   * or someone who left a group goes on reading its records.
   */
  keptTargets(
    principal: AuthPrincipal,
    entityType?: string,
  ): Promise<EntitySharingTarget[]>;
  /**
   * Keep a record for one of this person's groups and nobody else: the record
   * names the group, and its grant follows. Refused for a public record, a
   * type that never reaches a reader, and anyone who
   * is neither an active member nor an Admin.
   */
  keep(
    principal: AuthPrincipal,
    address: Pick<BaseEntity, "entityType" | "id">,
    groupId: string,
  ): Promise<void>;
  manage(
    principal: AuthPrincipal,
    record: BaseEntity,
    action: Action,
  ): Promise<Panel | null>;
  audience(
    principal: AuthPrincipal,
    record: BaseEntity,
    next?: BaseEntity["visibility"],
  ): Promise<AudienceCheck | null>;
}

/**
 * What a surface that lists and saves records for a signed-in person needs
 * of their groups: which records those are given, whether one is still kept
 * for them, and the groups' names. Nothing here keeps, shares or ends
 * anything.
 */
export type ServiceGroupRecords = Pick<
  ServiceEntitySharing,
  "keptTargets" | "kept" | "memberGroupNames"
>;

// A grant, an editor save and a Board action may come from different plugins
// and stores. Each reads the record, reviews its audience and writes as one
// step per record in this runtime. Revocations never queue here, so ending
// access never waits behind a grant's notice.
const interactiveWrites = new KeyedSerialQueue();

/** Run one interactive write to a record after every earlier one on it. */
export function sharingWrite<T>(
  { entityType, id }: Pick<BaseEntity, "entityType" | "id">,
  write: () => Promise<T>,
): Promise<T> {
  return interactiveWrites.run(JSON.stringify([entityType, id]), write);
}

export function entitySharingOf(
  context: ServicePluginContext,
): ServiceEntitySharing {
  const { entityService } = context;
  function authority(
    principal: AuthPrincipal,
  ): NonNullable<ReturnType<typeof context.auth.get>> {
    const auth = context.auth.get();
    if (!auth || principal.status !== "active" || !principal.personId)
      throw new Error("Active account required");
    return auth;
  }
  const granted: GrantedRecordsDeps = {
    entityService,
    adapters: context.entities,
  };
  const view = (record: BaseEntity): ReaderView | undefined =>
    recordView(granted, record);
  /** A person's own groups; every group for an Admin; none for Public. */
  async function groupsOf(principal: AuthPrincipal): Promise<PeopleGroup[]> {
    return principal.status === "active"
      ? groupsOfMember(context.auth.get(), principal)
      : [];
  }
  async function kept(
    principal: AuthPrincipal,
    { entityType, id }: Pick<BaseEntity, "entityType" | "id">,
  ): Promise<KeptRecord | null> {
    const store = context.auth.get()?.entityReadGrants;
    if (!store) return null;
    const holding: KeepingGroup[] = [];
    let entity: BaseEntity | null = null;
    for (const group of await groupsOf(principal)) {
      const target = (await store.forGroup(group.id)).find(
        (one) => one.entityType === entityType && one.entityId === id,
      );
      // Only the instance the group was given: a replacement at the same
      // address is not the group's.
      const current = target && (await entityService.readGrantedEntity(target));
      if (!current) continue;
      entity = current;
      holding.push({ groupId: group.id, name: group.name });
    }
    // A record on a wider level is that level's; a group's own is restricted.
    if (entity?.visibility !== "restricted" || !view(entity)) return null;
    // Leaving a group, or its deletion, during the reads ends it at once.
    const still = new Set((await groupsOf(principal)).map((group) => group.id));
    const groups = holding.filter(({ groupId }) => still.has(groupId));
    return groups.length ? { entity, groups } : null;
  }
  return {
    textSimilarity: (...args) => entityService.textSimilarity(...args),
    view,
    write: sharingWrite,
    readable: (entityType) => readableType(granted, entityType),
    text: (record) => receivedText(entityService, record),
    async received(
      principal,
      grantId,
    ): Promise<(ReceivedRecord & { kept?: true })[]> {
      const store = authority(principal).entityReadGrants;
      const records = await readGrantedRecords(
        granted,
        () => store.forPerson(principal.personId),
        grantId,
      );
      if (!records.length || principal.permissionLevel === "public")
        return records;
      const address = ({
        entityType,
        id,
      }: Pick<BaseEntity, "entityType" | "id">): string =>
        JSON.stringify([entityType, id]);
      const own = new Set<string>();
      for (const group of await groupsOf(principal))
        for (const target of await store.forGroup(group.id))
          own.add(address({ ...target, id: target.entityId }));
      return records.map((record) =>
        record.entity.visibility === "restricted" &&
        own.has(address(record.entity))
          ? { ...record, kept: true as const }
          : record,
      );
    },
    async groups(principal): Promise<KeepingGroup[]> {
      return (await groupsOf(principal)).map(({ id, name }) => ({
        groupId: id,
        name,
      }));
    },
    async memberGroupNames(principal): Promise<string[]> {
      if (
        principal.status !== "active" ||
        !context.permissions.hasGroupActions()
      )
        return [];
      const groups = await membershipsOf(context.auth.get(), principal);
      return groups.map(({ name }) => name);
    },
    kept,
    async keptTargets(principal, entityType): Promise<EntitySharingTarget[]> {
      if (principal.status !== "active") return [];
      const records = await keptForMember(
        context.auth.get(),
        granted,
        principal,
        entityType,
      );
      return records.map(({ target }) => target);
    },
    async keep(principal, { entityType, id }, groupId): Promise<void> {
      const auth = authority(principal);
      const group = (await groupsOf(principal)).find(
        (one) => one.id === groupId,
      );
      // Read for the grant alone: nothing of it goes back to the caller.
      const record = await entityService.getEntity({
        entityType,
        id,
        visibilityScope: internalFullScope("keeping a record for its group"),
      });
      if (!record || record.visibility === "public" || !view(record))
        throw new Error("This record cannot be kept for a group");
      const target = await entityService.sharingTarget(record, true);
      if (!target) throw new Error("This record cannot be kept for a group");
      // Checks who asks in the write itself: a member who left a moment ago
      // names nothing, and a record that could not be named keeps no grant.
      await auth.entityReadGrants.keepForGroup(
        principal.userId,
        groupId,
        target,
      );
      try {
        if (
          !group ||
          !(await changeGroups(context, record, withGroup(group.name)))
        )
          throw new Error("This record cannot be kept for a group");
      } finally {
        await reconcileGroups(context, record);
      }
    },
    async manage(principal, confirmed, action): Promise<Panel | null> {
      let record = confirmed;
      const auth = authority(principal);
      if (principal.permissionLevel !== "admin") return null;
      // Eligibility is decided here, for preparation and confirmation alike.
      if (!view(record)) return null;
      // What the record says and what its groups may read are shown as one.
      if (action.action === "prepare") await reconcileGroups(context, record);
      const target = await entityService.sharingTarget(
        record,
        action.action === "prepare",
      );
      if (!target)
        return record.visibility === "public" && action.action === "prepare"
          ? {
              additional: false,
              confirmation: "",
              contentHash: record.contentHash,
              candidates: [],
              readers: [],
              groups: [],
              groupReaders: [],
            }
          : null;
      const actor = principal.userId;
      const confirmationOf = (shown: BaseEntity): string =>
        // A stored file's content hash does not cover a title change; metadata
        // key order does not change the record.
        digestJson([
          actor,
          target,
          shown.contentHash,
          shown.visibility,
          shown.metadata,
        ]);
      if (
        action.action !== "prepare" &&
        action.confirmation !== confirmationOf(record)
      )
        return null;
      const people = await auth.listUsers();
      const eligible = people.filter(
        (person) =>
          person.status === "active" &&
          !isVisibleWithinScope(
            record.visibility,
            permissionToVisibilityScope(person.permissionLevel),
          ),
      );
      const store = auth.entityReadGrants;
      const groups = await auth.peopleGroups.list();
      let changedGrantId: string | undefined;
      let notified: boolean | undefined;
      const stillCurrent = async (): Promise<boolean> =>
        (await entityService.sharingTarget(record))?.sharingKey ===
        target.sharingKey;
      // The record is written first, at the version confirmed: it names its
      // groups, and the grant only follows. The Admin's own name goes on it.
      const nameGroups = async (
        change: Parameters<typeof changeGroups>[2],
        grant: () => Promise<void>,
      ): Promise<boolean> => {
        try {
          const written = await holdingGrants(record, () =>
            changeGroups(context, record, change, record.contentHash),
          );
          if (!written) return false;
          record = written.record;
          await grant();
          return true;
        } finally {
          await reconcileGroups(context, record);
        }
      };
      if (action.action !== "prepare") {
        if (action.action === "grant") {
          if (!eligible.some((person) => person.personId === action.personId))
            return null;
          const outcome = await store.apply(
            actor,
            {
              action: "grant",
              ...target,
              operationId: action.operationId,
              personId: action.personId,
            },
            stillCurrent,
          );
          changedGrantId = outcome.grantId;
          notified = outcome.notified;
        } else if (action.action === "grant-group") {
          const group = groups.find((one) => one.id === action.groupId);
          if (!group) return null;
          const named = await nameGroups(withGroup(group.name), async () => {
            const outcome = await store.apply(
              actor,
              {
                action: "grant-group",
                ...target,
                operationId: action.operationId,
                groupId: action.groupId,
              },
              stillCurrent,
            );
            changedGrantId = outcome.grantId;
            notified = outcome.notified;
          });
          if (!named) return null;
        } else {
          const revoke = async (): Promise<void> => {
            await store.apply(actor, {
              ...target,
              action: "revoke",
              grantId: action.grantId,
              operationId: action.operationId,
            });
          };
          const ending = (await store.readers(actor, target)).find(
            (grant) => grant.id === action.grantId,
          );
          const group =
            ending && "groupId" in ending
              ? groups.find((one) => one.id === ending.groupId)
              : undefined;
          if (!group) await revoke();
          else if (!(await nameGroups(withoutGroup(group.name), revoke)))
            return null;
        }
      }
      const grants = await store.readers(actor, target);
      // An entity replacement concurrent with auth.db never inherits access.
      if (!(await stillCurrent())) return null;
      const names = readerNames(people);
      const granted = new Set(
        grants.flatMap((grant) => ("personId" in grant ? grant.personId : [])),
      );
      const grantedGroups = new Map(
        grants.flatMap((grant) =>
          "groupId" in grant ? [[grant.groupId, grant.id] as const] : [],
        ),
      );
      const active = new Set(
        people
          .filter((person) => person.status === "active")
          .map((person) => person.personId),
      );
      // Only an active account reads; the rest of a group is not listed.
      const membersOf = (group: (typeof groups)[number]): string[] =>
        group.memberPersonIds.flatMap((id) =>
          active.has(id) ? (names.get(id) ?? []) : [],
        );
      const viaGroup = new Set(
        groups.flatMap((group) =>
          grantedGroups.has(group.id) ? group.memberPersonIds : [],
        ),
      );
      return {
        confirmation: confirmationOf(record),
        contentHash: record.contentHash,
        additional: eligible.some(
          (person) =>
            granted.has(person.personId) || viaGroup.has(person.personId),
        ),
        ...(changedGrantId && { changedGrantId }),
        ...(notified !== undefined && { notified }),
        candidates: eligible
          .filter((person) => !granted.has(person.personId))
          .map((person) => ({
            personId: person.personId,
            name: names.get(person.personId) ?? person.displayName,
            role: person.role,
          })),
        readers: grants.flatMap((grant) => {
          if (!("personId" in grant)) return [];
          const user = people.find(
            (person) => person.personId === grant.personId,
          );
          return {
            grantId: grant.id,
            name: names.get(grant.personId) ?? "Unavailable account",
            role: user?.status === "active" ? user.role : "suspended",
          };
        }),
        groups: groups
          .filter((group) => !grantedGroups.has(group.id))
          .map((group) => ({
            groupId: group.id,
            name: group.name,
            members: membersOf(group),
          })),
        groupReaders: groups.flatMap((group) => {
          const grantId = grantedGroups.get(group.id);
          return grantId
            ? { grantId, name: group.name, members: membersOf(group) }
            : [];
        }),
      };
    },
    async audience(principal, record, next): Promise<AudienceCheck | null> {
      // Without an auth service no one holds a grant to widen the audience.
      if (!context.auth.get() || !view(record)) return null;
      const store = authority(principal).entityReadGrants;
      // Someone whose role does not read it may still work on it as a
      // member of a group it is kept for.
      if (
        !isVisibleWithinScope(
          record.visibility,
          permissionToVisibilityScope(principal.permissionLevel),
        ) &&
        !(await kept(principal, record))
      )
        throw new Error("Record unavailable");
      const target = await entityService.sharingTarget(record);
      if (!target) return null;
      const narrower =
        next !== undefined &&
        next !== record.visibility &&
        isVisibleWithinScope(record.visibility, next);
      if (narrower) {
        if (principal.permissionLevel !== "admin")
          return { adminRequired: true };
        // A group goes on reading: the record names it, whatever its level.
        const grants = (await store.readers(principal.userId, target)).flatMap(
          (grant) => ("personId" in grant ? [grant] : []),
        );
        if (grants.length) {
          const names = readerNames(await authority(principal).listUsers());
          return {
            acknowledgement: digestJson([
              target,
              record.contentHash,
              next,
              grants.map((grant) => grant.id).sort(),
            ]),
            ending: grants.map(
              (grant) => names.get(grant.personId) ?? "Unavailable account",
            ),
          };
        }
      }
      const level = narrower ? next : record.visibility;
      if (level === "public") return null;
      const acknowledgement = await store.audience(target, level);
      return acknowledgement ? { acknowledgement } : null;
    },
  };
}
