import { existsSync } from "node:fs";
import { requireEnv, writeGitHubOutput } from "./helpers";
import { hetznerRequest, waitForHetzner } from "./hetzner-api";
import { ensureOriginFirewall } from "./origin-firewall";

const token = requireEnv("HCLOUD_TOKEN");
const instanceName = requireEnv("INSTANCE_NAME");
const sshKeyName = requireEnv("HCLOUD_SSH_KEY_NAME");
const serverType = requireEnv("HCLOUD_SERVER_TYPE");
const location = requireEnv("HCLOUD_LOCATION");

const labelSelector = `brain=${instanceName}`;
const READY_WITHIN_MS = 300_000;
const POLL_INTERVAL_MS = 10_000;

interface HetznerServer {
  id: number;
  status: string;
  public_net?: { ipv4?: { ip?: string } };
}

/**
 * These scripts are copied verbatim into generated projects, so they stay
 * dependency-free: the API payloads are checked by hand rather than with a
 * schema library. hetznerRequest returns unknown; asserting the Hetzner
 * response shape onto it meant a changed or error payload surfaced as an
 * undefined field later instead of a failed lookup here.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isHetznerServer(value: unknown): value is HetznerServer {
  if (!isRecord(value)) return false;
  if (
    typeof value["id"] !== "number" ||
    !Number.isSafeInteger(value["id"]) ||
    value["id"] <= 0
  )
    return false;
  if (typeof value["status"] !== "string") return false;
  const publicNet = value["public_net"];
  if (publicNet === undefined) return true;
  if (!isRecord(publicNet)) return false;
  const ipv4 = publicNet["ipv4"];
  if (ipv4 === undefined) return true;
  if (!isRecord(ipv4)) return false;
  const ip = ipv4["ip"];
  return ip === undefined || typeof ip === "string";
}

function readServer(payload: unknown): HetznerServer | undefined {
  if (!isRecord(payload)) return undefined;
  const server = payload["server"];
  return isHetznerServer(server) ? server : undefined;
}

function readServers(payload: unknown): HetznerServer[] | undefined {
  if (!isRecord(payload)) return undefined;
  const servers = payload["servers"];
  return Array.isArray(servers) && servers.every(isHetznerServer)
    ? servers
    : undefined;
}

async function listServers(): Promise<HetznerServer[]> {
  const servers = readServers(
    await hetznerRequest(
      { token },
      `servers?label_selector=${encodeURIComponent(labelSelector)}`,
      { failure: "Hetzner server lookup failed" },
    ),
  );
  if (!servers) throw new Error("Hetzner server lookup returned no servers");
  return servers;
}

async function createServer(): Promise<HetznerServer> {
  const failure = "Hetzner server create failed";
  const hint = "Check inventory before retrying.";
  const server = readServer(
    await hetznerRequest({ token }, "servers", {
      method: "POST",
      body: {
        name: instanceName,
        server_type: serverType,
        image: "ubuntu-22.04",
        location,
        ssh_keys: [sshKeyName],
        labels: { brain: instanceName },
      },
      failure,
      hint,
    }),
  );
  if (!server) throw new Error(`${failure}: unexpected response. ${hint}`);
  return server;
}

async function getServer(id: number): Promise<HetznerServer> {
  const server = readServer(
    await hetznerRequest({ token }, `servers/${id}`, {
      failure: "Hetzner server poll failed",
    }),
  );
  if (!server) throw new Error("Hetzner server poll returned no server");
  return server;
}

if (
  requireEnv("CONFIRM_PROVISION") !== `create:${instanceName}` ||
  !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(instanceName)
) {
  throw new Error("Confirm the exact new instance name before provisioning");
}
if (existsSync(`deploy/hosts/${instanceName}.json`))
  throw new Error(
    "Instance has an enrollment record. Review its lifecycle instead.",
  );
if ((await listServers()).length !== 0) {
  throw new Error(
    "Instance already exists. Enroll the existing server instead.",
  );
}
const created = await createServer();
const createdId = created.id;
console.log(
  `Created server ${createdId}; deployment blocked pending enrollment.`,
);

const server = await waitForHetzner(created, {
  next: async () => {
    const current = await getServer(createdId);
    if (current.id !== createdId)
      throw new Error("Unexpected server ID during provisioning");
    return current;
  },
  ready: (current) => {
    if (current.status === "error")
      throw new Error(`Server ${current.id} entered error state`);
    return current.status === "running" && !!current.public_net?.ipv4?.ip;
  },
  until: Date.now() + READY_WITHIN_MS,
  expired: (current) =>
    `Server ${current.id} did not become ready after ${READY_WITHIN_MS / 1000}s (status: ${current.status})`,
  intervalMs: POLL_INTERVAL_MS,
  onWait: (current) =>
    console.log(
      `Waiting for server ${current.id} (status: ${current.status})...`,
    ),
});

const serverIp = server.public_net?.ipv4?.ip;
if (!serverIp) {
  throw new Error(`Server ${server.id} running but has no IPv4 address`);
}
// Web ports answer Cloudflare only; DNS for every brain is proxied.
await ensureOriginFirewall({ token, instanceName, serverId: server.id });
writeGitHubOutput("server_id", String(server.id));
console.log(
  `Created server ${server.id}. Enroll its public host key separately before deployment.`,
);
