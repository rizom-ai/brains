import {
  isDoorAccount,
  type AuthPrincipal,
  type DoorSpeaker,
} from "@brains/contracts";
import type { UserPermissionLevel } from "@brains/sdk/interfaces";
import type { PermissionLookupContext } from "@brains/sdk/internal/interface-runtime";
import type { ChatPlatform } from "./types";

/**
 * The permission surface this resolver reads from the plugin context. Narrow
 * on purpose so tests can supply a plain object.
 */
export interface ChatPermissionLookup {
  getUserLevel(
    interfaceType: string,
    userId: string,
    context?: PermissionLookupContext,
  ): UserPermissionLevel;
  isAnchor(interfaceType: string, userId: string): boolean;
}

/**
 * The auth lookup this resolver needs, injected like {@link ChatPermissionLookup}
 * rather than read from the auth-service module singleton. Reaching for the
 * singleton left tests no way to supply a principal except by replacing an
 * internal workspace module, which only takes effect if nothing has imported
 * it yet — so whether it worked depended on test file order.
 */
export interface ChatIdentityAccess {
  resolveIdentityAccess(input: {
    type: string;
    subject: string;
  }): Promise<
    | { state: "resolved"; principal: AuthPrincipal }
    | { state: "denied" }
    | { state: "unbound" }
  >;
}

export interface ChatIdentityResolution {
  permissionLevel: UserPermissionLevel;
  isAnchor: boolean;
  /** Present only when the speaker is bound to a brain account. */
  principal?: AuthPrincipal | undefined;
}

/**
 * Resolve who is speaking, preferring a linked brain account over the
 * interface's permission rules.
 *
 * A resolved principal wins outright — that is what lets a connected account
 * both raise and lower the level a config grant would give. A denied binding
 * (revoked, suspended) drops to public without consulting the rules, so
 * revocation cannot be undone by a channel-wide grant. Only unbound speakers
 * fall through to permission rules.
 *
 * Each platform resolves under its own channel type: the chat interface
 * registers a `discord` and a `slack` descriptor, and the adapter hands over
 * the same user id an Admin attaches.
 */
export async function resolveChatIdentity(
  permissions: ChatPermissionLookup,
  platform: ChatPlatform,
  userId: string,
  permissionContext: PermissionLookupContext,
  identityAccess: ChatIdentityAccess | undefined,
): Promise<ChatIdentityResolution> {
  const resolution = await identityAccess?.resolveIdentityAccess({
    type: platform,
    subject: userId,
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
      platform,
      userId,
      permissionContext,
    ),
    isAnchor: permissions.isAnchor(platform, userId),
  };
}

/**
 * Resolve who someone is wherever they are: as a linked person, or as an
 * account the brain's configuration names. What a configured space grants
 * whoever speaks in it does not say who they are, so it is left out: the
 * permission rules grant that only for a channel, and none is given.
 */
export function resolveOwnIdentity(
  permissions: ChatPermissionLookup,
  platform: ChatPlatform,
  userId: string,
  identityAccess: ChatIdentityAccess | undefined,
): Promise<ChatIdentityResolution> {
  return resolveChatIdentity(permissions, platform, userId, {}, identityAccess);
}

/** Whether someone's own identity makes them one of the team, not a guest. */
export function isOfTeam(own: ChatIdentityResolution): boolean {
  return own.isAnchor || own.permissionLevel !== "public";
}

/**
 * Resolve who is speaking, also through a channel connected to a room. Such
 * a person keeps in the room what they may do in their channel: connecting it
 * gives nobody more rights, or fewer. An account that speaks for nobody has
 * none, whatever the rules say of Matrix users.
 */
export async function resolveSpeaker(
  deps: {
    permissions: ChatPermissionLookup;
    identityAccess: ChatIdentityAccess | undefined;
    doorSpeaker: (account: string) => Promise<DoorSpeaker | undefined>;
  },
  platform: ChatPlatform,
  userId: string,
  context: PermissionLookupContext,
): Promise<ChatIdentityResolution> {
  const { permissions, identityAccess } = deps;
  if (platform !== "matrix" || !isDoorAccount(userId))
    return resolveChatIdentity(
      permissions,
      platform,
      userId,
      context,
      identityAccess,
    );
  const speaker = await deps.doorSpeaker(userId);
  if (!speaker) return { permissionLevel: "public", isAnchor: false };
  return resolveChatIdentity(
    permissions,
    speaker.platform,
    speaker.person,
    { channelId: speaker.channelId, isBot: false },
    identityAccess,
  );
}
