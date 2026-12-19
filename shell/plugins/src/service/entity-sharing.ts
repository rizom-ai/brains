import type { AuthPrincipal } from "@brains/contracts";
import {
  isVisibleWithinScope,
  permissionToVisibilityScope,
  type BaseEntity,
} from "@brains/entity-service";
import { sha256Hex } from "@brains/utils/hash";
import type { ServicePluginContext } from "./context";

type Action =
  | { action: "prepare" }
  | {
      action: "grant";
      personId: string;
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
export interface ServiceEntitySharing {
  /** Rank only text already projected for this reader. No global index access. */
  textSimilarity: ServicePluginContext["entityService"]["textSimilarity"];
  received(
    principal: AuthPrincipal,
    types: readonly string[],
    grantId?: string,
  ): Promise<{ grantId: string; entity: BaseEntity }[]>;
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
  return {
    textSimilarity: (...args) => entityService.textSimilarity(...args),
    async received(
      principal,
      types,
      grantId,
    ): Promise<{ grantId: string; entity: BaseEntity }[]> {
      const store = authority(principal).entityReadGrants;
      const grants = await store.forPerson(principal.personId);
      const installed = entityService.getEntityTypes();
      const result = [];
      for (const grant of grants) {
        if (
          !types.includes(grant.entityType) ||
          !installed.includes(grant.entityType) ||
          (grantId !== undefined && grantId !== grant.grantId)
        )
          continue;
        const entity = await entityService.readGrantedEntity(grant);
        if (entity) result.push({ grantId: grant.grantId, entity });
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
      const target = await entityService.sharingTarget(
        record,
        action.action === "prepare",
      );
      if (!target)
        return record.visibility === "public" && action.action === "prepare"
          ? { additional: false, confirmation: "", candidates: [], readers: [] }
          : null;
      const actor = principal.userId;
      const confirmation = sha256Hex(
        // A stored file's content hash does not cover a title change.
        JSON.stringify([
          actor,
          target,
          record.contentHash,
          record.visibility,
          record.metadata,
        ]),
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
      const granted = new Set(grants.map((grant) => grant.personId));
      return {
        confirmation,
        additional: eligible.some((person) => granted.has(person.personId)),
        ...(changedGrantId && { changedGrantId }),
        ...(notified !== undefined && { notified }),
        candidates: eligible
          .filter((person) => !granted.has(person.personId))
          .map((person) => ({
            personId: person.personId,
            name: names.get(person.personId) ?? person.displayName,
            role: person.role,
          })),
        readers: grants.map((grant) => {
          const user = people.find(
            (person) => person.personId === grant.personId,
          );
          return {
            grantId: grant.id,
            name: names.get(grant.personId) ?? "Unavailable account",
            role: user?.status === "active" ? user.role : "suspended",
          };
        }),
      };
    },
    async audience(principal, record, next): Promise<AudienceCheck | null> {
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
        return {
          acknowledgement: sha256Hex(
            JSON.stringify([
              target,
              record.contentHash,
              next,
              grants.map((grant) => grant.id).sort(),
            ]),
          ),
          ending: grants.map(
            (grant) => names.get(grant.personId) ?? "Unavailable account",
          ),
        };
      }
      if (record.visibility === "public") return null;
      const acknowledgement = await store.audience(target, record.visibility);
      return acknowledgement ? { acknowledgement } : null;
    },
  };
}
