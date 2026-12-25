import type { ActorRef } from "@brains/contracts";
import {
  groupsOfMember,
  keptForMember,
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

/** The records kept for the groups a Trusted person is in now. */
export async function keptRecordsOf(
  services: Services & Pick<ShellServices, "entityService" | "entityRegistry">,
  actor: ActorRef,
  entityType?: string,
): Promise<KeptForMember[]> {
  const member = await memberOf(services, actor);
  if (!member) return [];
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
