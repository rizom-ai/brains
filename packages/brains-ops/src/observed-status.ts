import { lookup } from "node:dns/promises";

import type { FetchLike } from "@brains/utils/fetch-like";

import type { ObservedUserStatus, ResolvedUserIdentity } from "./load-registry";
import { fetchWithTimeout } from "./fetch-with-timeout";

/** How long an observed endpoint may take to answer. */
const OBSERVE_TIMEOUT_MS = 5000;

/**
 * Names reserved for examples and tests (RFC 2606): the scaffold's own user
 * has one, and no brain answers there.
 */
const RESERVED_NAME =
  /(?:^|\.)(?:example(?:\.(?:com|net|org))?|test|invalid)$/i;

export interface LookupResult {
  address: string;
  family: number;
}

export type LookupHost = (hostname: string) => Promise<LookupResult>;

export interface CreateObservedStatusResolverOptions {
  fetchImpl?: FetchLike;
  lookupHost?: LookupHost;
}

export function createObservedStatusResolver(
  options: CreateObservedStatusResolverOptions = {},
): (user: ResolvedUserIdentity) => Promise<ObservedUserStatus> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const lookupHost = options.lookupHost ?? lookup;

  return async function resolveStatus(
    user: ResolvedUserIdentity,
  ): Promise<ObservedUserStatus> {
    // Nothing is observed, so every status stays "unknown".
    if (RESERVED_NAME.test(user.domain)) return {};

    const dnsStatus = await probeDns(user.domain, lookupHost);
    const [serverStatus, deployStatus, mcpStatus] = await Promise.all([
      probeHealth(user.domain, "/health/ready", fetchImpl),
      probeHealth(user.domain, "/health/operate", fetchImpl),
      probeMcpAuthGate(user.domain, fetchImpl),
    ]);

    return {
      dnsStatus,
      serverStatus,
      deployStatus,
      mcpStatus,
    };
  };
}

async function probeDns(
  hostname: string,
  lookupHost: LookupHost,
): Promise<"ready" | "failed"> {
  try {
    const result = await lookupHost(hostname);
    return result.address ? "ready" : "failed";
  } catch {
    return "failed";
  }
}

async function probeHealth(
  hostname: string,
  path: "/health/ready" | "/health/operate",
  fetchImpl: FetchLike,
): Promise<"ready" | "failed"> {
  try {
    const response = await fetchWithTimeout(
      fetchImpl,
      `https://${hostname}${path}`,
      {
        method: "GET",
      },
      OBSERVE_TIMEOUT_MS,
    );
    return response.ok ? "ready" : "failed";
  } catch {
    // A probe: unreachable is indistinguishable from unhealthy for this
    // caller, and both are reported as failed.
    return "failed";
  }
}

async function probeMcpAuthGate(
  hostname: string,
  fetchImpl: FetchLike,
): Promise<"ready" | "failed"> {
  try {
    const response = await fetchWithTimeout(
      fetchImpl,
      `https://${hostname}/mcp`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {},
        }),
      },
      OBSERVE_TIMEOUT_MS,
    );

    return response.status === 401 || response.ok ? "ready" : "failed";
  } catch {
    // Same probe contract as above: unreachable and unhealthy both report
    // failed, because neither means the gate is serving.
    return "failed";
  }
}
