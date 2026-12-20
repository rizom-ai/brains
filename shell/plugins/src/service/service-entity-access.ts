import { SdkError } from "@brains/contracts";
import type { CallerAccess } from "@brains/content-service";
import type { IShell } from "../interfaces";
import type { AnyEntityDefinition } from "../entity/entity-definition-contract";
import {
  assertOwnedWriteAllowed,
  createOwnedEntityWriter,
} from "../entity/owned-entity-writer-runtime";
import type { ServicePluginContext } from "./context";
import { createPackageEntityReader, packageReadScope } from "./job-authority";
import type { ServiceCall, ServiceCalls } from "./service-calls";
import type { ServiceEntityAccess } from "./service-definition-contract";

/** The package whose header's types a slot's `entities` reads and writes. */
export interface EntityAccessOwner {
  readonly publicId: string;
  /** The types the package's header declares. */
  readonly entities: readonly AnyEntityDefinition[];
  readonly calls: ServiceCalls;
  readonly context: ServicePluginContext;
  readonly shell: () => IShell;
}

/** Whether the package declares this type in its header. */
function ownsType(owner: EntityAccessOwner, entityType: string): boolean {
  return owner.entities.some(({ type }) => type === entityType);
}

/**
 * Where a read of a type looks: the package acting as itself sees its own
 * types at every visibility, and everything else at the caller's.
 */
function readScope(
  owner: EntityAccessOwner,
  call: ServiceCall,
  entityType: string,
  access: CallerAccess,
): CallerAccess["visibilityScope"] {
  return packageReadScope(call, ownsType(owner, entityType), access);
}

/** The declaration that grants a write, or a refusal. */
function ownedDefinition(
  owner: EntityAccessOwner,
  definition: AnyEntityDefinition,
): AnyEntityDefinition {
  const declared = owner.entities.find((entity) => entity === definition);
  if (!declared) {
    throw new SdkError("permission_denied", {
      message: `Service "${owner.publicId}" may only write the entity types its header declares, and "${definition.type}" is not one of them`,
    });
  }
  return declared;
}

/**
 * Held to the type's action policy at the caller's permission level. The
 * policy governs callers: the package acting as itself writes its own
 * types as a class plugin does, and a `never` rule closes a type to system
 * tools, not to the package that owns it.
 */
async function assertWriteAllowed(
  owner: EntityAccessOwner,
  entityType: string,
  action: "create" | "update" | "delete",
  call: ServiceCall,
): Promise<void> {
  await assertOwnedWriteAllowed(
    owner
      .shell()
      .getPermissionService()
      .getEntityActionRequiredLevel(entityType, action),
    entityType,
    action,
    call,
  );
}

/**
 * The one `entities` a slot is given: definition-typed reads and writes to
 * the header's types, each as the current caller.
 */
export function createServiceEntityAccess(
  owner: EntityAccessOwner,
): ServiceEntityAccess<AnyEntityDefinition> {
  const context = owner.context;
  const access: ServiceEntityAccess<AnyEntityDefinition> = {
    ...createPackageEntityReader(
      context.entityService,
      () => owner.calls.currentCall(),
      (entityType) => ownsType(owner, entityType),
    ),
    ...createOwnedEntityWriter({
      entityService: context.entityService,
      owned: (definition) => ownedDefinition(owner, definition),
      currentCall: () => owner.calls.currentCall(),
      assertWriteAllowed: (entityType, action, call) =>
        assertWriteAllowed(owner, entityType, action, call),
      readScope: (call, entityType, callerAccess) =>
        readScope(owner, call, entityType, callerAccess),
    }),
  };
  return Object.freeze(access);
}
