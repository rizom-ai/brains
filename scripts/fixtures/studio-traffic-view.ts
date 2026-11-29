import { createMockShell } from "@brains/plugins/test";
import {
  createServicePluginContext,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { addDays } from "../../plugins/analytics/src/lib/iso-week";
import { createTrafficReports } from "../../plugins/analytics/src/reports/traffic-reports";
import { createTrafficByEntityReport } from "../../plugins/analytics/src/reports/traffic-by-entity";
import { registerTrafficWorkspace } from "../../plugins/analytics/src/studio/traffic-workspace";
import { fixtureStudio } from "./studio-delivery-views";

/** The day the captured period ends after: its last full day is the 27th. */
const TODAY = "2026-11-28";

/** Pageviews per day over the last 30 days, the busiest 61 on 20 Nov. */
const DAILY = [
  14, 19, 16, 23, 31, 27, 20, 25, 34, 42, 39, 30, 26, 32, 37, 45, 53, 48, 40,
  36, 43, 49, 61, 55, 46, 40, 37, 43, 50, 58,
];

const MOST_READ = [
  ["resilience", "Resilience Is Not Redundancy", "/essays/resilience/", 412],
  [
    "event-sourcing",
    "Event Sourcing for Sustainability Metrics",
    "/essays/event-sourcing/",
    263,
  ],
  ["city-pulse", "City Pulse", "/projects/city-pulse/", 128],
] as const;

/** The days a period covers, ending yesterday. */
function rangeOf(days: number): { startDate: string; endDate: string } {
  const endDate = addDays(TODAY, -1);
  return { startDate: addDays(endDate, -(days - 1)), endDate };
}

/**
 * Traffic as an owner sees it a month into publishing: the production
 * workspace over canned reports, so the capture never depends on a clock.
 */
export async function createTrafficViewFixture(): Promise<
  (query: Record<string, string>) => Promise<unknown>
> {
  const shell = createMockShell({ domain: "example.com" });
  const actor: StudioWorkspaceActor = {
    interfaceType: "studio",
    userId: "visual-admin",
    actor: { kind: "user", userId: "visual-admin" },
    userPermissionLevel: "admin",
    visibilityScope: "restricted",
    isAnchor: true,
  };
  let registration: StudioWorkspaceRegistration | undefined;
  shell
    .getMessageBus()
    .subscribe<StudioWorkspaceRegistration, { workspaceUrl: string }>(
      "studio:register-workspace",
      async (message) => {
        registration = message.payload;
        return {
          success: true,
          data: { workspaceUrl: `/studio/workspaces/${message.payload.id}` },
        };
      },
    );
  const context = createServicePluginContext(shell, "analytics");
  const today = (): string => TODAY;
  const real = createTrafficReports({ today });
  const byEntity = createTrafficByEntityReport({
    today,
    entityDisplay: { post: { label: "Essay" } },
  });
  const daysOf = (params: { days?: number | undefined }): number =>
    params.days ?? 30;
  // Shorter periods are the tail of the month; their totals scale with it.
  const scaled = (value: number, days: number): number =>
    Math.round((value * Math.min(days, 30)) / 30);

  await registerTrafficWorkspace(
    {
      studio: fixtureStudio(context),
      entityDisplay: { post: { label: "Essay" } },
      reportEntityService: shell.getEntityService(),
    },
    {
      today,
      overview: {
        ...real.overview,
        handler: async (params) => {
          const days = daysOf(params);
          return {
            range: { ...rangeOf(days), days },
            pageviews: scaled(1105, days),
            visits: scaled(1240, days),
            previous: { pageviews: 0, visits: scaled(1107, days) },
            change: { pageviews: 9, visits: 12 },
            topPaths: [
              ["/", 186],
              ...MOST_READ.map(([, , path, views]) => [path, views] as const),
              ["/about/", 49],
              ["/now/", 31],
            ].map(([path, pageviews]) => ({
              path: String(path),
              pageviews: scaled(Number(pageviews), days),
            })),
            ownerPageviews: scaled(84, days),
            referrers: [
              ["www.linkedin.com", 471],
              ["(direct)", 335],
              ["news.ycombinator.com", 186],
              ["www.google.com", 136],
            ].map(([host, visits]) => ({
              host: String(host),
              visits: scaled(Number(visits), days),
            })),
            countries: [
              ["NL", 422],
              ["DE", 223],
              ["US", 198],
              ["TW", 112],
              ["BE", 61],
              ["GB", 52],
              ["FR", 40],
              ["SE", 31],
              ["DK", 24],
              ["ES", 19],
              ["IT", 15],
              ["CH", 13],
              ["AT", 11],
              ["CA", 10],
              ["JP", 9],
            ].map(([country, visits]) => ({
              country: String(country),
              visits: scaled(Number(visits), days),
            })),
            missingDays: [],
            estimated: false,
          };
        },
      },
      series: {
        ...real.series,
        handler: async (params) => {
          const days = Math.min(daysOf(params), 30);
          const { startDate } = rangeOf(days);
          return {
            points: DAILY.slice(-days).map((pageviews, index) => ({
              period: addDays(startDate, index),
              pageviews,
              estimated: false,
            })),
          };
        },
      },
      byEntity: {
        ...byEntity,
        handler: async (params) => ({
          entities: MOST_READ.map(([id, title, path, views]) => ({
            entityType: "post",
            id,
            title,
            path,
            ...(id === "city-pulse"
              ? { publishedAt: "2026-11-12T08:00:00.000Z" }
              : {}),
            pageviews: scaled(views, daysOf(params)),
          })),
        }),
      },
    },
  );
  if (!registration) throw new Error("Traffic was not registered");
  const traffic = registration;
  return (query) => traffic.dataProvider(actor, query);
}
