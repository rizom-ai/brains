import type { FetchLike } from "@brains/utils/fetch-like";
import { z } from "@brains/utils/zod";

import { loadPilotRegistry, type ResolvedUser } from "./load-registry";
import { getErrorMessage } from "@brains/utils/error";
import { fetchWithTimeout } from "./fetch-with-timeout";

export interface VerifyPilotUserOptions {
  fetchImpl?: FetchLike;
  logger?: (message: string) => void;
  operationalRetryAttempts?: number;
  operationalRetryDelayMs?: number;
  sleep?: (delayMs: number) => Promise<void>;
}

export interface FailedCheck {
  name: string;
  message: string;
}

export interface VerifyPilotUserResult {
  handle: string;
  bundles: ResolvedUser["bundles"];
  domain: string;
  contentRepo?: string | undefined;
  checks: string[];
  failedChecks: FailedCheck[];
}

const operationalHealthResponseSchema = z.looseObject({
  status: z.string(),
  operationalStatus: z.string(),
  checks: z
    .array(
      z.looseObject({
        name: z.string(),
        status: z.string(),
        message: z.string().optional(),
      }),
    )
    .default([]),
  app: z
    .looseObject({
      daemons: z
        .array(
          z.looseObject({
            name: z.string().optional(),
            status: z.string().optional(),
            health: z
              .looseObject({
                status: z.string().optional(),
                message: z.string().optional(),
              })
              .optional(),
          }),
        )
        .default([]),
    })
    .default({ daemons: [] }),
});

export async function verifyPilotUser(
  rootDir: string,
  handle: string,
  options: VerifyPilotUserOptions = {},
): Promise<VerifyPilotUserResult> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const registry = await loadPilotRegistry(rootDir);
  const user = registry.users.find((candidate) => candidate.handle === handle);
  if (!user) {
    throw new Error(`Unknown pilot user: ${handle}`);
  }

  const baseUrl = `https://${user.domain}`;
  const checks: string[] = [];
  const failedChecks: FailedCheck[] = [];
  const operationalRetryAttempts = z
    .number()
    .int()
    .positive()
    .max(30)
    .parse(options.operationalRetryAttempts ?? 6);
  const operationalRetryDelayMs = z
    .number()
    .int()
    .nonnegative()
    .max(60_000)
    .parse(options.operationalRetryDelayMs ?? 10_000);
  const sleep =
    options.sleep ??
    ((delayMs: number): Promise<void> =>
      new Promise((resolve) => setTimeout(resolve, delayMs)));

  await runCheck(
    "health",
    () =>
      verifyHealthWithRetry(
        fetchImpl,
        baseUrl,
        operationalRetryAttempts,
        operationalRetryDelayMs,
        sleep,
        options.logger,
      ),
    checks,
    failedChecks,
  );
  await runCheck(
    "mcp-auth-gate",
    () => verifyMcpAuthGate(fetchImpl, baseUrl),
    checks,
    failedChecks,
  );

  if (user.bundles.includes("site")) {
    await runCheck(
      "site",
      () => verifyLoads(fetchImpl, `${baseUrl}/`, "site"),
      checks,
      failedChecks,
    );
    await runCheck(
      "studio",
      () => verifyLoads(fetchImpl, `${baseUrl}/studio`, "studio"),
      checks,
      failedChecks,
    );
    options.logger?.(
      "WARN Manual check still required: passkey setup/handoff completed from the setup email.",
    );
  }

  return {
    handle: user.handle,
    bundles: user.bundles,
    domain: user.domain,
    contentRepo: user.contentRepo,
    checks,
    failedChecks,
  };
}

async function runCheck(
  name: string,
  fn: () => Promise<void>,
  passed: string[],
  failed: FailedCheck[],
): Promise<void> {
  try {
    await fn();
    passed.push(name);
  } catch (err) {
    failed.push({
      name,
      message: getErrorMessage(err),
    });
  }
}

async function verifyHealthWithRetry(
  fetchImpl: FetchLike,
  baseUrl: string,
  attempts: number,
  delayMs: number,
  sleep: (delayMs: number) => Promise<void>,
  logger: VerifyPilotUserOptions["logger"],
): Promise<void> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const warnings = await verifyHealth(fetchImpl, baseUrl);
      warnings.forEach((name) =>
        logger?.(`WARN ${name} needs attention: see the brain's log.`),
      );
      return;
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(delayMs);
    }
  }
  throw lastError;
}

/** The checks that warn: they need the operator, not another deploy. */
async function verifyHealth(
  fetchImpl: FetchLike,
  baseUrl: string,
): Promise<string[]> {
  const endpoint = "/health/operate";
  const response = await fetchVerifying(fetchImpl, `${baseUrl}${endpoint}`, {
    method: "GET",
  });
  const payload: unknown = await response.json().catch(() => null);
  const parsed = operationalHealthResponseSchema.safeParse(payload);
  if (!response.ok) {
    const degraded = parsed.success
      ? parsed.data.checks
          .filter((check) => check.status !== "healthy")
          .slice(0, 10)
          .map(
            (check) =>
              `${check.name}: ${boundedStatusMessage(check.message ?? check.status)}`,
          )
      : [];
    throw new Error(
      `${endpoint} returned ${response.status}, expected 200${degraded.length > 0 ? ` (${degraded.join("; ")})` : ""}`,
    );
  }

  if (!parsed.success) {
    throw new Error(
      `${endpoint} response did not match expected shape: ${parsed.error.message}`,
    );
  }
  const health = parsed.data;

  if (health.status !== "ready") {
    throw new Error(`${endpoint} status is ${health.status}, expected ready`);
  }
  if (health.operationalStatus !== "operational") {
    throw new Error(
      `${endpoint} operationalStatus is ${health.operationalStatus}, expected operational`,
    );
  }

  for (const daemon of health.app.daemons) {
    const daemonStatus = daemon.status ?? "unknown";
    const healthStatus = daemon.health?.status;
    if (daemonStatus === "error" || healthStatus === "unhealthy") {
      throw new Error(
        `daemon ${daemon.name ?? "unknown"} is unhealthy (${daemonStatus}/${healthStatus ?? "unknown"})`,
      );
    }
  }
  return health.checks
    .filter(({ status }) => status === "warning")
    .map(({ name }) => name);
}

function boundedStatusMessage(message: string): string {
  const normalized = message.replaceAll(/\s+/g, " ").trim();
  return normalized.length <= 300
    ? normalized
    : `${normalized.slice(0, 297)}...`;
}

async function verifyMcpAuthGate(
  fetchImpl: FetchLike,
  baseUrl: string,
): Promise<void> {
  const response = await fetchVerifying(fetchImpl, `${baseUrl}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize" }),
  });

  if (response.status < 400 || response.status >= 500) {
    throw new Error(
      `unauthenticated POST /mcp returned ${response.status}, expected a 4xx auth failure`,
    );
  }
}

async function verifyLoads(
  fetchImpl: FetchLike,
  url: string,
  label: string,
): Promise<void> {
  const response = await fetchVerifying(fetchImpl, url, { method: "GET" });
  if (response.status >= 400) {
    throw new Error(
      `${label} ${url} returned ${response.status}, expected < 400`,
    );
  }
}

/** A verification request: it follows redirects and gives up after twenty seconds. */
function fetchVerifying(
  fetchImpl: FetchLike,
  input: string,
  init: RequestInit,
): Promise<Response> {
  return fetchWithTimeout(
    fetchImpl,
    input,
    { ...init, redirect: "follow" },
    20_000,
  );
}
