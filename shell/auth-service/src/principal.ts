import type { AuthPrincipal } from "@brains/contracts";
import type { AuthBrainAnchor, AuthUser } from "./runtime-schema";

export function principalFromUser(
  user: AuthUser,
  anchor: AuthBrainAnchor | undefined,
): AuthPrincipal {
  return {
    userId: user.id,
    personId: user.personId,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
    permissionLevel: user.role,
    isAnchor: anchor?.kind === "person" && anchor.subjectId === user.personId,
    ...(user.canonicalId ? { canonicalId: user.canonicalId } : {}),
  };
}
