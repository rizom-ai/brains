import {
  createExternalActorId,
  type ActorRef,
  type AuthIdentityAccessResolution,
  type AuthPrincipal,
} from "@brains/contracts";
import type {
  PermissionLookupContext,
  UserPermissionLevel,
} from "@brains/templates";

/**
 * The permission surface this resolver reads from the plugin context. Narrow
 * on purpose so tests can supply a plain object.
 */
export interface ChannelPermissionLookup {
  getUserLevel(
    channelType: string,
    subject: string,
    context?: PermissionLookupContext,
  ): UserPermissionLevel;
  isAnchor(channelType: string, subject: string): boolean;
}

/**
 * The auth lookup this resolver needs, injected like
 * {@link ChannelPermissionLookup}; auth's backend is one.
 */
export interface ChannelIdentityAccess {
  resolveIdentityAccess(input: {
    type: string;
    subject: string;
  }): Promise<AuthIdentityAccessResolution>;
}

export interface ChannelIdentity {
  permissionLevel: UserPermissionLevel;
  isAnchor: boolean;
  /** Present only when the speaker is bound to a brain account. */
  principal?: AuthPrincipal | undefined;
}

/**
 * Resolve who is speaking on a channel, preferring a linked brain account
 * over the brain's permission rules.
 *
 * A resolved principal wins outright — that is what lets a connected account
 * both raise and lower the level a config grant would give. A denied binding
 * (revoked, suspended) drops to public without consulting the rules, so
 * revocation cannot be undone by a channel-wide grant. Only unbound speakers
 * fall through to permission rules.
 *
 * Each platform resolves under its own channel type: the one its descriptor
 * registers, with the user id an Admin attaches.
 */
export async function resolveChannelIdentity(
  permissions: ChannelPermissionLookup,
  channelType: string,
  subject: string,
  permissionContext: PermissionLookupContext,
  identityAccess: ChannelIdentityAccess | undefined,
): Promise<ChannelIdentity> {
  const resolution = await identityAccess?.resolveIdentityAccess({
    type: channelType,
    subject,
  });
  if (resolution?.state === "resolved") {
    return {
      permissionLevel: resolution.principal.permissionLevel,
      isAnchor: resolution.principal.isAnchor,
      principal: resolution.principal,
    };
  }
  if (resolution?.state === "denied") {
    return { permissionLevel: "public", isAnchor: false };
  }

  return {
    permissionLevel: permissions.getUserLevel(
      channelType,
      subject,
      permissionContext,
    ),
    isAnchor: permissions.isAnchor(channelType, subject),
  };
}

/**
 * Whom a speaker's messages are attributed to. One bound to a brain account
 * is attributed to that account, so their messages stay linked across
 * interfaces. Unbound speakers keep the platform-scoped external id.
 */
export function channelActorRef(
  channelType: string,
  subject: string,
  principal: AuthPrincipal | undefined,
): ActorRef {
  return principal
    ? {
        kind: "user",
        userId: principal.userId,
        ...(principal.canonicalId
          ? { canonicalId: principal.canonicalId }
          : {}),
      }
    : {
        kind: "external",
        externalActorId: createExternalActorId(channelType, subject),
      };
}
