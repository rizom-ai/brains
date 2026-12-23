import type {
  AuthBackend,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { type OperatorCaller } from "@brains/sdk/services";
import { capitalize } from "@brains/utils/string-utils";
import type { z } from "@brains/utils/zod";
import {
  announcePeople,
  mutationContext,
  requireAuthBackend,
  type PreparedConfirmation,
  type StatusResultSchema,
} from "./workspace-format";
import type {
  identityIdInputSchema,
  identityInputSchema,
  passkeyInputSchema,
  roleInputSchema,
  statusInputSchema,
  unlinkPeerInputSchema,
} from "./people-actions";
import {
  type PeopleData,
  type SelectedSchema,
  type UserInputSchema,
} from "./people-actions";

/** Channels that recognize a person; passkeys are listed under Sign-in. */
export function isLinkedIdentity(identity: {
  type: string;
  revokedAt?: number | undefined;
}): boolean {
  return identity.revokedAt === undefined && identity.type !== "passkey";
}

/** A brain the person signs in through, which more than a channel ends with. */
function isLinkedBrain(identity: { type: string }): boolean {
  return identity.type === "oauth";
}

/**
 * The same names Account gives a person's own passkeys: the one they chose,
 * or its kind until they name it.
 */
export function passkeyKindLabel(passkey: {
  name?: string | undefined;
  credentialBackedUp: boolean;
}): string {
  if (passkey.name) return passkey.name;
  return passkey.credentialBackedUp ? "Synced passkey" : "Device passkey";
}

function defaultAnchor(
  displayName: string,
  administeredBy: number,
): {
  kind: "person";
  configuredKind: "person";
  displayName: string;
  administeredBy: number;
} {
  return {
    kind: "person",
    configuredKind: "person",
    displayName,
    administeredBy,
  };
}

function personName(
  users: Awaited<ReturnType<AuthBackend["listAdminUsers"]>>,
  userId: string,
): string {
  return users.find((user) => user.userId === userId)?.displayName ?? "person";
}

async function loadBrainAnchor(
  authService: AuthBackend,
): Promise<Awaited<ReturnType<AuthBackend["getBrainAnchor"]>> | undefined> {
  try {
    return await authService.getBrainAnchor();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "Brain anchor is not configured"
    ) {
      return undefined;
    }
    throw error;
  }
}

type StatusResult = z.output<StatusResultSchema>;

/** What the People tab and the agent's admin tools run, one place for both. */
export interface PeopleHandlers {
  read(
    caller: OperatorCaller | null,
    input: z.output<SelectedSchema>,
  ): Promise<PeopleData>;
  updateRole(
    caller: OperatorCaller | null,
    input: z.output<typeof roleInputSchema>,
  ): Promise<StatusResult>;
  prepareUpdateRole(
    input: z.output<typeof roleInputSchema>,
  ): Promise<PreparedConfirmation>;
  updateStatus(
    caller: OperatorCaller | null,
    input: z.output<typeof statusInputSchema>,
  ): Promise<StatusResult>;
  prepareUpdateStatus(
    input: z.output<typeof statusInputSchema>,
  ): Promise<PreparedConfirmation>;
  remove(
    caller: OperatorCaller | null,
    input: z.output<UserInputSchema>,
  ): Promise<StatusResult>;
  prepareRemove(
    input: z.output<UserInputSchema>,
  ): Promise<PreparedConfirmation>;
  revokePasskey(
    caller: OperatorCaller | null,
    input: z.output<typeof passkeyInputSchema>,
  ): Promise<StatusResult>;
  prepareRevokePasskey(
    input: z.output<typeof passkeyInputSchema>,
  ): PreparedConfirmation;
  revokeSessions(
    caller: OperatorCaller | null,
    input: z.output<UserInputSchema>,
  ): Promise<StatusResult>;
  prepareRevokeSessions(
    input: z.output<UserInputSchema>,
  ): Promise<PreparedConfirmation>;
  attachIdentity(
    caller: OperatorCaller | null,
    input: z.output<typeof identityInputSchema>,
  ): Promise<StatusResult>;
  detachIdentity(
    caller: OperatorCaller | null,
    input: z.output<typeof identityIdInputSchema>,
  ): Promise<StatusResult>;
  prepareDetachIdentity(
    input: z.output<typeof identityIdInputSchema>,
  ): Promise<PreparedConfirmation>;
  unlinkPeer(
    caller: OperatorCaller | null,
    input: z.output<typeof unlinkPeerInputSchema>,
  ): Promise<StatusResult>;
  prepareUnlinkPeer(
    input: z.output<typeof unlinkPeerInputSchema>,
  ): PreparedConfirmation;
}

export function createPeopleHandlers(
  runtime: Pick<ServiceRuntime, "auth" | "messaging">,
): PeopleHandlers {
  const auth = (): AuthBackend => requireAuthBackend(runtime);
  const nameOf = async (userId: string): Promise<string> =>
    personName(await auth().listAdminUsers(), userId);
  return {
    read: async (caller, normalized): Promise<PeopleData> => {
      const authService = auth();
      const [configuredAnchor, users, channels, groups] = await Promise.all([
        loadBrainAnchor(authService),
        authService.listAdminUsers(),
        authService.listInvitationChannels(),
        authService.peopleGroups.list(),
      ]);
      const userIds = new Map(
        users.map((user) => [user.personId, user.userId]),
      );
      const people = users.filter((user) => user.status !== "invited");
      const fallbackAnchor =
        people.find((user) => user.isAnchor) ??
        people.find(
          (user) => user.role === "admin" && user.status === "active",
        );
      const anchor =
        configuredAnchor ??
        defaultAnchor(
          fallbackAnchor?.displayName ?? "Brain owner",
          people.filter(
            (user) => user.role === "admin" && user.status === "active",
          ).length,
        );
      const active = people.filter((user) => user.status === "active");
      const channelNames = new Map(
        channels.map((channel) => [channel.type, channel.displayName]),
      );
      return {
        query: normalized,
        anchor: {
          kind: anchor.kind,
          configuredKind: anchor.configuredKind,
          displayName: anchor.displayName,
          administeredBy: anchor.administeredBy,
        },
        people: people.flatMap((user) => {
          if (user.status === "invited") return [];
          return [
            {
              userId: user.userId,
              displayName: user.displayName,
              role: user.role,
              status: user.status,
              isAnchor: user.isAnchor,
              isSelf: caller?.actor.id === user.userId,
              ...(user.profileEntityId
                ? { profileEntityId: user.profileEntityId }
                : {}),
              passkeys: user.passkeys.map((passkey) => ({
                id: passkey.id,
                kind: passkeyKindLabel(passkey),
                createdAt: passkey.createdAt,
              })),
              identities: user.identities
                .filter(isLinkedIdentity)
                .map((identity) => ({
                  id: identity.id,
                  type: identity.type,
                  displayName: isLinkedBrain(identity)
                    ? "Linked brain"
                    : (channelNames.get(identity.type) ??
                      capitalize(identity.type)),
                  label: identity.label ?? "Connected identity",
                  verified: identity.verifiedAt !== undefined,
                })),
              peers: user.externalPeers.map((peer) => ({
                peerId: peer.peerId,
                verificationStatus: peer.verificationStatus,
              })),
            },
          ];
        }),
        groups: groups.map((group) => ({
          groupId: group.id,
          name: group.name,
          memberUserIds: group.memberPersonIds.flatMap(
            (personId) => userIds.get(personId) ?? [],
          ),
        })),
        activeCount: active.length,
        activeAdminCount: active.filter((user) => user.role === "admin").length,
        suspendedCount: people.length - active.length,
        channelTypes: channels.map((channel) => ({
          type: channel.type,
          displayName: channel.displayName,
        })),
      };
    },
    updateRole: async (caller, input): Promise<StatusResult> => {
      await auth().updateUserRole(
        input.userId,
        input.role,
        mutationContext(caller),
      );
      await announcePeople(runtime);
      return { status: `Role changed to ${capitalize(input.role)}.` };
    },
    prepareUpdateRole: async (input): Promise<PreparedConfirmation> => ({
      summary: `Change ${await nameOf(input.userId)}’s role to ${capitalize(input.role)}?`,
      revision: `${input.userId}:${input.role}`,
    }),
    updateStatus: async (caller, input): Promise<StatusResult> => {
      await auth().updateUserStatus(
        input.userId,
        input.status,
        mutationContext(caller),
      );
      await announcePeople(runtime);
      return { status: `Person ${input.status}.` };
    },
    prepareUpdateStatus: async (input): Promise<PreparedConfirmation> => ({
      summary: `${input.status === "active" ? "Reactivate" : "Suspend"} ${await nameOf(input.userId)}?`,
      revision: `${input.userId}:${input.status}`,
    }),
    remove: async (caller, input): Promise<StatusResult> => {
      await auth().deleteSuspendedUser(input.userId, mutationContext(caller));
      await announcePeople(runtime);
      return { status: "Suspended person permanently deleted." };
    },
    prepareRemove: async (input): Promise<PreparedConfirmation> => ({
      summary: `Permanently delete ${await nameOf(input.userId)}? Audit history is retained.`,
      revision: input.userId,
    }),
    revokePasskey: async (caller, input): Promise<StatusResult> => {
      await auth().revokePasskey(input.credentialId, mutationContext(caller));
      return { status: "Passkey revoked." };
    },
    prepareRevokePasskey: (input): PreparedConfirmation => ({
      summary: "Revoke this passkey immediately?",
      revision: `${input.userId}:${input.credentialId}`,
    }),
    revokeSessions: async (caller, input): Promise<StatusResult> => {
      const revoked = await auth().revokeUserSessionsAndRefreshTokens(
        input.userId,
        mutationContext(caller),
      );
      return {
        status: `Revoked ${revoked.sessions} sessions and ${revoked.refreshTokens} refresh tokens.`,
      };
    },
    prepareRevokeSessions: async (input): Promise<PreparedConfirmation> => ({
      summary: `Sign ${await nameOf(input.userId)} out everywhere?`,
      revision: input.userId,
    }),
    attachIdentity: async (caller, input): Promise<StatusResult> => {
      await auth().attachIdentity(
        {
          userId: input.userId,
          type: input.type,
          subject: input.subject,
          ...(input.issuer ? { issuer: input.issuer } : {}),
          ...(input.label ? { label: input.label } : {}),
          verifiedAt: Date.now(),
          source: { kind: "admin" },
        },
        mutationContext(caller),
      );
      return { status: "Verified channel attached." };
    },
    detachIdentity: async (caller, input): Promise<StatusResult> => {
      await auth().detachIdentity(input.identityId, mutationContext(caller));
      return { status: "Identity detached." };
    },
    prepareDetachIdentity: async (input): Promise<PreparedConfirmation> => {
      const identity = (await auth().listUserIdentities(input.userId)).find(
        (candidate) => candidate.id === input.identityId,
      );
      return {
        summary:
          identity && isLinkedBrain(identity)
            ? `Remove ${identity.label ?? "this linked brain"} as a way for ${await nameOf(input.userId)} to sign in? This ends all their sessions, Claude connections and app passwords, and unlinks the Matrix account that came with it.`
            : "Detach this channel identity?",
        revision: `${input.userId}:${input.identityId}`,
      };
    },
    unlinkPeer: async (caller, input): Promise<StatusResult> => {
      await auth().unlinkExternalPeer(input, mutationContext(caller));
      return { status: "External peer unlinked from the local person." };
    },
    prepareUnlinkPeer: (input): PreparedConfirmation => ({
      summary: `Unlink ${input.peerId}? Local access will not change.`,
      revision: `${input.peerId}:${input.userId}`,
    }),
  };
}
