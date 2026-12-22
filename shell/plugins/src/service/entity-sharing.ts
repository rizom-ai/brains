import type { AuthPrincipal } from "@brains/contracts";
import {
  isVisibleWithinScope,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import { digestJson } from "@brains/utils/hash";
import { KeyedSerialQueue } from "@brains/utils/serial-queue";
import { entityDisplayTitle } from "../entity/display-title";
import type { ServicePluginContext } from "./context";
import {
  isReadable,
  readerViewOf,
  type ReaderView,
  type ReaderViewInput,
} from "./entity-reader";

export type { ReaderView } from "./entity-reader";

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
export interface ReceivedRecord {
  grantId: string;
  entity: BaseEntity;
  view: ReaderView;
}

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
  /**
   * Run an interactive write (an editor save, a Board action, a grant) after
   * every earlier one on the same record: its read, audience check and save.
   */
  write: typeof sharingWrite;
  /** The signed-in person's current grants, each with its reader view. */
  received(
    principal: AuthPrincipal,
    grantId?: string,
  ): Promise<ReceivedRecord[]>;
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
  function policy(
    entityType: string,
  ): Pick<ReaderViewInput, "adapter" | "config"> | undefined {
    if (!entityService.getEntityTypes().includes(entityType)) return undefined;
    const adapter = context.entities.getAdapter(entityType);
    if (!adapter) return undefined;
    return { adapter, config: entityService.getEntityTypeConfig(entityType) };
  }
  /** The type's current reader policy, never a list of type names. */
  function view(record: BaseEntity): ReaderView | undefined {
    const rules = policy(record.entityType);
    if (!rules) return undefined;
    return readerViewOf({
      ...rules,
      entity: record,
      title: entityDisplayTitle(context.entities, record),
    });
  }
  return {
    textSimilarity: (...args) => entityService.textSimilarity(...args),
    view,
    write: sharingWrite,
    readable(entityType): boolean {
      const rules = policy(entityType);
      return rules !== undefined && isReadable(rules);
    },
    async received(principal, grantId): Promise<ReceivedRecord[]> {
      const store = authority(principal).entityReadGrants;
      const grants = await store.forPerson(principal.personId);
      const result: ReceivedRecord[] = [];
      for (const grant of grants) {
        if (grantId !== undefined && grantId !== grant.grantId) continue;
        if (!entityService.getEntityTypes().includes(grant.entityType))
          continue;
        const entity = await entityService.readGrantedEntity(grant);
        // A type excluded since the grant was made stops reading at once.
        const projected = entity && view(entity);
        if (entity && projected)
          result.push({ grantId: grant.grantId, entity, view: projected });
      }
      if (!result.length) return result;
      // An ordinary edit preserves the sharing key. If revocation preceded
      // that edit, the first lookup alone could disclose the newer version.
      const live = new Set(
        (await store.forPerson(principal.personId)).map(
          ({ grantId }) => grantId,
        ),
      );
      return result.filter(({ grantId }) => live.has(grantId));
    },
    async manage(principal, record, action): Promise<Panel | null> {
      const auth = authority(principal);
      if (principal.permissionLevel !== "admin") return null;
      // Eligibility is decided here, for preparation and confirmation alike.
      if (!view(record)) return null;
      const target = await entityService.sharingTarget(
        record,
        action.action === "prepare",
      );
      if (!target)
        return record.visibility === "public" && action.action === "prepare"
          ? {
              additional: false,
              confirmation: "",
              candidates: [],
              readers: [],
              groups: [],
              groupReaders: [],
            }
          : null;
      const actor = principal.userId;
      const confirmation = digestJson(
        // A stored file's content hash does not cover a title change; metadata
        // key order does not change the record.
        [actor, target, record.contentHash, record.visibility, record.metadata],
      );
      if (action.action !== "prepare" && action.confirmation !== confirmation)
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
          if (!groups.some((group) => group.id === action.groupId)) return null;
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
        } else {
          await store.apply(actor, {
            ...target,
            action: "revoke",
            grantId: action.grantId,
            operationId: action.operationId,
          });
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
        confirmation,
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
      if (
        !isVisibleWithinScope(
          record.visibility,
          permissionToVisibilityScope(principal.permissionLevel),
        )
      )
        throw new Error("Record unavailable");
      const target = await entityService.sharingTarget(record);
      if (!target) return null;
      if (
        next &&
        next !== record.visibility &&
        isVisibleWithinScope(record.visibility, next)
      ) {
        if (principal.permissionLevel !== "admin")
          return { adminRequired: true };
        const grants = await store.readers(principal.userId, target);
        if (!grants.length) return null;
        const names = readerNames(await authority(principal).listUsers());
        const groups = new Map(
          (await authority(principal).peopleGroups.list()).map((group) => [
            group.id,
            `${group.name} (group)`,
          ]),
        );
        return {
          acknowledgement: digestJson([
            target,
            record.contentHash,
            next,
            grants.map((grant) => grant.id).sort(),
          ]),
          ending: grants.map(
            (grant) =>
              ("personId" in grant
                ? names.get(grant.personId)
                : groups.get(grant.groupId)) ?? "Unavailable account",
          ),
        };
      }
      if (record.visibility === "public") return null;
      const acknowledgement = await store.audience(target, record.visibility);
      return acknowledgement ? { acknowledgement } : null;
    },
  };
}
