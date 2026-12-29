import { describe, expect, it } from "bun:test";
import {
  buildHistory,
  siteChanges,
  siteHeadline,
  siteWorkspaceUrls,
} from "../../src/lib/site-overview";

it("keeps the local port for both hosts without changing deployed links", () => {
  const deployed = {
    siteUrl: "https://demo.example",
    previewUrl: "https://preview.demo.example",
  };
  const runtime = { ...deployed, localSiteUrl: "http://localhost:8456" };
  expect(siteWorkspaceUrls({ ...runtime, preferLocalUrls: true })).toEqual({
    siteUrl: "http://localhost:8456",
    previewUrl: "http://preview.localhost:8456",
  });
  expect(siteWorkspaceUrls({ ...runtime, preferLocalUrls: false })).toEqual(
    deployed,
  );
});

const liveAt = "2026-11-20T10:00:00.000Z";
const entry = (
  id: string,
  created: string,
  updated: string,
): {
  entityType: string;
  id: string;
  title: string;
  created: string;
  updated: string;
} => ({ entityType: "post", id, title: `Title ${id}`, created, updated });

// What the next publish would change on the live site, entry by entry.
describe("changes since the live site", () => {
  it("lists what is new or edited since it was published, newest first", () => {
    expect(
      siteChanges(
        [
          entry("old", "2026-10-01T00:00:00.000Z", "2026-10-02T00:00:00.000Z"),
          entry(
            "edited",
            "2026-10-01T00:00:00.000Z",
            "2026-11-21T00:00:00.000Z",
          ),
          entry("new", "2026-11-22T00:00:00.000Z", "2026-11-22T00:00:00.000Z"),
        ],
        liveAt,
      ),
    ).toEqual({
      total: 2,
      entries: [
        {
          entityType: "post",
          typeLabel: "Post",
          id: "new",
          title: "Title new",
          change: "new",
        },
        {
          entityType: "post",
          typeLabel: "Post",
          id: "edited",
          title: "Title edited",
          change: "edited",
        },
      ],
    });
  });

  it("names each entry's type as the site does", () => {
    expect(
      siteChanges(
        [entry("new", "2026-11-22T00:00:00.000Z", "2026-11-22T00:00:00.000Z")],
        liveAt,
        { post: { label: "Field note" } },
      ).entries[0]?.typeLabel,
    ).toBe("Field note");
  });

  it("shows at most five, and counts the rest", () => {
    const many = Array.from({ length: 7 }, (_, index) =>
      entry(
        `e${index}`,
        "2026-11-21T00:00:00.000Z",
        `2026-11-2${index + 1}T00:00:00.000Z`,
      ),
    );
    const changes = siteChanges(many, liveAt);
    expect(changes.total).toBe(7);
    expect(changes.entries).toHaveLength(5);
  });

  it("has nothing to compare before the site is live", () => {
    expect(siteChanges([entry("a", liveAt, liveAt)], undefined)).toEqual({
      total: 0,
      entries: [],
    });
  });
});

describe("the site's headline", () => {
  const environments = (
    previewAt?: string,
    productionAt?: string,
  ): Array<{
    environment: "preview" | "production";
    publishedAt: string | undefined;
  }> => [
    {
      environment: "preview" as const,
      publishedAt: previewAt,
    },
    {
      environment: "production" as const,
      publishedAt: productionAt,
    },
  ];

  it("says how far the preview is ahead of the live site", () => {
    expect(
      siteHeadline(environments("2026-11-27T00:00:00.000Z", liveAt), 3),
    ).toBe("The preview is 3 changes ahead of your live site.");
    expect(
      siteHeadline(environments("2026-11-27T00:00:00.000Z", liveAt), 1),
    ).toBe("The preview is 1 change ahead of your live site.");
  });

  it("does not infer matching content from build times", () => {
    expect(siteHeadline(environments(liveAt, liveAt), 0)).toBe(
      "Your site is live. Drafts stay in preview.",
    );
    expect(siteHeadline(environments(liveAt, undefined), 0)).toBe(
      "Your site is not live yet.",
    );
    expect(siteHeadline(environments(undefined, liveAt), 0)).toBe(
      "Build a preview to see your site before it goes live.",
    );
  });
});

describe("the build history", () => {
  it("says what each build did, in words", () => {
    expect(
      buildHistory([
        {
          jobId: "a",
          environment: "preview",
          outcome: "succeeded",
          completedAt: "2026-11-27T10:00:00.000Z",
          routesBuilt: 31,
        },
        {
          jobId: "b",
          environment: "preview",
          outcome: "failed",
          completedAt: "2026-11-26T16:20:00.000Z",
          message: "The image on a post is missing.",
        },
        {
          jobId: "c",
          environment: "production",
          outcome: "succeeded",
          completedAt: "2026-11-20T10:00:00.000Z",
          routesBuilt: 29,
        },
      ]),
    ).toEqual([
      {
        id: "a",
        title: "Preview built · 31 pages",
        at: "2026-11-27T10:00:00.000Z",
        tone: "good",
      },
      {
        id: "b",
        title: "Preview failed",
        at: "2026-11-26T16:20:00.000Z",
        tone: "error",
        description: "The image on a post is missing.",
      },
      {
        id: "c",
        title: "Published · 29 pages",
        at: "2026-11-20T10:00:00.000Z",
        tone: "good",
      },
    ]);
  });
});

describe("builds that changed nothing", () => {
  it("leave the history, so they cannot crowd out real builds", () => {
    const skipped = (
      jobId: string,
      completedAt: string,
    ): {
      jobId: string;
      environment: "preview";
      outcome: "skipped";
      completedAt: string;
      message: string;
    } => ({
      jobId,
      environment: "preview" as const,
      outcome: "skipped" as const,
      completedAt,
      message: "Site inputs were unchanged; no render was published",
    });
    expect(
      buildHistory([
        skipped("s2", "2026-11-27T12:02:00.000Z"),
        skipped("s1", "2026-11-27T12:01:00.000Z"),
        {
          jobId: "ok",
          environment: "preview",
          outcome: "succeeded",
          completedAt: "2026-11-27T12:00:00.000Z",
          routesBuilt: 31,
        },
      ]).map((item) => item.id),
    ).toEqual(["ok"]);
  });
});
