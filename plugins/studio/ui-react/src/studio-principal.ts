import type { AuthAccountRole } from "@brains/contracts";

const ACCOUNT_ROLES: readonly AuthAccountRole[] = [
  "public",
  "trusted",
  "admin",
];

/** The role Studio was rendered for. The server decides again. */
export function principalRole(): AuthAccountRole {
  const role = document
    .querySelector("[data-studio-root]")
    ?.getAttribute("data-studio-principal-role");
  return ACCOUNT_ROLES.find((candidate) => candidate === role) ?? "public";
}

/** Whether this person may not make a new entry of a type public. */
export function noPublic(entityType: "note" | "document"): boolean {
  return Boolean(
    document
      .querySelector("[data-studio-root]")
      ?.getAttribute("data-studio-no-public")
      ?.split(" ")
      .includes(entityType),
  );
}
