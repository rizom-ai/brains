import {
  SdkError,
  type RuntimeInterfacePrincipalState,
} from "@brains/contracts";
import {
  isGroupingContributor,
  type BaseEntity,
  type EntityMutationResult,
} from "@brains/entity-service";
import type { AuthBackend } from "../contracts/auth";
import type { IShell } from "../interfaces";
import type {
  AccountSettingsValue,
  AnyAccountSettingsDefinition,
} from "../operator/account-settings-definition-contract";
import type {
  AccountSettingsBackend,
  AccountSettingsRegistration,
  RegisterAccountSettingsInput,
} from "../operator/account-settings-registry";
import type { StudioWorkspaceRegistry } from "../operator/studio-workspace-registry";
import type { ServicePluginContext } from "./context";
import {
  claimableSystemTypes,
  type ClaimedSystemType,
} from "./claimed-system-types";
import {
  type ServiceAccountSettingsRegistry,
  type ServiceAuthAuthority,
  type ServiceGroupings,
} from "./service-runtime-namespaces";

/**
 * The capabilities a first-party service is handed beyond the public ones:
 * its own account settings, Studio's workspaces and groupings, the brain's
 * auth authority and the shell system types it claims. Each is refused to a
 * service that may not hold it.
 */

/** The service a capability is handed to. */
export interface CapabilityHolder {
  readonly pluginId: string;
  readonly publicId: string;
  readonly packageName: string;
  readonly context: ServicePluginContext;
  /** The service's scoped shell; refused before it has one. */
  readonly shell: () => IShell;
  /** Undoes a claim when the service shuts down. */
  readonly release: (undo: () => void) => void;
}

/**
 * The package's own account settings, as its class kept them: registered
 * under its plugin id, and only the registrations it made reached.
 */
export function accountSettingsRegistryFor(
  holder: CapabilityHolder,
): ServiceAccountSettingsRegistry {
  const registry = holder.context.accountSettings;
  const owned = new Set<string>();
  const refusal = (): Error =>
    new Error(
      `Service "${holder.pluginId}" reaches only the account settings it registered`,
    );
  const own = (registrationId: string): void => {
    if (!owned.has(registrationId)) throw refusal();
  };
  const pluginId = holder.pluginId;
  function register<TDefinition extends AnyAccountSettingsDefinition>(
    input: RegisterAccountSettingsInput<TDefinition>,
  ): AccountSettingsRegistration<TDefinition> {
    if (input.ownerPluginId !== pluginId) {
      throw new Error(
        `Service "${pluginId}" registers account settings only under its own plugin id`,
      );
    }
    const registration = registry.register(input);
    owned.add(registration.id);
    return registration;
  }
  async function getForActor<TDefinition extends AnyAccountSettingsDefinition>(
    registration: AccountSettingsRegistration<TDefinition>,
    actorId: string,
  ): Promise<AccountSettingsValue<TDefinition> | null> {
    own(registration.id);
    return registry.getForActor(registration, actorId);
  }
  return Object.freeze({
    register,
    getForActor,
    save: async (registrationId, actorId, values): Promise<void> => {
      own(registrationId);
      await registry.save(registrationId, actorId, values);
    },
    delete: async (registrationId, actorId): Promise<boolean> => {
      own(registrationId);
      return registry.delete(registrationId, actorId);
    },
  } satisfies ServiceAccountSettingsRegistry);
}

/** The brain's workspace registry, which Studio hosts; refused to any other package. */
export function studioWorkspaceRegistryFor(
  holder: CapabilityHolder,
): StudioWorkspaceRegistry {
  if (holder.pluginId !== "studio") {
    throw new Error(
      `Service "${holder.pluginId}" cannot host the brain's workspaces: Studio does; register through studio`,
    );
  }
  return holder.context.studioWorkspaceRegistry;
}

/** The brain's groupings, which Studio owns; refused to any other package. */
export function studioGroupingsFor(holder: CapabilityHolder): ServiceGroupings {
  if (holder.pluginId !== "studio") {
    throw new Error(
      `Service "${holder.pluginId}" cannot reach the brain's groupings: Studio owns them`,
    );
  }
  const { entities, entityService } = holder.context;
  const sourceTypes = new Set<string>();
  return Object.freeze({
    validateGroupings: (groupings) => entities.validateGroupings(groupings),
    replaceGroupings: (groupings, options) =>
      entities.replaceGroupings(groupings, options),
    registerGroupingSource: (source): void => {
      entities.registerGroupingSource(source);
      sourceTypes.add(source.entityType);
    },
    registerPersistValidator: (type, validator): void => {
      if (
        !sourceTypes.has(type) &&
        !isGroupingContributor(
          entities.getAdapter(type),
          entityService.getEntityTypeConfig(type),
        )
      ) {
        throw new Error(
          `Studio enforces groupings only on a contributing type or its grouping source: ${type} is neither`,
        );
      }
      entities.registerPersistValidator(type, validator);
    },
    getGroupings: () => entities.getGroupings(),
    ensureGroupingsCurrent: () => entities.ensureGroupingsCurrent(),
    ensureGroupingsReady: () => entityService.ensureGroupingsReady(),
    queryGroupingUsage: (request) => entityService.queryGroupingUsage(request),
    queryGroupingMembers: (request) =>
      entityService.queryGroupingMembers(request),
    queryGroupingCatalog: (request) =>
      entityService.queryGroupingCatalog(request),
  } satisfies ServiceGroupings);
}

/**
 * What the brain's auth authority binds through this service, which holds
 * the authority for its shell: one service per brain, released with it.
 */
export function authAuthorityFor(
  holder: CapabilityHolder,
): ServiceAuthAuthority {
  const context = holder.context;
  const shell = holder.shell();
  const claimant = `${holder.packageName}:${holder.publicId}`;
  const held = authAuthorities.get(shell);
  if (held !== undefined && held !== claimant) {
    throw new Error(
      `Service "${claimant}" claims the auth authority, which "${held}" holds`,
    );
  }
  if (held === undefined) {
    authAuthorities.set(shell, claimant);
    holder.release(() => {
      if (authAuthorities.get(shell) === claimant)
        authAuthorities.delete(shell);
    });
  }
  return Object.freeze({
    bind: (backend: AuthBackend): void => {
      holder.release(context.auth.bindBackend(backend));
    },
    accountSettings: Object.freeze({
      registry: context.accountSettings,
      bindBackend: (backend: AccountSettingsBackend): void => {
        holder.release(context.accountSettings.bindBackend(backend));
      },
      accountDeleted: (actorId: string): void => {
        context.accountSettings.accountDeleted(actorId);
      },
    }),
    principals: Object.freeze({
      configuredSeeds: () => context.permissions.getConfiguredPrincipalSeeds(),
      replaceRuntimeState: (state: RuntimeInterfacePrincipalState): void => {
        context.permissions.replaceRuntimePrincipalState(state);
      },
    }),
  });
}

/**
 * Claim a shell system type for this package, as the class kept it: one
 * package per type, released when it shuts down.
 */
export function claimSystemTypeFor(
  holder: CapabilityHolder,
  type: string,
): ClaimedSystemType {
  const context = holder.context;
  if (!claimableSystemTypes.has(type)) {
    throw new Error(
      `Service "${holder.publicId}" cannot claim entity type "${type}": it is not a shell system type`,
    );
  }
  const { entityService } = context;
  if (!entityService.hasEntityType(type)) {
    throw new Error(
      `Service "${holder.publicId}" cannot claim shell system type "${type}": it is not registered`,
    );
  }
  const claims = claimsOf(holder.shell());
  const owner = claims.get(type);
  if (owner !== undefined && owner !== holder.pluginId) {
    throw new Error(
      `Service "${holder.publicId}" cannot claim shell system type "${type}": it is already claimed by "${owner}"`,
    );
  }
  claims.set(type, holder.pluginId);
  holder.release(() => {
    if (claims.get(type) === holder.pluginId) claims.delete(type);
  });
  const claimed = (requested: string): void => {
    if (requested !== type) {
      throw new SdkError("permission_denied", {
        message: `Service "${holder.publicId}" claimed "${type}", not "${requested}"`,
      });
    }
  };
  return Object.freeze({
    type,
    getEntity: async (request): Promise<BaseEntity | null> => {
      claimed(request.entityType);
      return entityService.getEntity(request);
    },
    listEntities: async (request): Promise<BaseEntity[]> => {
      claimed(request.entityType);
      return entityService.listEntities(request);
    },
    createEntity: async (request): Promise<EntityMutationResult> => {
      claimed(request.entity.entityType);
      return entityService.createEntity(request);
    },
    updateEntity: async (request): Promise<EntityMutationResult> => {
      claimed(request.entity.entityType);
      return entityService.updateEntity(request);
    },
    extendFrontmatterSchema: (extension): void => {
      context.entities.extendFrontmatterSchema(type, extension);
    },
    registerPersistValidator: (validator): void => {
      context.entities.registerPersistValidator(type, validator);
    },
  } satisfies ClaimedSystemType);
}

/** Which service holds each shell's auth authority. */
const authAuthorities = new WeakMap<IShell, string>();

/** Which package claimed each shell system type, per shell. */
const systemTypeClaims = new WeakMap<IShell, Map<string, string>>();

function claimsOf(shell: IShell): Map<string, string> {
  const existing = systemTypeClaims.get(shell);
  if (existing) return existing;
  const claims = new Map<string, string>();
  systemTypeClaims.set(shell, claims);
  return claims;
}
