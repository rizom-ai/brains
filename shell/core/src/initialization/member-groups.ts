import type { ActorRef } from "@brains/contracts";
import {
  groupsOfMember,
  keptForMember,
  membershipsOf,
  type GroupMember,
  type KeptForMember,
} from "@brains/plugins";
import type { ShellServices } from "../types/shell-types";
import { resolvePrincipalViaBus } from "./principal-resolution";

type Services = Pick<ShellServices, "authRegistry" | "messageBus">;

/** The active account behind an actor: auth resolves no other. */
async function memberOf(
  { messageBus }: Services,
  actor: ActorRef,
): Promise<GroupMember | null> {
  return resolvePrincipalViaBus(messageBus, "shell:member-groups", actor);
}

/** The people groups someone is in now; every one for an Admin. */
export async function memberGroupIds(
  services: Services,
  actor: ActorRef,
): Promise<string[]> {
  const member = await memberOf(services, actor);
  if (!member) return [];
  const groups = await groupsOfMember(services.authRegistry.get(), member);
  return groups.map(({ id }) => id);
}

/**
 * The names of the groups someone is a member of now, for what their groups
 * let them do: an Admin's own, not every one. Nobody is looked up while the
 * brain grants no group an action.
 */
export async function memberGroupNames(
  services: Services & Pick<ShellServices, "permissionService">,
  actor: ActorRef,
): Promise<string[]> {
  if (!services.permissionService.hasGroupActions()) return [];
  const member = await memberOf(services, actor);
  if (!member) return [];
  const groups = await membershipsOf(services.authRegistry.get(), member);
  return groups.map(({ name }) => name);
}

/**
 * The records kept for the groups someone is in now. None where they ask at
 * another level than their account's: a Trusted person in a public place
 * reads there as the public does.
 */
export async function keptRecordsOf(
  services: Services & Pick<ShellServices, "entityService" | "entityRegistry">,
  actor: ActorRef,
  askedAt: GroupMember["permissionLevel"],
  entityType?: string,
): Promise<KeptForMember[]> {
  const member = await memberOf(services, actor);
  if (member?.permissionLevel !== askedAt) return [];
  return keptForMember(
    services.authRegistry.get(),
    {
      entityService: services.entityService,
      adapters: services.entityRegistry,
    },
    member,
    entityType,
  );
}
