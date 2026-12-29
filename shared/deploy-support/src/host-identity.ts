import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import {
  hetznerRequest,
  type HetznerConnection,
} from "./deploy-scripts/hetzner-api";
import { hardenedSshOptions, sshConfigLines } from "./ssh-options";

/**
 * A server's pin, in `deploy/hosts/<instance>.json`. People take these steps,
 * each in a reviewed change to that file; provisioning a new server writes its
 * pin as active, having proved its key. A deploy accepts an active pin only,
 * and a revoked one permits retiring the server.
 */
export const hostPinMachine: StateMachine<
  "pending" | "active" | "revoked" | "retired",
  "prove" | "revoke" | "retire"
> = defineStateMachine({
  name: "server pin",
  initial: ["pending", "active"],
  states: ["pending", "active", "revoked", "retired"],
  steps: {
    prove: { from: ["pending"], to: "active" },
    /** The key or the server is no longer trusted; never undone. */
    revoke: { from: ["pending", "active"], to: "revoked" },
    /** The server is gone; the pin stays for audit. */
    retire: { from: ["revoked"], to: "retired" },
  },
});

// An OpenSSH Ed25519 wire key: length-prefixed type and 32-byte public key.
// Never interpolate comments, host patterns, or unvalidated lines into SSH config.
const publicKey = z
  .string()
  .regex(/^ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAI[A-Za-z0-9+/]{43}$/);
const instance = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$/);
const fields = z.strictObject({
  instance,
  project: z.string().trim().min(1),
  serverId: z.number().int().positive(),
  state: z.enum(hostPinMachine.states),
  approvedBy: z.string().trim().min(1),
  key: publicKey,
  previous: z
    .strictObject({ key: publicKey, expiresAt: z.iso.datetime() })
    .optional(),
});
// A policy decision about first use, never an operator's key approval or
// independent authentication. Keep the private creation evidence on revocation.
const provisioned = fields
  .extend({
    method: z.literal("provision-tofu"),
    approvedBy: z.literal("policy:allow-fresh-tofu-v1"),
    receipt: z.strictObject({
      runId: z.string().regex(/^[1-9]\d*$/),
      creationAction: z.number().int().positive(),
      firewallId: z.number().int().positive(),
      created: z.iso.datetime(),
      proved: z.iso.datetime(),
    }),
  })
  .refine(({ receipt }) => {
    const elapsed = Date.parse(receipt.proved) - Date.parse(receipt.created);
    return elapsed >= 0 && elapsed < 300_000;
  });
const binding = z.union([
  fields.extend({ method: z.enum(["verified", "operator-tofu"]) }),
  provisioned,
]);
const commitment = z.strictObject({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const envelope = z.strictObject({
  nonce: z.string().regex(/^[a-f0-9]{64}$/),
  binding,
});

// A public repository can commit to an exact private record. The random nonce
// prevents guessing a provider ID from an otherwise predictable binding.
function readBinding(
  raw: unknown,
  privateEnrollment: string | undefined,
): z.infer<typeof binding> | undefined {
  if (privateEnrollment === undefined) return binding.safeParse(raw).data;
  const expected = commitment.safeParse(raw).data;
  if (
    createHash("sha256").update(privateEnrollment).digest("hex") !==
    expected?.sha256
  )
    return undefined;
  // JSON syntax errors can contain pieces of the secret. Never surface them.
  let decoded: unknown;
  try {
    decoded = JSON.parse(privateEnrollment);
  } catch {
    throw new Error("Invalid private enrollment JSON");
  }
  return envelope.safeParse(decoded).data?.binding;
}

/** Only a full fleet binding can identify a retirement target. Never infer an
 * ID from a commitment, a provider label or an incomplete record. */
export function boundServerId(
  raw: unknown,
  instanceName: string,
  project: string,
  state: "active" | "revoked",
): number | undefined {
  const pin = readBinding(raw, undefined);
  return pin?.state === state &&
    pin.instance === instanceName &&
    pin.project === project
    ? pin.serverId
    : undefined;
}

const lookup = z.object({
  servers: z.tuple([
    z.object({
      id: z.number().int().positive(),
      labels: z.object({ brain: instance }),
      status: z.literal("running"),
      public_net: z.object({ ipv4: z.object({ ip: z.ipv4() }) }),
    }),
  ]),
});

export interface DeployHostOptions {
  rootDir: string;
  directory: string;
  identityFile: string;
  instanceName: string;
  project: string;
  token: string;
  privateEnrollment?: string;
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
}

export interface DeployHost {
  serverId: number;
  serverIp: string;
  configPath: string;
}

/** One active record per provider label. The checkout is a candidate, never
 * sufficient authorization: every new transport checks the current main blob. */
export async function prepareDeployHost(
  options: DeployHostOptions,
): Promise<DeployHost> {
  const { instanceName, project, token, directory, rootDir, identityFile } =
    options;
  if (!instance.safeParse(instanceName).success || !project || !token) {
    throw new Error(
      "Expected an instance, HCLOUD_PROJECT and project-scoped HCLOUD_TOKEN",
    );
  }
  const relative = `deploy/hosts/${instanceName}.json`;
  const source = await readFile(join(rootDir, relative), "utf8");
  const raw: unknown = JSON.parse(source);
  const pin = readBinding(raw, options.privateEnrollment);
  if (
    pin?.state !== "active" ||
    pin.instance !== instanceName ||
    pin.project !== project
  ) {
    throw new Error(
      `No matching active server identity in ${relative}. Review enrollment.`,
    );
  }
  // Some standalone deployments already have an independent fingerprint.
  // Enrollment must not silently weaken or replace that prior constraint.
  const fingerprintPath = join(rootDir, "deploy/ssh-host-key.sha256");
  if (existsSync(fingerprintPath)) {
    const expected = (await readFile(fingerprintPath, "utf8")).trim();
    const wireKey = Buffer.from(pin.key.slice("ssh-ed25519 ".length), "base64");
    const actual = createHash("sha256")
      .update(wireKey)
      .digest("base64")
      .replace(/=+$/, "");
    if (expected !== `SHA256:${actual}` || pin.previous) {
      throw new Error(
        "Enrollment conflicts with the existing host fingerprint",
      );
    }
  }
  const fetchImpl = options.fetchImpl;
  const hetzner: HetznerConnection = fetchImpl
    ? { token, fetch: (url, init) => fetchImpl(url, init ?? {}) }
    : { token };
  const result = lookup.safeParse(
    await hetznerRequest(
      hetzner,
      `servers?label_selector=${encodeURIComponent(`brain=${instanceName}`)}`,
      { failure: "Hetzner server lookup failed" },
    ),
  );
  if (!result.success)
    throw new Error(
      "Expected exactly one running server with a valid IPv4 address",
    );
  const [server] = result.data.servers;
  if (server.id !== pin.serverId || server.labels.brain !== instanceName) {
    throw new Error(
      "Hetzner server identity differs from enrollment. Refusing deployment.",
    );
  }
  const serverIp = server.public_net.ipv4.ip;
  const configPath = join(directory, "config");
  const hosts = join(directory, "known_hosts");
  const guard = join(directory, "connect");
  for (const path of [directory, identityFile, resolve(rootDir)]) {
    if (!/^\/[a-zA-Z0-9/_.-]+$/.test(path))
      throw new Error("Unsafe deployment path");
  }
  const deadline = pin.previous
    ? Math.floor(Date.parse(pin.previous.expiresAt) / 1000)
    : 0;
  const overlapping = pin.previous && deadline > Math.floor(Date.now() / 1000);
  const keys = [pin.key];
  if (pin.previous && overlapping) keys.push(pin.previous.key);
  const exclusive = { mode: 0o600, flag: "wx" };
  await writeFile(
    hosts,
    keys.map((key) => `${serverIp} ${key}\n`).join(""),
    exclusive,
  );
  // Use checkout's authenticated origin. Never accept a cached ref when a
  // fetch fails. A rotation deadline during a job requires a fresh job.
  const digest = createHash("sha256").update(source).digest("hex");
  await writeFile(
    guard,
    `#!/bin/bash
set -euo pipefail
cd ${resolve(rootDir)}
GIT_TERMINAL_PROMPT=0 timeout 20s git fetch --quiet --no-tags --no-write-fetch-head origin +refs/heads/main:refs/remotes/origin/main </dev/null >&2
actual=$(git show refs/remotes/origin/main:${relative} | sha256sum | cut -d' ' -f1)
[[ "$actual" == ${digest} ]] || { echo 'Server binding changed; start a fresh job.' >&2; exit 1; }
${overlapping ? `(( $(date +%s) < ${deadline} )) || exit 1` : ""}
exec nc ${serverIp} 22
`,
    exclusive,
  );
  await writeFile(
    configPath,
    `Host *
${sshConfigLines([
  ["IdentityFile", identityFile],
  ...hardenedSshOptions(hosts),
  ["ConnectTimeout", "30"],
  ["ControlPath", "none"],
  ["ProxyCommand", `bash ${guard}`],
])}`,
    exclusive,
  );
  return { serverId: server.id, serverIp, configPath };
}
