import { sha256Hex } from "@brains/utils/hash";
import { normalizeInterfacePrincipal } from "./interface-principal";

export function createExternalActorId(source: string, subject: string): string {
  const qualifiedSubject = subject.startsWith(`${source}:`)
    ? subject
    : `${source}:${subject}`;
  const digest = sha256Hex(qualifiedSubject);
  return `ext_${digest}`;
}

export function hashInterfacePrincipal(
  interfaceType: string,
  subject: string,
): string {
  return sha256Hex(normalizeInterfacePrincipal(interfaceType, subject));
}
