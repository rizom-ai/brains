import { isDoorAccount, type DoorSpeaker } from "@brains/contracts";
import {
  resolveChannelIdentity,
  type ChannelIdentity,
  type ChannelIdentityAccess,
  type ChannelPermissionLookup,
  type PermissionLookupContext,
} from "@brains/sdk/internal/interface-runtime";
import type { ChatPlatform } from "./types";

/**
 * Resolve who someone is wherever they are: as a linked person, or as an
 * account the brain's configuration names. What a configured space grants
 * whoever speaks in it does not say who they are, so it is left out: the
 * permission rules grant that only for a channel, and none is given.
 */
export function resolveOwnIdentity(
  permissions: ChannelPermissionLookup,
  platform: ChatPlatform,
  userId: string,
  identityAccess: ChannelIdentityAccess | undefined,
): Promise<ChannelIdentity> {
  return resolveChannelIdentity(
    permissions,
    platform,
    userId,
    {},
    identityAccess,
  );
}

/** Whether someone's own identity makes them one of the team, not a guest. */
export function isOfTeam(own: ChannelIdentity): boolean {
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
    permissions: ChannelPermissionLookup;
    identityAccess: ChannelIdentityAccess | undefined;
    doorSpeaker: (account: string) => Promise<DoorSpeaker | undefined>;
  },
  platform: ChatPlatform,
  userId: string,
  context: PermissionLookupContext,
): Promise<ChannelIdentity> {
  const { permissions, identityAccess } = deps;
  if (platform !== "matrix" || !isDoorAccount(userId))
    return resolveChannelIdentity(
      permissions,
      platform,
      userId,
      context,
      identityAccess,
    );
  const speaker = await deps.doorSpeaker(userId);
  if (!speaker) return { permissionLevel: "public", isAnchor: false };
  return resolveChannelIdentity(
    permissions,
    speaker.platform,
    speaker.person,
    { channelId: speaker.channelId, isBot: false },
    identityAccess,
  );
}
