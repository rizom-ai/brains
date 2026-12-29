import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";

import { cloudflareRequest, hetznerRequest } from "@brains/deploy-support";
import type { FetchLike } from "@brains/utils/fetch-like";
import { isRecord } from "@brains/utils/is-record";
import { isScalar, isSeq, parseDocument } from "yaml";

import { renderContentRepoRef } from "./content-repo-ref";
import { loadPilotRegistry, type PilotRegistry } from "./load-registry";
import {
  createHetznerImageBackups,
  deletionDate,
  OFFBOARD_RESTORE_RULE,
  utcDay,
  type OffboardBackup,
  type OffboardBackupStore,
} from "./offboard-backup";
import {
  assertCurrentRetirement,
  assertWorkflowsDrained,
  retirementId,
  retirementRevision,
} from "./offboard-authorization";
import {
  finalBackupMachine,
  offboardMachine,
  offboardState,
  type FinalBackup,
} from "./offboard-machine";
import { derivePreviewDomain } from "./preview-domain";
import { writeUsersTable } from "./render-users-table";
import { cohortSchema, handleSchema } from "./schema";
import { fileExists } from "./fs-paths";

export interface OffboardPilotUsersOptions {
  handles: string[];
  confirmation?: string | undefined;
  dryRun?: boolean | undefined;
  env?: NodeJS.ProcessEnv | undefined;
  fetchImpl?: FetchLike | undefined;
  logger?: ((message: string) => void) | undefined;
  sleep?: ((delayMs: number) => Promise<void>) | undefined;
  driver?: PilotOffboardDriver | undefined;
  /** Where each server's final backup is kept until it expires. */
  backups?: OffboardBackupStore | undefined;
  now?: (() => Date) | undefined;
}

export interface PilotOffboardTarget {
  handle: string;
  instanceName: string;
  serverId: number;
  project: string;
  domain: string;
  previewDomain: string;
  wwwDomain?: string | undefined;
  /** Absent when the user has no content repository to archive. */
  contentRepo?: string | undefined;
  cloudflareZoneId: string;
}

export interface PilotOffboardServer {
  id: number;
  name: string;
  ip?: string | undefined;
}

export interface PilotOffboardDnsRecord {
  id: string;
  name: string;
  type: "A" | "CNAME";
  content: string;
}

export interface PilotOffboardInspection {
  server?: PilotOffboardServer | undefined;
  dnsRecords: PilotOffboardDnsRecord[];
  /** True too when there is no repository to archive. */
  contentRepoArchived: boolean;
}

export interface PilotOffboardDriver {
  inspect(target: PilotOffboardTarget): Promise<PilotOffboardInspection>;
  archiveContentRepo(target: PilotOffboardTarget): Promise<void>;
  deleteDnsRecord(
    target: PilotOffboardTarget,
    record: PilotOffboardDnsRecord,
  ): Promise<void>;
  deleteServer(
    target: PilotOffboardTarget,
    server: PilotOffboardServer,
  ): Promise<void>;
}

export interface OffboardPilotUserPlan {
  target: PilotOffboardTarget;
  inspection: PilotOffboardInspection;
  /** What an earlier run already backed up of this server. */
  backup: FinalBackup;
}

export interface OffboardPilotUsersResult {
  dryRun: boolean;
  handles: string[];
  confirmation: string;
  plans: OffboardPilotUserPlan[];
}

/**
 * The exact text an apply run must be confirmed with: the Hetzner project and
 * each handle's server ID, in handle order. Naming the IDs ties the approval
 * to the servers the preview showed, not only to the handles.
 */
export function offboardConfirmation(
  project: string,
  targets: ReadonlyArray<Pick<PilotOffboardTarget, "handle" | "serverId">>,
): string {
  return `sunset:${project}:${targets.map((t) => `${t.handle}=${t.serverId}`).join(",")}`;
}

export async function offboardPilotUsers(
  rootDir: string,
  options: OffboardPilotUsersOptions,
): Promise<OffboardPilotUsersResult> {
  const handles = [
    ...new Set(options.handles.map((handle) => handleSchema.parse(handle))),
  ].sort((left, right) => left.localeCompare(right));
  if (handles.length === 0) {
    throw new Error("At least one pilot handle is required");
  }

  const dryRun = options.dryRun ?? true;
  const env = options.env ?? process.env;
  const logger = options.logger ?? console.info;
  const project = requireEnv(env, "HCLOUD_PROJECT");
  const revision = dryRun ? undefined : await retirementRevision(rootDir);
  const registry = await loadPilotRegistry(rootDir);
  const targets = await Promise.all(
    handles.map(async (handle) => {
      const id = await retirementId(
        rootDir,
        `rover-${handle}`,
        project,
        revision,
      );
      return resolveTarget(registry, handle, env, project, id);
    }),
  );
  const confirmation = offboardConfirmation(project, targets);
  if (!dryRun && options.confirmation !== confirmation) {
    throw new Error(`Exact confirmation required: ${confirmation}`);
  }
  if (new Set(targets.map((t) => t.serverId)).size !== targets.length) {
    throw new Error("Retirement targets must have distinct server IDs");
  }
  const driver =
    options.driver ??
    createPilotOffboardDriver({
      env,
      fetchImpl: options.fetchImpl,
      contentRepoTokenName: registry.pilot.contentRepoAdminToken,
    });

  const backups =
    options.backups ??
    createHetznerImageBackups({
      token: requireEnv(env, "HCLOUD_TOKEN"),
      fetchImpl: options.fetchImpl,
    });
  const now = options.now ?? ((): Date => new Date());
  const deleteAfter = deletionDate(now());

  // Read from the provider each time, never from the plan: a backup expires,
  // and a server that is started again writes what no backup holds.
  const finalBackup = async (
    target: PilotOffboardTarget,
  ): Promise<FinalBackup> => {
    const backup = await backups.find(target);
    if (!backup || !isBackupOf(backup, target)) return { state: "none" };
    if (isDue(backup, utcDay(now()))) return { state: "due", backup };
    return {
      state: (await backups.ranSince(target, backup)) ? "outdated" : "current",
      backup,
    };
  };

  const plans = await Promise.all(
    targets.map(async (target): Promise<OffboardPilotUserPlan> => {
      const inspection = await driver.inspect(target);
      return {
        target,
        inspection,
        backup: inspection.server
          ? await finalBackup(target)
          : { state: "none" },
      };
    }),
  );
  validatePlans(plans);
  logPlans(plans, dryRun, logger, backups.kind, deleteAfter);

  if (revision !== undefined) {
    const check = (): Promise<string> =>
      assertCurrentRetirement(rootDir, revision);
    // A backup that is replaced is pruned by the scheduled workflow once its
    // day has come, not by offboarding.
    const ensureBackup = async (
      target: PilotOffboardTarget,
    ): Promise<OffboardBackup> => {
      const found = await finalBackup(target);
      if (found.state === "current") return found.backup;
      finalBackupMachine.take(found.state, "capture");
      if (found.state !== "none")
        logger(
          `[${target.handle}] ${found.backup.location} ${
            found.state === "due"
              ? `is due for deletion on ${found.backup.deleteAfter}`
              : "was taken before the server was last used"
          }; taking a fresh backup`,
        );
      await check();
      const backup = await backups.capture(target, deletionDate(now()));
      if (!isBackupOf(backup, target) || isDue(backup, utcDay(now())))
        throw new Error(
          `[${target.handle}] ${backup.location} is not a current backup of ${target.instanceName}; the server was not deleted`,
        );
      logger(
        `[${target.handle}] backed up to ${backup.location}; it will be deleted after ${backup.deleteAfter}. ${OFFBOARD_RESTORE_RULE}`,
      );
      return backup;
    };
    const repo = await check();
    await assertWorkflowsDrained(repo, env, options.fetchImpl ?? fetch);
    await check();
    // Every server is backed up before anything of any user is changed.
    for (const plan of plans) {
      if (!plan.inspection.server) continue;
      const backup = await ensureBackup(plan.target);
      if (plan.backup.state !== "none" && backup.id === plan.backup.backup.id)
        logger(
          `[${plan.target.handle}] keeping ${backup.location} from an earlier run; it will be deleted after ${backup.deleteAfter}. ${OFFBOARD_RESTORE_RULE}`,
        );
    }
    // Archiving is reversible, so do it before destructive provider changes.
    for (const plan of plans) {
      if (offboardMachine.can(offboardState(plan.inspection), "archive")) {
        await check();
        await driver.archiveContentRepo(plan.target);
        logger(`[${plan.target.handle}] archived ${plan.target.contentRepo}`);
      }
    }
    for (const plan of plans) {
      const inspection = await driver.inspect(plan.target);
      validatePlans([{ target: plan.target, inspection }]);
      if (offboardState(inspection) === "in-service")
        throw new Error("Content repository archive not confirmed");
      for (const record of inspection.dnsRecords) {
        await check();
        await driver.deleteDnsRecord(plan.target, record);
        logger(`[${plan.target.handle}] deleted DNS ${record.name}`);
      }
    }
    for (const plan of plans) {
      const inspection = await driver.inspect(plan.target);
      validatePlans([{ target: plan.target, inspection }]);
      const state = offboardState(inspection);
      if (state === "deleted") continue;
      if (!offboardMachine.can(state, "deleteServer") || !inspection.server)
        throw new Error("Provider cleanup is not ready for server deletion");
      const backup = await ensureBackup(plan.target);
      logger(
        `[${plan.target.handle}] confirmed ${backup.location} before deleting ${plan.target.instanceName}; it will be deleted after ${backup.deleteAfter}`,
      );
      await check();
      await driver.deleteServer(plan.target, inspection.server);
      logger(`[${plan.target.handle}] deleted ${plan.target.instanceName}`);
    }

    await verifyProviderCleanup(
      targets,
      driver,
      options.sleep ??
        ((delayMs): Promise<void> =>
          new Promise((resolve) => setTimeout(resolve, delayMs))),
    );
    await check();
    await removeDesiredState(rootDir, handles);
    await writeUsersTable(rootDir);
    await assertPilotUsersRemoved(rootDir, handles);
    logger(`Removed desired state for ${handles.length} pilot user(s)`);
  }

  return { dryRun, handles, confirmation, plans };
}

function resolveTarget(
  registry: PilotRegistry,
  handle: string,
  env: NodeJS.ProcessEnv,
  project: string,
  serverId: number,
): PilotOffboardTarget {
  const user = registry.users.find((candidate) => candidate.handle === handle);
  if (!user)
    throw new Error(
      `Missing desired state for ${handle}; never infer retirement targets`,
    );
  const fleetDomain = `${handle}${registry.pilot.domainSuffix}`;
  const domain = user.domain;
  const previewDomain = derivePreviewDomain(domain, {
    sharedDomain: registry.pilot.domainSuffix,
  });
  const zoneId = user.cloudflareZoneId ?? requireEnv(env, "CF_ZONE_ID");

  return {
    handle,
    instanceName: `rover-${handle}`,
    project,
    serverId,
    domain,
    previewDomain,
    ...(domain === fleetDomain ? {} : { wwwDomain: `www.${domain}` }),
    ...(user.contentRepo === undefined
      ? {}
      : {
          contentRepo: renderContentRepoRef(
            user.contentRepo,
            registry.pilot.githubOrg,
          ),
        }),
    cloudflareZoneId: zoneId,
  };
}

async function verifyProviderCleanup(
  targets: PilotOffboardTarget[],
  driver: PilotOffboardDriver,
  sleep: (delayMs: number) => Promise<void>,
): Promise<void> {
  const converge = async (
    target: PilotOffboardTarget,
    attemptsLeft: number,
  ): Promise<void> => {
    const inspection = await driver.inspect(target);
    if (offboardState(inspection) === "deleted") return;
    if (attemptsLeft <= 1)
      throw new Error(`[${target.handle}] provider cleanup did not converge`);
    await sleep(1_500);
    return converge(target, attemptsLeft - 1);
  };
  for (const target of targets) await converge(target, 20);
}

function validatePlans(
  plans: Pick<OffboardPilotUserPlan, "target" | "inspection">[],
): void {
  for (const { target, inspection } of plans) {
    if (
      inspection.server &&
      (inspection.server.name !== target.instanceName ||
        inspection.server.id !== target.serverId)
    ) {
      throw new Error(
        `[${target.handle}] server differs from retirement binding`,
      );
    }
    if (
      !inspection.server &&
      (inspection.dnsRecords.length || !inspection.contentRepoArchived)
    ) {
      throw new Error(
        `[${target.handle}] missing server with outstanding provider resources`,
      );
    }
    const expectedNames = new Set([
      target.domain,
      target.previewDomain,
      ...(target.wwwDomain ? [target.wwwDomain] : []),
    ]);
    for (const record of inspection.dnsRecords) {
      if (!expectedNames.has(record.name)) {
        throw new Error(
          `[${target.handle}] refusing unexpected DNS record ${record.name}`,
        );
      }
      if (
        record.type === "A"
          ? record.content !== inspection.server?.ip
          : record.content !== target.domain || record.name === target.domain
      ) {
        throw new Error(
          `[${target.handle}] ${record.name} does not point to the retiring server`,
        );
      }
    }
  }
}

/** Whether a backup is of exactly this server. */
function isBackupOf(
  backup: OffboardBackup,
  target: PilotOffboardTarget,
): boolean {
  return backup.serverId === target.serverId && backup.handle === target.handle;
}

/** Whether a backup may be pruned already. */
function isDue(backup: OffboardBackup, today: string): boolean {
  return backup.deleteAfter <= today;
}

/** What offboarding will do about a server's final backup. */
function backupPlan(held: FinalBackup, fresh: string): string {
  switch (held.state) {
    case "none":
      return fresh;
    case "current":
      return `keep ${held.backup.location}, deleted after ${held.backup.deleteAfter}`;
    case "due":
      return `${fresh}, replacing ${held.backup.location} due ${held.backup.deleteAfter}`;
    case "outdated":
      return `${fresh}, replacing ${held.backup.location}, taken before the server was last used`;
  }
}

function logPlans(
  plans: OffboardPilotUserPlan[],
  dryRun: boolean,
  logger: (message: string) => void,
  backupKind: string,
  deleteAfter: string,
): void {
  logger(
    `${dryRun ? "Dry run" : "Apply"}: ${plans.map(({ target }) => target.handle).join(", ")}`,
  );
  for (const plan of plans) {
    const { target, inspection } = plan;
    const server = inspection.server
      ? `delete ${target.instanceName}`
      : "already absent";
    const dns =
      inspection.dnsRecords.length > 0
        ? inspection.dnsRecords
            .map((record) => `${record.type} ${record.name}`)
            .join(", ")
        : "already absent";
    const repo =
      target.contentRepo === undefined
        ? "none"
        : inspection.contentRepoArchived
          ? "already archived"
          : `archive ${target.contentRepo}`;
    const fresh = `${backupKind} of ${target.instanceName} before deletion, deleted after ${deleteAfter}`;
    const backup = inspection.server
      ? backupPlan(plan.backup, fresh)
      : "none (server already absent)";
    logger(
      `[${target.handle}] server: ${server}; DNS: ${dns}; repo: ${repo}; backup: ${backup}`,
    );
  }
}

async function removeDesiredState(
  rootDir: string,
  handles: string[],
): Promise<void> {
  const handleSet = new Set(handles);
  const cohortsDir = join(rootDir, "cohorts");
  for (const fileName of (await readdir(cohortsDir)).filter((name) =>
    name.endsWith(".yaml"),
  )) {
    const path = join(cohortsDir, fileName);
    const source = await readFile(path, "utf8");
    const document = parseDocument(source);
    if (document.errors.length > 0) {
      throw new Error(
        `${fileName}: ${document.errors[0]?.message ?? "invalid YAML"}`,
      );
    }
    const members = document.get("members", true);
    if (!isSeq(members)) {
      throw new Error(`${fileName}: members must be a sequence`);
    }
    const retained = members.items.filter(
      (item) =>
        !isScalar(item) ||
        typeof item.value !== "string" ||
        !handleSet.has(item.value),
    );
    if (retained.length === members.items.length) continue;
    if (retained.length === 0) {
      await rm(path);
      continue;
    }
    members.items = retained;
    cohortSchema.parse(document.toJS());
    await writeFile(path, document.toString());
  }

  for (const handle of handles) {
    await Promise.all([
      rm(join(rootDir, "users", `${handle}.yaml`), { force: true }),
      rm(join(rootDir, "users", `${handle}.secrets.yaml`), { force: true }),
      rm(join(rootDir, "users", `${handle}.secrets.yaml.age`), { force: true }),
      rm(join(rootDir, "users", handle), { recursive: true, force: true }),
    ]);
  }
}

interface DefaultDriverOptions {
  env: NodeJS.ProcessEnv;
  fetchImpl?: FetchLike | undefined;
  contentRepoTokenName: string;
}

export function createPilotOffboardDriver(
  options: DefaultDriverOptions,
): PilotOffboardDriver {
  const fetchImpl = options.fetchImpl ?? fetch;
  const hcloudToken = requireEnv(options.env, "HCLOUD_TOKEN");
  const cloudflareToken = requireEnv(options.env, "CF_API_TOKEN");
  const githubToken = requireEnv(options.env, options.contentRepoTokenName);

  return {
    async inspect(target): Promise<PilotOffboardInspection> {
      if (target.project !== requireEnv(options.env, "HCLOUD_PROJECT"))
        throw new Error("Unexpected retirement project");
      const [server, dnsRecords, repository] = await Promise.all([
        inspectServer(fetchImpl, hcloudToken, target),
        Promise.all(
          [
            target.domain,
            target.previewDomain,
            ...(target.wwwDomain ? [target.wwwDomain] : []),
          ].map((name) =>
            listDnsRecords(
              fetchImpl,
              cloudflareToken,
              target.cloudflareZoneId,
              name,
            ),
          ),
        ).then((records) => records.flat()),
        target.contentRepo === undefined
          ? { archived: true }
          : getRepository(fetchImpl, githubToken, target.contentRepo),
      ]);
      return {
        ...(server ? { server } : {}),
        dnsRecords,
        contentRepoArchived: repository.archived,
      };
    },
    async archiveContentRepo(target): Promise<void> {
      if (target.contentRepo === undefined) return;
      await requestJson(
        fetchImpl,
        `https://api.github.com/repos/${target.contentRepo}`,
        {
          method: "PATCH",
          headers: githubHeaders(githubToken),
          body: JSON.stringify({ archived: true }),
        },
        "GitHub repository archive",
      );
    },
    async deleteDnsRecord(target, record): Promise<void> {
      await cloudflareRequest(
        { token: cloudflareToken, fetch: fetchImpl },
        `zones/${target.cloudflareZoneId}/dns_records/${record.id}`,
        {
          method: "DELETE",
          failure: `Cloudflare DNS delete failed for ${record.name}`,
          timeoutMs: 15_000,
        },
      );
    },
    async deleteServer(target, server): Promise<void> {
      if (
        server.id !== target.serverId ||
        server.name !== target.instanceName ||
        target.project !== requireEnv(options.env, "HCLOUD_PROJECT")
      )
        throw new Error("Unbound server deletion");
      await hetznerRequest(
        { token: hcloudToken, fetch: fetchImpl },
        `servers/${server.id}`,
        {
          method: "DELETE",
          failure: "Hetzner server delete failed",
          allowEmpty: true,
          timeoutMs: 15_000,
        },
      );
    },
  };
}

async function inspectServer(
  fetchImpl: FetchLike,
  token: string,
  { instanceName, serverId }: PilotOffboardTarget,
): Promise<PilotOffboardServer | undefined> {
  const hetzner = { token, fetch: fetchImpl };
  const payload = asRecord(
    await hetznerRequest(
      hetzner,
      `servers?label_selector=${encodeURIComponent(`brain=${instanceName}`)}`,
      { failure: "Hetzner server lookup failed", timeoutMs: 15_000 },
    ),
  );
  const servers = payload["servers"];
  if (!Array.isArray(servers)) {
    throw new Error("Hetzner server lookup returned an invalid payload");
  }
  // A relabelled machine disappears from the selector without being deleted.
  if (servers.length === 0) {
    const failure = "Could not confirm deletion of the bound server ID";
    const found = await hetznerRequest(hetzner, `servers/${serverId}`, {
      failure,
      allowNotFound: true,
    });
    if (found === undefined) return undefined;
    throw new Error(failure);
  }
  const server = asRecord(servers[0]);
  if (
    servers.length !== 1 ||
    server["id"] !== serverId ||
    server["name"] !== instanceName ||
    asRecord(server["labels"])["brain"] !== instanceName
  ) {
    throw new Error("Expected exactly the bound server ID, name and label");
  }
  const ipv4 = asOptionalRecord(
    asOptionalRecord(server["public_net"])?.["ipv4"],
  );
  return {
    id: serverId,
    name: instanceName,
    ...(typeof ipv4?.["ip"] === "string" ? { ip: ipv4["ip"] } : {}),
  };
}

async function listDnsRecords(
  fetchImpl: FetchLike,
  token: string,
  zoneId: string,
  name: string,
): Promise<PilotOffboardDnsRecord[]> {
  const failure = `Cloudflare DNS lookup failed for ${name}`;
  const records = await cloudflareRequest(
    { token, fetch: fetchImpl },
    `zones/${zoneId}/dns_records?${new URLSearchParams({ name })}`,
    { failure, timeoutMs: 15_000 },
  );
  if (!Array.isArray(records)) throw new Error(failure);
  return records.map((value) => {
    const record = asRecord(value);
    const type = requireString(record["type"], "Cloudflare record type");
    if (type !== "A" && type !== "CNAME") {
      throw new Error(`Unsupported Cloudflare record type ${type} for ${name}`);
    }
    return {
      id: requireString(record["id"], "Cloudflare record id"),
      name: requireString(record["name"], "Cloudflare record name"),
      type,
      content: requireString(record["content"], "Cloudflare record content"),
    };
  });
}

async function getRepository(
  fetchImpl: FetchLike,
  token: string,
  fullName: string,
): Promise<{ archived: boolean }> {
  const payload = asRecord(
    await requestJson(
      fetchImpl,
      `https://api.github.com/repos/${fullName}`,
      { headers: githubHeaders(token) },
      "GitHub repository lookup",
    ),
  );
  if (typeof payload["archived"] !== "boolean") {
    throw new Error(`Invalid repository archive state for ${fullName}`);
  }
  return { archived: payload["archived"] };
}

async function requestJson(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  label: string,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${label} failed (${response.status})`);
  const text = await response.text();
  try {
    const payload: unknown = JSON.parse(text);
    return payload;
  } catch {
    throw new Error(`${label} returned an invalid JSON response`);
  }
}

function githubHeaders(token: string): Record<string, string> {
  return {
    Accept: "application/vnd.github+json",
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

function requireEnv(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error("Provider returned an unexpected payload");
  }
  return value;
}

function asOptionalRecord(value: unknown): Record<string, unknown> | undefined {
  return isRecord(value) ? value : undefined;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Missing ${label}`);
  }
  return value;
}

export async function assertPilotUsersRemoved(
  rootDir: string,
  handles: string[],
): Promise<void> {
  for (const handle of handles) {
    for (const path of [
      join(rootDir, "users", `${handle}.yaml`),
      join(rootDir, "users", `${handle}.secrets.yaml.age`),
      join(rootDir, "users", handle),
    ]) {
      if (await fileExists(path)) {
        throw new Error(`Offboarded user state remains: ${basename(path)}`);
      }
    }
  }
}
