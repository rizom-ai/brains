import {
  KEY_PROVIDER_IDS,
  keyEnvVar,
  type KeyProviderId,
  type ProviderKeys,
} from "@brains/ai-service";
import type { IRuntimeStateNamespace } from "@brains/runtime-state";
import type {
  OperationalHealthProvider,
  RuntimeHealthCheck,
} from "@brains/plugins";
import { ReportedError } from "@brains/utils/error";
import { sha256Hex } from "@brains/utils/hash";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";

const rejection = z.object({
  failures: z.number().int().nonnegative(),
  retryAt: z.number().int().nonnegative(),
});
const firstDelayMs = 5_000;
const maxDelayMs = 300_000;

interface Options {
  state: IRuntimeStateNamespace;
  keys: ProviderKeys;
  logger: Logger;
  now?: () => number;
  request?: typeof fetch;
}

// Google also returns a bad key as INVALID_ARGUMENT. A generic 400 or
// permission error on one model must not block an entire provider.
const invalidGoogleKey = z.object({
  error: z.object({
    details: z.array(z.object({ reason: z.string().optional() })),
  }),
});
async function keyRejected(
  provider: KeyProviderId,
  response: Response,
): Promise<boolean> {
  if (response.status === 401) return true;
  if (provider !== "google" || response.status !== 400) return false;
  const result = invalidGoogleKey.safeParse(
    await response
      .clone()
      .json()
      .catch(() => null),
  );
  return (
    result.success &&
    result.data.error.details.some(({ reason }) => reason === "API_KEY_INVALID")
  );
}

const idFor = (provider: KeyProviderId, key: string): string =>
  `${provider}:${sha256Hex(key)}`;

/** The worker and web process share a cooldown, not provider responses or keys. */
export function createProviderKeyGuard({
  state,
  keys,
  logger,
  now = Date.now,
  request = fetch,
}: Options): {
  fetchFor: (provider: KeyProviderId, key: string) => typeof fetch;
  health: OperationalHealthProvider;
} {
  const store = state.scoped({
    namespace: "ai.provider-rejections",
    schema: rejection,
  });
  return {
    fetchFor(provider, key): typeof fetch {
      const id = idFor(provider, key);
      const send = async (
        input: Parameters<typeof fetch>[0],
        init?: Parameters<typeof fetch>[1],
      ): Promise<Response> => {
        init?.signal?.throwIfAborted();
        let current = await store.get(id);
        const failures = current?.failures ?? 0;
        const failure = new ReportedError("AI provider authentication failed");
        if (current && failures > 0) {
          // Admit one probe when due. The lease expires even if it is interrupted.
          if (current.retryAt > now()) throw failure;
          const probe = { failures, retryAt: now() + firstDelayMs };
          if (!(await store.compareAndSet(id, current, probe))) throw failure;
          current = probe;
        }
        const response = await request(input, init);
        if (await keyRejected(provider, response)) {
          await response.body?.cancel();
          const delay = Math.min(firstDelayMs * 2 ** failures, maxDelayMs);
          const next = { failures: failures + 1, retryAt: now() + delay };
          const changed = current
            ? await store.compareAndSet(id, current, next)
            : await store.setIfNotExists(id, next);
          if (changed && !failures)
            logger.error(
              `${provider} rejected its API key. Check ${keyEnvVar(provider)} or the saved provider credential.`,
            );
          throw failure;
        }
        if (current && failures > 0 && response.ok) {
          await store.compareAndSet(id, current, { failures: 0, retryAt: 0 });
        }
        return response;
      };
      return Object.assign(send, { preconnect: request.preconnect });
    },
    async health(): Promise<Omit<RuntimeHealthCheck, "name">> {
      const rejected: string[] = [];
      for (const provider of KEY_PROVIDER_IDS) {
        const key = keys[provider];
        if (key && (await store.get(idFor(provider, key)))?.failures)
          rejected.push(keyEnvVar(provider));
      }
      return rejected.length
        ? {
            status: "degraded",
            message: `AI authentication failed. Check ${rejected.join(", ")} or the saved provider credentials.`,
          }
        : { status: "healthy", message: "No rejected AI credentials" };
    },
  };
}
