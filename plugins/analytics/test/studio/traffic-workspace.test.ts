import { describe, expect, it } from "bun:test";
import {
  baseEntitySchema,
  createMockShell,
  createTestEntityAdapter,
  type MockShell,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import type {
  StudioWorkspaceActor,
  StudioWorkspaceRegistration,
} from "@brains/plugins";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import { entitySnapshotStore } from "../../src/lib/traffic-capture";
import { trafficSnapshotAdapter } from "../../src/entity/adapter";
import type { TrafficDay } from "../../src/entity/schema";
import { analyticsRuntime } from "../analytics-plugins";
import { isoWeekOf } from "../../src/lib/iso-week";
import { liveTrafficReader } from "../../src/lib/traffic-days";
import { createTrafficReports } from "../../src/reports/traffic-reports";
import { createTrafficByEntityReport } from "../../src/reports/traffic-by-entity";
import { registerTrafficWorkspace } from "../../src/studio/traffic-workspace";

const TODAY = "2026-10-12";

const adminActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "owner",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

function day(
  date: string,
  paths: Array<[string, number]>,
  referrers: Array<[string, number]> = [],
  estimated = false,
): TrafficDay {
  const pageviews = paths.reduce((total, [, count]) => total + count, 0);
  return {
    date,
    pageviews,
    visits: Math.ceil(pageviews / 2),
    estimated,
    paths: paths.map(([path, count]) => ({ path, pageviews: count })),
    referrers: referrers.map(([host, visits]) => ({ host, visits })),
    pathReferrers: [],
    countries: [{ country: "TW", visits: 3 }],
  };
}

interface Brain {
  readonly shell: MockShell;
  readonly runtime: ServiceRuntime;
}

async function brain(): Promise<Brain> {
  const shell = createMockShell();
  const runtime = await analyticsRuntime(shell);
  shell
    .getEntityRegistry()
    .registerEntityType(
      "post",
      baseEntitySchema,
      createTestEntityAdapter("post"),
    );
  const days = [
    day(
      "2026-10-09",
      [
        ["/essays/a", 30],
        ["/", 6],
        ["/studio", 4],
      ],
      [["www.linkedin.com", 5]],
    ),
    day("2026-10-11", [["/essays/a", 4]]),
    day("2026-10-01", [["/", 9]], [], true),
  ];
  const store = entitySnapshotStore(
    runtime.reportEntityService,
    runtime.entityWrites,
  );
  for (const d of days) {
    const week = isoWeekOf(d.date);
    const frontmatter = {
      week: week.id,
      start: week.start,
      end: week.end,
      days: days.filter((other) => isoWeekOf(other.date).id === week.id),
    };
    await store.save({
      id: week.id,
      entityType: "traffic-snapshot",
      visibility: "restricted",
      content: trafficSnapshotAdapter.createContent(frontmatter),
      metadata: trafficSnapshotAdapter.metadataFor(frontmatter),
      contentHash: "",
      created: `${TODAY}T00:00:00.000Z`,
      updated: `${TODAY}T00:00:00.000Z`,
    });
  }
  await shell.getEntityService().createEntity({
    entity: {
      id: "a",
      entityType: "post",
      content: "a",
      visibility: "public",
      metadata: {
        title: "Essay A",
        status: "published",
        publishedAt: "2026-10-09T06:00:00.000Z",
      },
    },
  });
  return { shell, runtime };
}

async function registered(
  { shell, runtime }: Brain,
  liveDay?: (date: string) => Promise<TrafficDay>,
): Promise<StudioWorkspaceRegistration> {
  const { registered: workspaces } = recordStudioWorkspaces(shell);
  const deps = { today: (): string => TODAY, ...(liveDay ? { liveDay } : {}) };
  const { overview, series } = createTrafficReports(deps);
  await registerTrafficWorkspace(runtime, {
    today: deps.today,
    overview,
    series,
    byEntity: createTrafficByEntityReport({
      ...deps,
      entityDisplay: {
        post: { label: "Essay" },
        note: { label: "Note", pages: false },
      },
    }),
  });
  const [registration] = workspaces;
  if (!registration) throw new Error("Workspace was not registered");
  return registration;
}

describe("the Traffic workspace", () => {
  it("shares one live UTC day across the reports without comparing it to a full day", async () => {
    const requests: string[] = [];
    const live = liveTrafficReader(async (date) => {
      requests.push(date);
      return day(
        date,
        [
          ["/essays/a", 9],
          ["/", 3],
        ],
        [["example.com", 2]],
      );
    });
    const registration = await registered(await brain(), live);
    await registration.dataProvider(adminActor, { days: "7" });
    expect(requests).toEqual([]);
    const view = JSON.stringify(
      await registration.dataProvider(adminActor, { days: "today" }),
    );
    expect(requests).toEqual([TODAY]);
    expect(view).toContain("6 visits and 12 pageviews so far today.");
    expect(view).toContain("Essay A");
    expect(view).toContain("example.com");
    expect(view).not.toContain("traffic-daily");
    expect(view).not.toContain("than the");
  });

  it("does not show zero readers on a failed or unconfigured Cloudflare read", async () => {
    for (const live of [
      undefined,
      async (): Promise<TrafficDay> => {
        throw new Error("offline");
      },
    ]) {
      const registration = await registered(await brain(), live);
      const shown = JSON.stringify(
        await registration.dataProvider(adminActor, { days: "today" }),
      );
      expect(shown).toContain("Today’s traffic is unavailable.");
      expect(shown).not.toContain("0 visits");
      expect(shown).not.toContain("traffic-pieces");
    }
  });

  it("retries failed reads, refreshes after 30 seconds and never serves yesterday at midnight", async () => {
    let now = 0;
    let calls = 0;
    const load = liveTrafficReader(
      async (date) => {
        calls++;
        if (calls === 1) throw new Error("offline");
        return day(date, []);
      },
      () => now,
    );
    await expect(load(TODAY)).rejects.toThrow("offline");
    await Promise.resolve();
    await load(TODAY);
    await load(TODAY);
    expect(calls).toBe(2);
    now = 30_000;
    await load(TODAY);
    await load("2026-10-13");
    expect(calls).toBe(4);
  });

  it("is the owner's Studio workspace", async () => {
    const registration = await registered(await brain());
    expect(registration.id).toBe("analytics:traffic");
    expect(registration.label).toBe("Traffic");
    expect(registration.permission).toBe("admin");
  });

  it("says in one sentence how the period went, the period a switch in the head", async () => {
    const registration = await registered(await brain());
    const data = await registration.dataProvider(adminActor);
    const view = JSON.stringify(data);

    expect(view).toContain('"title":"27 readers in the last 30 days."');
    expect(view).toContain(
      '"headQuery":{"key":"days","label":"Period","value":"30"',
    );
    expect(view).toContain('"label":"30 days"');
    // The owner's own visits are named, not counted.
    expect(view).toContain(
      "4 views of Studio and sign-in included in totals but excluded from the page rankings.",
    );
  });

  it("charts the days with publishing marked, then what was read and where readers came from", async () => {
    const registration = await registered(await brain());
    const view = JSON.stringify(await registration.dataProvider(adminActor));

    expect(view).toContain('"type":"series"');
    expect(view).toContain('"marker":"Published: Essay A"');
    // Most read are entries by title, each opening the entry.
    expect(view).toContain(
      '{"id":"post:a","title":"Essay A","count":34,"link":{',
    );
    expect(view).toContain('"entityType":"post"');
    // Pages that are not entries follow, by path; the home page by name.
    expect(view).toContain('{"id":"/","title":"/ (home)","count":15}');
    expect(view).not.toContain('"title":"/essays/a"');
    // Where readers came from, as shares; countries by name.
    expect(view).toContain(
      '{"id":"www.linkedin.com","title":"www.linkedin.com","count":19}',
    );
    expect(view).toContain('"title":"Taiwan"');
    expect(view).toContain('"presentation":"chips"');
    // The owner's own pages are not what readers read.
    expect(view).not.toContain('"title":"/studio"');
  });

  it("says plainly which days have no traffic collected yet", async () => {
    const registration = await registered(await brain());
    const view = JSON.stringify(await registration.dataProvider(adminActor));

    expect(view).toMatch(
      /\d+ days in this period have no traffic collected yet\./,
    );
    expect(view).not.toContain("snapshot");
  });

  it("covers the range the owner picks", async () => {
    const registration = await registered(await brain());
    const week = JSON.stringify(
      await registration.dataProvider(adminActor, { days: "7" }),
    );
    const month = JSON.stringify(await registration.dataProvider(adminActor));

    expect(week).toContain('"value":"7"');
    expect(week).toContain('"id":"2026-10-05"');
    expect(week).not.toContain('"id":"2026-10-04"');
    expect(month).toContain('"value":"30"');
    expect(month).toContain('"id":"2026-09-12"');
  });

  // Studio's period select always offers "All" (an empty value): it covers
  // every day the snapshots hold, and an unknown value reads as the default.
  it("covers every recorded day for All, and the default for anything else", async () => {
    const registration = await registered(await brain());
    const all = JSON.stringify(
      await registration.dataProvider(adminActor, { days: "" }),
    );
    const bogus = JSON.stringify(
      await registration.dataProvider(adminActor, { days: "all" }),
    );

    expect(all).toContain('"allLabel":"All"');
    expect(all).toContain('"description":"1 Oct – 11 Oct"');
    expect(all).toContain('"id":"2026-10-01"');
    expect(all).not.toContain('"id":"2026-09-30"');
    expect(bogus).toContain('"value":"30"');
    expect(bogus).toContain('"id":"2026-09-12"');
  });

  // A sampled day is an estimate, not a warning: drawn like the rest, named
  // as an estimate on hover, the notice above the chart saying why.
  it("draws a sampled day like any other, naming it an estimate", async () => {
    const registration = await registered(await brain());
    const view = JSON.stringify(await registration.dataProvider(adminActor));

    expect(view).toContain(
      '{"id":"2026-10-01","label":"1 Oct (estimated)","value":9}',
    );
    expect(view).not.toContain('"tone":"warn"');
  });

  // Studio keeps its own keys in the query, such as a list's offset; the
  // workspace reads days and leaves the rest alone.
  it("ignores query keys it does not own", async () => {
    const registration = await registered(await brain());
    const view = JSON.stringify(
      await registration.dataProvider(adminActor, { days: "7", offset: "10" }),
    );

    expect(view).toContain('"value":"7"');
    expect(view).toContain('"id":"2026-10-05"');
  });
});
