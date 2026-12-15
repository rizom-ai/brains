import {
  defineEntityCatalog,
  defineStudioWorkspace,
} from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import type {
  AnalyticsReportContext,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import { shortDate } from "../lib/short-date";
import { addDays } from "../lib/iso-week";
import { readStoredDays } from "../lib/traffic-days";
import type { TrafficReports } from "../reports/traffic-reports";
import type { createTrafficByEntityReport } from "../reports/traffic-by-entity";
import { countryName, shares, trafficHeadline } from "../lib/traffic-headline";

export interface TrafficWorkspaceReports extends TrafficReports {
  byEntity: ReturnType<typeof createTrafficByEntityReport>;
  /** Today, `YYYY-MM-DD` in UTC, as the reports count days. */
  today: () => string;
}

const RANGES = ["today", "7", "30", "90"] as const;

/**
 * "All" is an empty value, "today" is live; numbers mean completed days. Not
 * strict: Studio keeps its own keys in the query too, such as a list's offset.
 */
const querySchema = z.object({ days: z.string().optional() });

type Period = (typeof RANGES)[number] | "all";

/** Every recorded day for All, a listed range as asked, else the default. */
function periodOf(days: string | undefined): Period {
  if (days === "") return "all";
  return RANGES.find((range) => range === days) ?? "30";
}

const rangeSchema = z.object({
  startDate: z.string(),
  endDate: z.string(),
  days: z.number(),
});

/** What the three reports return; the workspace reads nothing else. */
const overviewSchema = z.object({
  range: rangeSchema,
  pageviews: z.number(),
  visits: z.number(),
  previous: z.object({ pageviews: z.number(), visits: z.number() }),
  change: z.object({
    pageviews: z.number().nullable(),
    visits: z.number().nullable(),
  }),
  topPaths: z.array(z.object({ path: z.string(), pageviews: z.number() })),
  ownerPageviews: z.number(),
  referrers: z.array(z.object({ host: z.string(), visits: z.number() })),
  countries: z.array(z.object({ country: z.string(), visits: z.number() })),
  missingDays: z.array(z.string()),
  estimated: z.boolean(),
  today: z.enum(["partial", "unavailable"]).optional(),
});

const seriesSchema = z.object({
  points: z.array(
    z.object({
      period: z.string(),
      pageviews: z.number().nullable(),
      estimated: z.boolean(),
    }),
  ),
});

const byEntitySchema = z.object({
  entities: z.array(
    z.object({
      entityType: z.string(),
      id: z.string(),
      title: z.string(),
      path: z.string(),
      publishedAt: z.string().optional(),
      pageviews: z.number(),
    }),
  ),
});

const dataSchema = z.object({
  days: z.enum([...RANGES, "all"]),
  overview: overviewSchema,
  series: seriesSchema,
  pieces: byEntitySchema,
});

const publishedWork = defineEntityCatalog({
  id: "traffic-published-work",
  label: "Published work",
});

/** A path as a reader knows it: the home page by name. */
function pageTitle(path: string): string {
  return path === "/" ? "/ (home)" : path;
}

/** A path without its trailing slash, so `/a/` and `/a` are one page. */
function samePath(path: string): string {
  return path.length > 1 ? path.replace(/\/+$/, "") : path;
}

/** How many countries show by name before the rest are counted. */
const COUNTRIES_SHOWN = 4;

const trafficWorkspace = defineStudioWorkspace({
  id: "traffic",
  label: "Traffic",
  description: "What readers read, from the brain's daily traffic snapshots.",
  priority: 60,
  permission: "admin",
  section: "publish",
  entityCatalog: publishedWork,
  query: querySchema,
  data: dataSchema,
  actions: [],
  view: ({ data }) => {
    const { overview, series, pieces } = data;
    const today = data.days === "today";
    const headQuery = {
      key: "days",
      label: "Period",
      value: data.days === "all" ? undefined : data.days,
      allLabel: "All",
      options: RANGES.map((days) => ({
        value: days,
        label: days === "today" ? "Today" : `${days} days`,
      })),
    };
    const description = today
      ? `${shortDate(overview.range.startDate)} · UTC`
      : `${shortDate(overview.range.startDate)} – ${shortDate(overview.range.endDate)}`;
    if (today && overview.today !== "partial") {
      return {
        title: "Traffic",
        description,
        headQuery,
        blocks: [
          {
            type: "notice" as const,
            id: "traffic-unavailable",
            title: "Today’s traffic is unavailable.",
            text: "Cloudflare hasn’t returned a live count. Try again later or choose a period of completed days.",
          },
        ],
      };
    }
    const publishedOn = new Map(
      pieces.entities.flatMap((piece) =>
        piece.publishedAt
          ? [[piece.publishedAt.slice(0, 10), piece.title] as const]
          : [],
      ),
    );
    const read = pieces.entities.filter((piece) => piece.pageviews > 0);
    const entryPaths = new Set(
      pieces.entities.map((piece) => samePath(piece.path)),
    );
    const otherPages = overview.topPaths.filter(
      (page) => !entryPaths.has(samePath(page.path)),
    );
    const referrerShares = shares(
      overview.referrers.map((referrer) => ({
        id: referrer.host,
        count: referrer.visits,
      })),
      overview.visits,
    );
    const countryShares = shares(
      overview.countries.map((country) => ({
        id: country.country,
        count: country.visits,
      })),
      overview.visits,
    );
    const moreCountries = countryShares.length - COUNTRIES_SHOWN;
    const gaps = [
      ...(overview.missingDays.length > 0
        ? [
            overview.missingDays.length === 1
              ? "One day in this period has no traffic collected yet."
              : `${overview.missingDays.length} days in this period have no traffic collected yet.`,
          ]
        : []),
      ...(overview.estimated
        ? ["Some days were sampled by Cloudflare; their counts are estimates."]
        : []),
    ];
    return {
      title: "Traffic",
      description,
      headQuery,
      blocks: [
        {
          type: "notice",
          id: "traffic-headline",
          title:
            data.days === "today"
              ? `${overview.visits.toLocaleString("en-GB")} ${overview.visits === 1 ? "visit" : "visits"} and ${overview.pageviews.toLocaleString("en-GB")} ${overview.pageviews === 1 ? "pageview" : "pageviews"} so far today.`
              : trafficHeadline({
                  period: data.days,
                  visits: overview.visits,
                  change: overview.change.visits,
                  startDate: overview.range.startDate,
                }),
          text: [
            today
              ? "Since midnight UTC. Cloudflare counts may lag. Refresh for an update."
              : "Counted without cookies or personal data.",
            ...(overview.ownerPageviews > 0
              ? [
                  `${overview.ownerPageviews.toLocaleString("en-GB")} ${overview.ownerPageviews === 1 ? "view" : "views"} of Studio and sign-in included in totals but excluded from the page rankings.`,
                ]
              : []),
          ].join(" "),
        },
        ...(gaps.length > 0
          ? [
              {
                type: "notice" as const,
                id: "traffic-gaps",
                tone: "neutral" as const,
                text: gaps.join(" "),
              },
            ]
          : []),
        ...(today
          ? []
          : [
              {
                type: "series" as const,
                id: "traffic-daily",
                label: "Pageviews per day",
                unit: "pageviews",
                points: series.points.map((point) => {
                  const published = publishedOn.get(point.period);
                  return {
                    id: point.period,
                    label: point.estimated
                      ? `${shortDate(point.period)} (estimated)`
                      : shortDate(point.period),
                    value: point.pageviews,
                    ...(published ? { marker: `Published: ${published}` } : {}),
                  };
                }),
              },
            ]),
        {
          type: "columns",
          id: "traffic-detail",
          primary: [
            {
              type: "card",
              id: "traffic-pieces-section",
              label: "Most read",
              presentation: "section",
              blocks: [
                {
                  type: "list",
                  id: "traffic-pieces",
                  presentation: "ranked",
                  empty: "No published piece was read in this period.",
                  items: read.slice(0, 8).map((piece) => ({
                    id: `${piece.entityType}:${piece.id}`,
                    title: piece.title,
                    count: piece.pageviews,
                    link: {
                      catalog: publishedWork,
                      entityType: piece.entityType,
                      id: piece.id,
                    },
                  })),
                },
              ],
            },
            {
              type: "card",
              id: "traffic-pages-section",
              label: "Other pages",
              presentation: "section",
              blocks: [
                {
                  type: "list",
                  id: "traffic-pages",
                  presentation: "ranked",
                  empty: "No other pages read in this period.",
                  items: otherPages.slice(0, 6).map((page) => ({
                    id: page.path,
                    title: pageTitle(page.path),
                    count: page.pageviews,
                  })),
                },
              ],
            },
          ],
          aside: [
            {
              type: "card",
              id: "traffic-referrers-section",
              label: "Where readers came from",
              presentation: "section",
              blocks: [
                {
                  type: "list",
                  id: "traffic-referrers",
                  presentation: "ranked",
                  unit: "%",
                  empty: "No referrers in this period.",
                  items: referrerShares.map((referrer) => ({
                    id: referrer.id,
                    title: referrer.id === "(direct)" ? "Direct" : referrer.id,
                    count: referrer.share,
                  })),
                },
              ],
            },
            {
              type: "card",
              id: "traffic-countries-section",
              label: "Countries",
              presentation: "section",
              blocks: [
                {
                  type: "list",
                  id: "traffic-countries",
                  presentation: "chips",
                  unit: "%",
                  empty: "No countries in this period.",
                  items: [
                    ...countryShares
                      .slice(0, COUNTRIES_SHOWN)
                      .map((country) => ({
                        id: country.id,
                        title: countryName(country.id),
                        count: country.share,
                      })),
                    ...(moreCountries > 0
                      ? [{ id: "more", title: `${moreCountries} more` }]
                      : []),
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
  },
});

/** A period as report params: all means the first stored day to yesterday. */
async function rangeFor(
  period: Period,
  context: AnalyticsReportContext,
  today: () => string,
): Promise<{ days: number } | { startDate: string; endDate: string }> {
  if (period === "today") {
    const date = today();
    return { startDate: date, endDate: date };
  }
  if (period !== "all") return { days: Number(period) };
  const endDate = addDays(today(), -1);
  const first = (await readStoredDays(context))
    .map((d) => d.date)
    .reduce<string | undefined>(
      (earliest, date) =>
        earliest === undefined || date < earliest ? date : earliest,
      undefined,
    );
  return first !== undefined && first <= endDate
    ? { startDate: first, endDate }
    : { days: 30 };
}

/** Registers the Traffic workspace; a no-op where Studio does not run. */
export async function registerTrafficWorkspace(
  runtime: Pick<
    ServiceRuntime,
    "studio" | "entityDisplay" | "reportEntityService"
  >,
  reports: TrafficWorkspaceReports,
): Promise<string | undefined> {
  const { studio } = runtime;
  if (!studio.isAvailable()) return undefined;
  const registration = studio.source({
    definition: trafficWorkspace,
    bind: (bindingContext) =>
      trafficWorkspace.bind(bindingContext, {
        listEntityTypes: () => Object.keys(runtime.entityDisplay ?? {}),
        load: async ({ caller, query }) => {
          if (!caller) throw new Error("Traffic requires authentication");
          const days = periodOf(query.get(querySchema).days);
          const reportContext = {
            entityService: runtime.reportEntityService,
            visibilityScope: permissionToVisibilityScope(caller.permission),
          };
          const range = await rangeFor(days, reportContext, reports.today);
          const [overview, series, pieces] = await Promise.all([
            reports.overview.handler(
              reports.overview.params.parse({ ...range, limit: 10 }),
              reportContext,
            ),
            days === "today"
              ? { points: [] }
              : reports.series.handler(
                  reports.series.params.parse({ ...range, interval: "day" }),
                  reportContext,
                ),
            reports.byEntity.handler(
              reports.byEntity.params.parse({ ...range, limit: 100 }),
              reportContext,
            ),
          ]);
          return {
            days,
            overview: overviewSchema.parse(overview),
            series: seriesSchema.parse(series),
            pieces: byEntitySchema.parse(pieces),
          };
        },
        actions: [],
      }),
  });
  return studio.register(registration);
}
