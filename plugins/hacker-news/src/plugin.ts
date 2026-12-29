import {
  discussionDetailContract,
  discussionObservedContract,
} from "@brains/contracts";
import {
  defineServicePlugin,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import {
  BunSchedulerBackend,
  serviceRuntime,
  type ScheduledJob,
  type SchedulerBackend,
} from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { answerDetail } from "./detail";
import { HnClient, type HnFetch } from "./hn-client";
import { HnPoller, pollerStateSchema } from "./poller";

const hostnameSchema: z.ZodString = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/, {
    message: "A bare domain, such as paperstage.tech",
  });

type HackerNewsConfigSchema = z.ZodObject<{
  domains: z.ZodDefault<z.ZodArray<typeof hostnameSchema>>;
  intervalMinutes: z.ZodDefault<z.ZodNumber>;
}>;

export const hackerNewsConfigSchema: HackerNewsConfigSchema = z.object({
  domains: z
    .array(hostnameSchema)
    .default([])
    .describe("Domains to watch besides the brain's own"),
  intervalMinutes: z
    .number()
    .int()
    .min(5)
    .max(1_440)
    .default(15)
    .describe("Minutes between checks"),
});

export type HackerNewsConfig = z.output<typeof hackerNewsConfigSchema>;
export type HackerNewsConfigInput = z.input<typeof hackerNewsConfigSchema>;

/** What Hacker News is built with: its transport and its timer, for tests. */
export interface HackerNewsDeps {
  readonly fetch?: HnFetch | undefined;
  readonly scheduler?: SchedulerBackend | undefined;
}

/** What the package holds once set up: the domains it watches. */
export interface HackerNewsState {
  readonly domains: readonly string[];
}

/** The domains to watch: the brain's own and the configured ones, once each. */
export function watchedDomains(
  brainDomain: string | undefined,
  configured: readonly string[],
): string[] {
  return [
    ...new Set(
      [brainDomain, ...configured].flatMap((domain) =>
        domain ? [domain.toLowerCase()] : [],
      ),
    ),
  ];
}

/**
 * Hacker News as a discussions source: on a timer, threads that link to
 * the brain's domains (its own and any configured) are found through
 * Algolia's HN search and handed to the discussions owner, and a thread's
 * newest comments are read for the Inbox when it is opened. Read-only: HN
 * has no API for posting.
 */
export function createHackerNewsPackage(
  deps: HackerNewsDeps = {},
): ServicePackageDefinition<typeof hackerNewsConfigSchema> {
  return defineServicePlugin({
    id: "hacker-news",
    config: hackerNewsConfigSchema,
    setup: (context): HackerNewsState => {
      const runtime = serviceRuntime(context);
      const { config } = context;
      const client = new HnClient({ fetch: deps.fetch });
      runtime.answer(discussionDetailContract, ({ request }) =>
        answerDetail(client, request),
      );

      const domains = watchedDomains(runtime.domain, config.domains);
      if (domains.length === 0) {
        runtime.logger.warn(
          "Hacker News has no domain to watch: the brain has none and none is configured",
        );
        return { domains };
      }
      const state = runtime.classRuntimeState.scoped({
        namespace: "hacker-news.poller",
        schema: pollerStateSchema,
      });
      const poller = new HnPoller({
        client,
        domains,
        state,
        send: async (observation): Promise<boolean> =>
          (
            await runtime.messaging.request(
              discussionObservedContract,
              observation,
            )
          ).status === "answered",
      });
      const check = async (): Promise<void> => {
        try {
          await poller.tick();
        } catch (error) {
          runtime.logger.warn("Hacker News check failed", {
            error: getErrorMessage(error),
          });
        }
      };

      // One timer, in the process that runs the ready phase.
      let job: ScheduledJob | undefined;
      runtime.ready(async () => {
        const scheduler = deps.scheduler ?? new BunSchedulerBackend();
        job = scheduler.scheduleInterval(
          config.intervalMinutes * 60_000,
          check,
        );
        void check();
      });
      context.lifecycle.onCleanup(async () => {
        await job?.stop();
        job = undefined;
      });
      return { domains };
    },
  });
}
