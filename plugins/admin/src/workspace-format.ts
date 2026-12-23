import {
  peopleChangedChannel,
  SdkError,
  type AuthAdminUserSummary,
} from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import type { statusResultSchema } from "./setup-forms";
import type { OperatorCaller } from "@brains/sdk/services";
import type {
  AuthBackend,
  ServiceRuntime,
  ServiceStudio,
} from "@brains/sdk/internal/service-runtime";

/** A workspace as the service's Studio registers it. */
export type AdminWorkspaceRegistration = Parameters<
  ServiceStudio["register"]
>[0];

export interface AdminWorkspaceSource {
  readonly registration: AdminWorkspaceRegistration;
  readonly actionIds: readonly string[];
}

export function adminWorkspaceSource(
  registration: AdminWorkspaceRegistration,
  actions: readonly { readonly name: string }[],
): AdminWorkspaceSource {
  return {
    registration,
    actionIds: actions.map((action) => action.name),
  };
}

const workspaceDateFormatter = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
});

export function formatWorkspaceDate(timestamp: number): string {
  return workspaceDateFormatter.format(new Date(timestamp));
}

export function requireAuthBackend(
  runtime: Pick<ServiceRuntime, "auth">,
): AuthBackend {
  const authService = runtime.auth();
  if (!authService) {
    throw new Error("Administration workspace requires auth-service");
  }
  return authService;
}

/** Tell what follows people, such as a group's room, to look again. */
export async function announcePeople(
  runtime: Pick<ServiceRuntime, "messaging">,
): Promise<void> {
  await runtime.messaging.broadcast(peopleChangedChannel, {});
}

/** Who an administration action acts as: only a signed-in actor may take one. */
export function mutationContext(caller: OperatorCaller | null): {
  actorUserId: string;
} {
  if (!caller) {
    throw new SdkError("permission_denied", {
      publicMessage: "Administration action requires a signed-in actor",
    });
  }
  return { actorUserId: caller.actor.id };
}

export function adminUserOptions(
  users: readonly Pick<
    AuthAdminUserSummary,
    "userId" | "displayName" | "status"
  >[],
): { userId: string; displayName: string }[] {
  return users.flatMap((user) =>
    user.status === "invited"
      ? []
      : [{ userId: user.userId, displayName: user.displayName }],
  );
}

/**
 * Where a person came from, in words an operator recognizes. Local members
 * belong to this brain; a vouching peer reads as its domain rather than the
 * raw identifier, since `did:web` encodes the domain it was issued for.
 * Identifiers with no readable form (`did:plc`, opaque handles) are shown
 * unchanged rather than mangled.
 */
export function peerOriginLabel(peerId: string | undefined): string {
  if (!peerId) return "This brain";
  const webPrefix = "did:web:";
  if (!peerId.startsWith(webPrefix)) return peerId;
  const encoded = peerId.slice(webPrefix.length);
  if (encoded.length === 0) return peerId;
  return encoded.split(":").map(decodeURIComponent).join("/");
}

/** A strict object schema of the given shape, as the admin schemas declare. */
export type Strict<TShape extends z.core.$ZodLooseShape> = z.ZodObject<
  TShape,
  z.core.$strict
>;

/** The `{ status }` most administration actions answer with. */
export type StatusResultSchema = typeof statusResultSchema;

/** What a prepared confirmation asks, and the state it is held to. */
export interface PreparedConfirmation {
  summary: string;
  revision: string;
}
