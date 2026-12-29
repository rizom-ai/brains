import { describe, expect, it } from "bun:test";
import { discussionDetailContract } from "@brains/contracts";
import { createDiscussionsPackage } from "@brains/discussions";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";
import type {
  ScheduledJob,
  SchedulerBackend,
} from "@brains/sdk/internal/service-runtime";
import {
  createHackerNewsPackage,
  watchedDomains,
  type HackerNewsConfigInput,
} from "../src";
import type { HnFetch } from "../src/hn-client";

const NOW = Math.floor(Date.now() / 1000);
const iso = (seconds: number): string => new Date(seconds * 1000).toISOString();

const fetch: HnFetch = async (url) => {
  if (url.includes("/search_by_date")) {
    const hits = url.includes("tags=story")
      ? [
          {
            objectID: "46000001",
            url: "https://paperstage.tech/",
            created_at_i: NOW - 600,
          },
        ]
      : [];
    return Response.json({ hits, nbPages: 1 });
  }
  return Response.json({
    id: 46000001,
    title: "Show HN: Paperstage",
    author: "yeehaa",
    points: 3,
    created_at: iso(NOW - 600),
    children: [
      {
        id: 2,
        author: "pg",
        created_at: iso(NOW - 60),
        text: "Neat.",
        children: [],
      },
    ],
  });
};

/** A timer that records what it was asked to run and runs nothing. */
function recordingScheduler(): SchedulerBackend & {
  readonly intervals: { ms: number; callback: () => void | Promise<void> }[];
  stopped: number;
} {
  const intervals: { ms: number; callback: () => void | Promise<void> }[] = [];
  const scheduler = {
    intervals,
    stopped: 0,
    scheduleCron: (): ScheduledJob => {
      throw new Error("no cron here");
    },
    scheduleInterval: (
      ms: number,
      callback: () => void | Promise<void>,
    ): ScheduledJob => {
      intervals.push({ ms, callback });
      return {
        stop: async (): Promise<void> => {
          scheduler.stopped += 1;
        },
      };
    },
    validateCron: (): void => {},
  };
  return scheduler;
}

function plugins(
  scheduler: SchedulerBackend,
  config: HackerNewsConfigInput = {},
): Plugin[] {
  return [
    ...instantiatePluginPackageDefinition(
      createDiscussionsPackage(),
      {},
      { name: "@brains/discussions", version: "0.0.0-test" },
      { pluginId: "discussions" },
    ),
    ...instantiatePluginPackageDefinition(
      createHackerNewsPackage({ fetch, scheduler }),
      config,
      { name: "@brains/hacker-news", version: "0.0.0-test" },
      { pluginId: "hacker-news" },
    ),
  ];
}

/** Waits until a condition holds, checking once per tick of the event loop. */
async function until(
  condition: () => Promise<boolean>,
  tries = 200,
): Promise<void> {
  if (await condition()) return;
  if (tries === 0) throw new Error("Condition never held");
  await new Promise((resolve) => setTimeout(resolve, 5));
  return until(condition, tries - 1);
}

describe("the hacker-news package", () => {
  it("watches the brain's own domain and the configured ones, once each", () => {
    expect(
      watchedDomains("yeehaa.io", ["paperstage.tech", "yeehaa.io"]),
    ).toEqual(["yeehaa.io", "paperstage.tech"]);
    expect(watchedDomains(undefined, [])).toEqual([]);
  });

  it("checks on its interval once ready, and stops on shutdown", async () => {
    const scheduler = recordingScheduler();
    const harness = createPluginHarness({ domain: "paperstage.tech" });
    const installed = plugins(scheduler, { intervalMinutes: 30 });
    for (const plugin of installed) await harness.installPlugin(plugin);
    expect(scheduler.intervals).toEqual([]);

    for (const plugin of installed) await plugin.ready?.();
    expect(scheduler.intervals.map(({ ms }) => ms)).toEqual([30 * 60_000]);

    await harness.reset();
    expect(scheduler.stopped).toBe(1);
  });

  it("brings a Show HN for the brain's domain into the Discussions Inbox, comments and all", async () => {
    const scheduler = recordingScheduler();
    const harness = createPluginHarness({ domain: "paperstage.tech" });
    const installed = plugins(scheduler);
    for (const plugin of installed) await harness.installPlugin(plugin);
    for (const plugin of installed) await plugin.ready?.();

    const inbox = harness.getMockShell().getInboxRegistry();
    inbox.finalize();
    const source = inbox.getSource("discussions");
    if (!source) throw new Error("no discussions source");
    await until(async () => (await source.list()).length === 1);

    const [item] = await source.list();
    expect(item?.title).toBe("Hacker News: Show HN: Paperstage");
    expect(item?.summary).toBe(
      "New thread · 3 points · 1 comment · paperstage.tech/",
    );
    const detail = await source.resolveDetail?.(
      "hacker-news-46000001",
      { permissionLevel: "admin" },
      new AbortController().signal,
    );
    expect(detail?.text).toContain("pg · ");
    expect(detail?.text).toContain("Neat.");
  });

  it("answers a thread's comments even with no domain to watch", async () => {
    const scheduler = recordingScheduler();
    const harness = createPluginHarness();
    const installed = plugins(scheduler);
    for (const plugin of installed) await harness.installPlugin(plugin);
    for (const plugin of installed) await plugin.ready?.();

    expect(scheduler.intervals).toEqual([]);
    const answer = await harness
      .getServiceContext("discussions")
      .messaging.gather(discussionDetailContract, {
        source: "hacker-news",
        externalId: "46000001",
        limit: 5,
      });
    expect(answer.status).toBe("answered");
  });
});
