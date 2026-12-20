import { createPrivateKey, X509Certificate } from "node:crypto";
import { lstat, mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { z } from "@brains/utils/zod";
import {
  issueOriginCertificate,
  type IssuedOriginCertificate,
} from "@brains/deploy-support/origin-ca";
import type { FetchLike } from "@brains/utils/fetch-like";
import type { PilotRegistry } from "./load-registry";
import { derivePilotAliases } from "./preview-domain";

const hostname = z
  .hostname()
  .max(253)
  .regex(/^[a-z0-9.-]+\.[a-z][a-z0-9-]*$/);

/** Reject aliases that would give the key authority over another pilot user. */
function originNames(
  registry: PilotRegistry,
  handle: string,
  sharedZone: string,
): string[] {
  const sharedDomain = registry.pilot.domainSuffix;
  if (!hostname.safeParse(sharedDomain.replace(/^\./, "")).success) {
    throw new Error("Invalid shared origin domain");
  }
  const occupied = new Set<string>();
  let selected: string[] | undefined;
  for (const user of registry.users) {
    const { previewDomain, wwwDomain } = derivePilotAliases(user.domain, {
      sharedDomain,
      sharedZone: (user.cloudflareZoneId ?? sharedZone) === sharedZone,
    });
    const names = [
      user.domain,
      previewDomain,
      ...(wwwDomain ? [wwwDomain] : []),
    ];
    for (const name of names) {
      if (!hostname.safeParse(name).success || occupied.has(name)) {
        throw new Error("Invalid or overlapping pilot origin names");
      }
      occupied.add(name);
    }
    if (user.handle === handle) selected = names;
  }
  if (!selected) throw new Error(`Unknown user handle: ${handle}`);
  return selected;
}

// Bun returns undefined for a missing extended key usage extension even
// though the Node declarations give keyUsage a non-optional array type.
function permitsServerAuth(usage: readonly string[] | undefined): boolean {
  return usage === undefined || usage.includes("1.3.6.1.5.5.7.3.1");
}

function validLifetime(cert: X509Certificate): boolean {
  const now = Date.now();
  return (
    Date.parse(cert.validFrom) <= now &&
    Date.parse(cert.validTo) > now + 30 * 86400_000
  );
}

/** The pinned RSA Origin CA signs leaves directly. No system roots or bundle fallback. */
async function approvedRoot(env: NodeJS.ProcessEnv): Promise<X509Certificate> {
  const file = env["ORIGIN_CA_FILE"];
  const pin = env["ORIGIN_CA_SHA256"];
  if (!file || !isAbsolute(file) || !pin)
    throw new Error(
      "Expected absolute ORIGIN_CA_FILE and approved ORIGIN_CA_SHA256",
    );
  const root = new X509Certificate(await readFile(file));
  if (
    root.fingerprint256 !== pin ||
    !root.ca ||
    root.publicKey.asymmetricKeyType !== "rsa" ||
    !root.verify(root.publicKey) ||
    !validLifetime(root)
  ) {
    throw new Error("Unapproved or expiring Origin CA");
  }
  return root;
}

export async function issueDedicatedOrigin(options: {
  registry: PilotRegistry;
  handle: string;
  sharedZone: string;
  directory: string;
  env: NodeJS.ProcessEnv;
  fetchImpl: FetchLike;
  token: string;
}): Promise<IssuedOriginCertificate> {
  const { registry, handle, sharedZone, directory, env, fetchImpl, token } =
    options;
  const names = originNames(registry, handle, sharedZone);
  const [domain, ...aliases] = names;
  if (!domain || !aliases.length) throw new Error("Missing pilot origin names");
  const root = await approvedRoot(env);
  // A lost response need not mean a failed issuance. Reserve this user's
  // directory before the request and never replace an existing attempt.
  for (const path of [dirname(dirname(directory)), dirname(directory)]) {
    await mkdir(path, { recursive: true, mode: 0o700 });
    if (!(await lstat(path)).isDirectory())
      throw new Error("Expected a local certificate directory");
  }
  await mkdir(directory, { mode: 0o700 });
  try {
    const issued = await issueOriginCertificate(
      fetchImpl,
      token,
      domain,
      aliases,
    );
    const leaf = new X509Certificate(issued.certificatePem);
    const actual = leaf.subjectAltName?.split(", ").sort();
    const expected = names.map((name) => `DNS:${name}`).sort();
    if (
      leaf.ca ||
      !leaf.checkIssued(root) ||
      !leaf.verify(root.publicKey) ||
      !leaf.checkPrivateKey(createPrivateKey(issued.privateKeyPem)) ||
      !validLifetime(leaf) ||
      !permitsServerAuth(leaf.keyUsage) ||
      actual?.length !== expected.length ||
      expected.some((name, i) => name !== actual[i])
    ) {
      throw new Error("Unexpected origin certificate");
    }
    const expiresOn = new Date(leaf.validTo).toISOString();
    const receipt = {
      handle,
      names,
      serial: leaf.serialNumber,
      leafSha256: leaf.fingerprint256,
      caSha256: root.fingerprint256,
      expiresOn,
      caExpiresOn: new Date(root.validTo).toISOString(),
    };
    await writeFile(
      join(directory, "issuance.json"),
      JSON.stringify(receipt, null, 2) + "\n",
      { flag: "wx", mode: 0o600 },
    );
    return {
      certificatePem: leaf.toString(),
      privateKeyPem: issued.privateKeyPem,
      expiresOn,
    };
  } catch {
    // Do not echo untrusted provider errors, certificate material or the token.
    throw new Error(
      "Dedicated certificate issuance could not be verified. Inspect the provider and local attempt before retrying.",
    );
  }
}
