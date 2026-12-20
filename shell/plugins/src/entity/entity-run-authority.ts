import { SdkError } from "@brains/contracts";
import {
  canWriteVisibility,
  type ContentVisibility,
} from "@brains/entity-service";
import type { EntityActionRequiredLevel } from "@brains/templates";
import { getErrorMessage } from "@brains/utils/error";
import {
  createPackageEntityReader,
  packageReadScope,
  packageSelfCall,
  type PackageCall,
  type QueuedJobCall,
} from "../service/job-authority";
import type { EntityPluginContext } from "./context";
import type {
  AnyEntityDefinition,
  EntityReader,
  OwnedEntityWriter,
} from "./entity-definition-contract";
import type { EntityRuntimeAssets } from "./entity-runtime";
import {
  assertOwnedWriteAllowed,
  createOwnedAssetWriter,
  createOwnedEntityWriter,
  type OwnedAssetWriterBinding,
} from "./owned-entity-writer-runtime";

/**
 * What a declared job reads and writes as: whoever started it, resolved again
 * when it runs, or the package itself when the package queued it. Acting as
 * itself, the package reads and writes the package's own types at every
 * visibility and past the action policy, as a service package does; any
 * other type, and every type for a requester, is held to the run's access.
 */
export interface EntityRunAuthority {
  /** Definition-typed reads, each type at `scope`. */
  readonly entities: EntityReader;
  /** Where a read of the type looks. */
  scope(entityType: string): ContentVisibility;
  /** Why the run may not take this action on the type, when it may not. */
  refusal(
    entityType: string,
    action: "create" | "update" | "delete",
  ): string | undefined;
  /** Why the run may not write the type at this visibility, when it may not. */
  visibilityRefusal(
    entityType: string,
    visibility: ContentVisibility,
  ): string | undefined;
}

/** A queued job's authority, for a call resolved when the job runs. */
export async function runAuthority(
  context: EntityPluginContext,
  call: PackageCall,
  ownsType: (entityType: string) => boolean,
): Promise<EntityRunAuthority> {
  const access = await call.access();
  const ownedByPackage = (entityType: string): boolean =>
    call.asPackage === true && ownsType(entityType);
  return Object.freeze({
    entities: createPackageEntityReader(
      context.entityService,
      () => call,
      ownsType,
    ),
    scope: (entityType: string): ContentVisibility =>
      packageReadScope(call, ownsType(entityType), access),
    refusal: (
      entityType: string,
      action: "create" | "update" | "delete",
    ): string | undefined => {
      if (ownedByPackage(entityType)) return undefined;
      try {
        context.permissions.assertEntityActionAllowed(entityType, action, {
          userPermissionLevel: access.permissionLevel,
        });
        return undefined;
      } catch (error) {
        // The policy's refusal names the action and the level it needs.
        return getErrorMessage(error);
      }
    },
    visibilityRefusal: (
      entityType: string,
      visibility: ContentVisibility,
    ): string | undefined =>
      ownedByPackage(entityType) ||
      canWriteVisibility(access.permissionLevel, visibility)
        ? undefined
        : `A ${access.permissionLevel} requester cannot write a ${visibility} ${entityType}`,
  });
}

/** What a declared job may write, and the policy its writes are held to. */
export interface EntityJobWrites {
  /** The type whose `jobs` slot declares the job: the one type it writes. */
  readonly declaring: AnyEntityDefinition;
  /** The level a type's action needs under the brain's policy. */
  requiredLevel(
    entityType: string,
    action: "create" | "update" | "delete",
  ): EntityActionRequiredLevel | undefined;
}

/**
 * The writes a declared job's `handle` makes: the declaring type's records,
 * as the run's authority, with the service writer's semantics. A requester
 * is also held to the visibility they may write.
 */
export function entityJobWriter(
  context: EntityPluginContext,
  call: QueuedJobCall,
  authority: EntityRunAuthority,
  ownsType: (entityType: string) => boolean,
  writes: EntityJobWrites,
): OwnedEntityWriter<AnyEntityDefinition> {
  return createOwnedEntityWriter(
    entityJobWriteBinding(context, call, authority, ownsType, writes),
  );
}

/** A job's asset-backed records of its declaring type, bound as its writes are. */
export function entityJobAssets(
  context: EntityPluginContext,
  call: QueuedJobCall,
  authority: EntityRunAuthority,
  ownsType: (entityType: string) => boolean,
  writes: EntityJobWrites,
): EntityRuntimeAssets {
  return createOwnedAssetWriter(
    entityJobWriteBinding(context, call, authority, ownsType, writes),
  );
}

function entityJobWriteBinding(
  context: EntityPluginContext,
  call: QueuedJobCall,
  authority: EntityRunAuthority,
  ownsType: (entityType: string) => boolean,
  writes: EntityJobWrites,
): OwnedAssetWriterBinding<QueuedJobCall> {
  const { declaring } = writes;
  return {
    entityService: context.entityService,
    owned: (definition): AnyEntityDefinition => {
      if (definition.type !== declaring.type) {
        throw new SdkError("permission_denied", {
          message: `A ${declaring.type} job may only write ${declaring.type} records, and "${definition.type}" is not its type`,
        });
      }
      return declaring;
    },
    currentCall: () => call,
    assertWriteAllowed: (entityType, action, current) =>
      assertOwnedWriteAllowed(
        writes.requiredLevel(entityType, action),
        entityType,
        action,
        current,
      ),
    readScope: (current, entityType, access) =>
      packageReadScope(current, ownsType(entityType), access),
    assertCreateVisibility: async (entityType, visibility): Promise<void> => {
      const refusal = authority.visibilityRefusal(entityType, visibility);
      if (refusal) {
        throw new SdkError("permission_denied", {
          message: refusal,
          publicMessage: refusal,
        });
      }
    },
  };
}

/**
 * Reads and writes of the declaring type as the package acting as itself,
 * with no caller behind it: its own types at every visibility and past the
 * action policy, other types at its own grant, its writes attributed to it.
 */
export async function packageEntityWrites(
  context: EntityPluginContext,
  pluginId: string,
  ownsType: (entityType: string) => boolean,
  writes: EntityJobWrites,
): Promise<EntityReader & OwnedEntityWriter<AnyEntityDefinition>> {
  const call: QueuedJobCall = {
    ...packageSelfCall(context.jobAuthority),
    eventContext: { actor: { kind: "service", serviceId: pluginId } },
  };
  const authority = await runAuthority(context, call, ownsType);
  return Object.freeze({
    ...authority.entities,
    ...entityJobWriter(context, call, authority, ownsType, writes),
  });
}
