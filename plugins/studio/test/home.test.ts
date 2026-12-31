import { describe, expect, it } from "bun:test";
import {
  DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
  studioOverviewContributionSchema,
  type StudioOverviewContributionRegistration,
} from "@brains/plugins";
import { composeStudioHome, type StudioHomeInput } from "../src/home";
import { parseStudioHome, type StudioHome } from "../src/home-contract";
import type { BrainFacts, LoadedContribution } from "../src/overview-workspace";

const NOW = new Date("2026-11-26T17:03:00.000Z");
const healthy: BrainFacts = {
  runtime: "operational",
  degraded: false,
  activeJobs: 0,
  failedJobs: 0,
  version: "1.0.0",
  interactions: 0,
  channels: 0,
  inboxSources: 0,
  entityTypes: 0,
};

function pipeline(attention: number): LoadedContribution {
  const registration: StudioOverviewContributionRegistration = {
    id: "publication-pipeline",
    pluginId: "content-pipeline",
    title: "Publishing",
    group: "publishing",
    rendererName: DECLARATIVE_DASHBOARD_WIDGET_RENDERER,
    section: "primary",
    priority: 20,
    visibility: "trusted",
    dataProvider: async () => ({}),
  };
  return {
    contribution: studioOverviewContributionSchema.parse(registration),
    data: {
      view: {
        blocks: [
          {
            type: "links",
            items: [
              {
                label: "Open publishing",
                target: { kind: "launch", launch: { target: "publishing" } },
              },
            ],
          },
        ],
      },
    },
    digest: [
      { label: "Failed", value: "LinkedIn rejected 1 post", tone: "warn" },
    ],
    attention,
    failed: false,
  };
}

function input(overrides: Partial<StudioHomeInput> = {}): StudioHomeInput {
  return {
    now: NOW,
    workspaceAttention: [],
    pluginsWithAttention: new Set(),
    contributions: [],
    failedJobs: [],
    drafts: [],
    published: [],
    facts: healthy,
    paths: {
      workspace: (id, query) =>
        `/studio/workspaces/${id}${query ? `?${new URLSearchParams(query)}` : ""}`,
      history: "/studio/workspaces/studio%3Ahistory",
      pluginPage: (pluginId) =>
        pluginId === "content-pipeline"
          ? "/studio/workspaces/publishing"
          : undefined,
    },
    ...overrides,
  };
}

describe("Home", () => {
  it("sends a failed job to its plugin's page, where it can be read and run again", () => {
    const failed = (
      id: string,
      source?: string,
    ): StudioHomeInput["failedJobs"][number] => ({
      id,
      at: "2026-11-26T16:40:00.000Z",
      title: "Site build failed",
      metadata: ["Job activity"],
      tone: "error",
      ...(source ? { source } : {}),
    });
    const home = composeStudioHome(
      input({
        failedJobs: [
          failed("build", "site-builder:site-build"),
          failed("orphan", "gone:job"),
          failed("old"),
        ],
        paths: {
          ...input().paths,
          pluginPage: (pluginId) =>
            pluginId === "site-builder"
              ? "/studio/workspaces/site-builder%3Asite"
              : undefined,
        },
      }),
    );
    expect(home.needsYou.map((item) => item.action)).toEqual([
      {
        label: "See what failed",
        href: "/studio/workspaces/site-builder%3Asite",
      },
      // No page to open: the history is where it is told.
      { label: "See history", href: "/studio/workspaces/studio%3Ahistory" },
      { label: "See history", href: "/studio/workspaces/studio%3Ahistory" },
    ]);
  });

  it("lists only what needs the person, failures first, each with its verb", () => {
    const home = composeStudioHome(
      input({
        workspaceAttention: [
          {
            workspaceId: "inbox",
            pluginId: "unified-inbox",
            label: "Inbox",
            items: [
              {
                id: "open",
                title: "2 replies in your inbox",
                severity: "warn",
                action: { label: "Open inbox", query: { filter: "open" } },
              },
            ],
          },
        ],
        contributions: [pipeline(1)],
        failedJobs: [
          {
            id: "job-site-build",
            at: "2026-11-26T16:40:00.000Z",
            title: "Site build failed",
            description: "Preview render failed.",
            metadata: ["Job activity"],
            tone: "error",
          },
        ],
      }),
    );
    expect(home.needsYou).toEqual([
      {
        id: "job:job-site-build",
        title: "Site build failed",
        detail: "Preview render failed.",
        severity: "error",
        source: "Jobs",
        action: {
          label: "See history",
          href: "/studio/workspaces/studio%3Ahistory",
        },
      },
      {
        id: "inbox:open",
        title: "2 replies in your inbox",
        severity: "warn",
        source: "Inbox",
        action: {
          label: "Open inbox",
          href: "/studio/workspaces/inbox?filter=open",
        },
      },
      {
        id: "content-pipeline:publication-pipeline",
        title: "Publishing",
        detail: "Failed: LinkedIn rejected 1 post",
        severity: "warn",
        source: "Publishing",
        action: {
          label: "Open publishing",
          href: "/studio/workspaces/publishing",
        },
      },
    ]);
  });

  it("shows the most severe when more waits than it can list, and says how many more, in History", () => {
    const failures = (count: number): StudioHomeInput["failedJobs"] =>
      Array.from({ length: count }, (_, index) => ({
        id: `build-${index}`,
        at: "2026-11-26T16:40:00.000Z",
        title: "Site build failed",
        metadata: ["Job activity"],
        tone: "error" as const,
      }));
    const waiting = (failed: number): StudioHome =>
      parseStudioHome(
        composeStudioHome(
          input({ contributions: [pipeline(1)], failedJobs: failures(failed) }),
        ),
      );

    // All of it while it fits: 49 failures and the one that waits.
    expect(waiting(49).needsYou).toHaveLength(50);
    expect(waiting(49).needsYouCount).toBe(50);
    expect(waiting(49).needsYou.at(-1)?.title).toBe("Publishing");

    const { needsYou, needsYouCount } = waiting(70);
    expect(needsYouCount).toBe(71);
    expect(needsYou).toHaveLength(50);
    expect(
      needsYou.slice(0, 49).every(({ severity }) => severity === "error"),
    ).toBe(true);
    expect(needsYou.at(-1)).toEqual({
      id: "home:more",
      title: "22 more need you",
      severity: "error",
      source: "Home",
      action: {
        label: "See history",
        href: "/studio/workspaces/studio%3Ahistory",
      },
    });
  });

  it("leaves a source's widget out when its workspace says what needs the person", () => {
    const home = composeStudioHome(
      input({
        contributions: [pipeline(2)],
        pluginsWithAttention: new Set(["content-pipeline"]),
      }),
    );
    expect(home.needsYou).toEqual([]);
  });

  it("counts what the Inbox holds once: the widget steps back for whoever has it in their Inbox", () => {
    const waiting = pipeline(2);
    const blocked: typeof waiting = {
      ...waiting,
      data: {
        view: { blocks: [] },
        digest: { items: [], attention: 2, attentionInInbox: "action-items" },
      },
    };
    const inbox = (inboxSources: string[]): StudioHomeInput =>
      input({
        contributions: [blocked],
        workspaceAttention: [
          {
            workspaceId: "inbox",
            pluginId: "unified-inbox",
            label: "Inbox",
            items: [
              {
                id: "open",
                title: "2 items in your inbox",
                severity: "info",
                inboxSources,
                action: { label: "Open inbox" },
              },
            ],
          },
        ],
      });
    expect(
      composeStudioHome(inbox(["action-items"])).needsYou.map(
        ({ title }) => title,
      ),
    ).toEqual(["2 items in your inbox"]);
    // The Inbox holds other things, or the person has no Inbox.
    expect(composeStudioHome(inbox(["mail"])).needsYou).toHaveLength(2);
    expect(
      composeStudioHome(input({ contributions: [blocked] })).needsYou,
    ).toHaveLength(1);
    // One that cannot be read says so, wherever its things are listed.
    expect(
      composeStudioHome({
        ...inbox(["action-items"]),
        contributions: [{ ...blocked, failed: true }],
      }).needsYou,
    ).toHaveLength(2);
  });

  it("leaves out sources with nothing waiting", () => {
    expect(
      composeStudioHome(input({ contributions: [pipeline(0)] })).needsYou,
    ).toEqual([]);
  });

  it("carries drafts and what went out, as given", () => {
    const draft = {
      id: "urban-sensing",
      entityType: "post",
      typeLabel: "Post",
      title: "Urban Sensing Networks",
      href: "/studio/entities/post/urban-sensing",
      updated: "2026-11-26T15:00:00.000Z",
    };
    const home = composeStudioHome(input({ drafts: [draft] }));
    expect(home.drafts).toEqual([draft]);
    expect(home.now).toBe("2026-11-26T17:03:00.000Z");
  });

  it("says the brain's health in one line, worst first", () => {
    expect(composeStudioHome(input()).status).toEqual({
      tone: "good",
      text: "Brain running.",
      history: {
        label: "Activity",
        href: "/studio/workspaces/studio%3Ahistory",
      },
    });
    expect(
      composeStudioHome(input({ facts: { ...healthy, activeJobs: 2 } })).status
        .text,
    ).toBe("Brain running. 2 jobs in progress.");
    expect(
      composeStudioHome(input({ facts: { ...healthy, failedJobs: 1 } })).status,
    ).toMatchObject({ tone: "warn", text: "Brain running. 1 job failed." });
    expect(
      composeStudioHome(input({ facts: { ...healthy, degraded: true } }))
        .status,
    ).toMatchObject({ tone: "error", text: "Brain degraded." });
    expect(
      composeStudioHome(
        input({
          facts: {
            ...healthy,
            backupProblem: "Nightly backups have stopped",
          },
        }),
      ).status,
    ).toMatchObject({
      tone: "warn",
      text: "Brain running. Nightly backups have stopped.",
    });
  });
});
