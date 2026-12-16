import {
  DRAWN_PIECE_ID,
  paperstagePieceMetadataSchema,
} from "@brains/paperstage-format";
import {
  analytics,
  defineRead,
  defineServicePlugin,
  defineStudioWorkspace,
  z,
  type ReadDefinition,
  type ServicePackageDefinition,
  type StudioWorkspaceViewBlock,
} from "@brains/sdk/services";
import {
  internalFullScope,
  serviceRuntime,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import {
  claimEmail,
  claimedPaperstageId,
  paperstageClaimSchema,
} from "./claim";
import { keyOf } from "./state";
import { loadUse, useDataSchema, type UseData, type UseSources } from "./use";

const day = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** Where a count starts: the brain's records, or when counting began. */
function countedFrom(from: "start" | "now", since: string | null): string {
  if (from === "start") return "From the start";
  return since ? `Since ${day.format(new Date(since))}` : "From the next visit";
}

/** What the page says about where its counts start. */
function sinceNotice(since: string | null): string {
  return since
    ? `Counting began ${day.format(new Date(since))} for the original counters. Older talks count while kept.`
    : `Original counters start with the next visit.`;
}

const periodQuery: z.ZodObject<{ period: z.ZodOptional<z.ZodString> }> =
  z.object({ period: z.string().optional() });

function periodOf(period: string | undefined): NonNullable<UseData["period"]> {
  if (period === "") return "total";
  if (period === "week" || period === "month") return period;
  return "today";
}

/** The three editor steps are ordered on a single page. Visits, creation
 * receipts and copies are independent counts, never joined by visitor. */
function activity(data: UseData): StudioWorkspaceViewBlock[] {
  const period = data.period ?? "today";
  const count = (id: string): number =>
    data.measures.find((m) => m.id === id)?.[period] ?? 0;
  const stat = (
    id: string,
    label: string,
    caption: string,
  ): { label: string; value: string; caption: string } => ({
    label,
    value: count(id).toLocaleString("en-GB"),
    caption,
  });
  const rows = (
    id: string,
    label: string,
    items: readonly [string, string][],
  ): Extract<StudioWorkspaceViewBlock, { type: "card" }> => ({
    type: "card" as const,
    id,
    label,
    presentation: "section" as const,
    blocks: [
      {
        type: "list" as const,
        id: `${id}-steps`,
        empty: "No actions recorded yet.",
        presentation: "ranked" as const,
        items: items.map(([key, title]) => ({
          id: key,
          title,
          count: count(key),
        })),
      },
    ],
  });
  return [
    {
      type: "stats" as const,
      id: "paperstage-results",
      items: [
        stat("made", "Links created", "Confirmed by the server"),
        stat(
          "link-copied",
          "Links copied",
          "Successful copies, not recipients",
        ),
        stat(
          "shared-open",
          "Shared links opened",
          "Includes return visits by authors",
        ),
      ],
    },
    {
      type: "columns" as const,
      id: "paperstage-journey",
      primary: [
        rows("paperstage-creating", "Creating a talk", [
          ["editor-open", "Opened the editor"],
          ["first-change", "Changed the draft"],
          ["create-request", "Requested a link after editing"],
        ]),
      ],
      aside: [
        rows("paperstage-reading", "Reading a talk", [
          ["played", "Opened a talk"],
          ["step-changed", "Moved to another step"],
          ["edit-link", "Clicked to edit a copy"],
        ]),
      ],
    },
  ];
}

/** Aggregate counts only; this workspace stays restricted to the owner. */
export const paperstageUseWorkspace: ReturnType<
  typeof defineStudioWorkspace<
    "paperstage-use",
    typeof useDataSchema,
    [],
    typeof periodQuery
  >
> = defineStudioWorkspace({
  id: "paperstage-use",
  label: "Paperstage",
  priority: 60,
  permission: "admin",
  section: "publish",
  // The agent reads the counts through the declared read, not Studio.
  agent: false,
  query: periodQuery,
  data: useDataSchema,
  actions: [],
  view: ({ data }) => ({
    kicker: "Paperstage",
    title: "From reading to creating",
    description:
      "UTC · Counts actions, not people. A reader can open the editor without advancing. Direct starts and imports can also create links.",
    headQuery: {
      key: "period",
      label: "Period",
      value: data.period === "total" ? undefined : (data.period ?? "today"),
      allLabel: "All",
      options: [
        { value: "today", label: "Today" },
        { value: "week", label: "7 days" },
        { value: "month", label: "30 days" },
      ],
    },
    blocks: [
      ...activity(data),
      {
        type: "notice" as const,
        id: "paperstage-use-since",
        title: data.milestonesSince
          ? `Page milestones since ${day.format(new Date(data.milestonesSince))}`
          : "Waiting for the first page milestone",
        text:
          "UTC · Each step counts once per page load, not per person. Browser events can be blocked. Reader and editor activity aren’t linked. " +
          sinceNotice(data.since),
      },
      {
        type: "table" as const,
        id: "paperstage-use",
        empty: "Nothing counted yet.",
        columns: [
          { key: "measure", label: "What" },
          { key: "counts", label: "Counts" },
          { key: "today", label: "Today", align: "end" as const },
          { key: "week", label: "7 days", align: "end" as const },
          { key: "month", label: "30 days", align: "end" as const },
          { key: "total", label: "Total", align: "end" as const },
          { key: "counted", label: "Counted" },
        ],
        rows: data.measures.map((measure) => ({
          id: measure.id,
          cells: {
            measure: measure.label,
            counts: measure.caption,
            today: measure.today,
            total: measure.total,
            week: measure.week,
            month: measure.month,
            counted:
              measure.from === "milestones"
                ? countedFrom("now", data.milestonesSince ?? null)
                : countedFrom(measure.from, data.since),
          },
        })),
      },
      {
        type: "table" as const,
        id: "paperstage-played",
        empty: "No talk played yet.",
        columns: [
          { key: "talk", label: "Most opened · all time" },
          { key: "plays", label: "Opens", align: "end" as const },
        ],
        rows: data.played.map((talk) => ({
          id: talk.id,
          cells: { talk: talk.title, plays: talk.plays },
        })),
      },
    ],
  }),
});

const REASON = "the owner's use counts read every talk, claim and piece";

/** The page's sources, through the entity service. */
export function useSources(
  runtime: Pick<ServiceRuntime, "entityReads" | "classRuntimeState">,
): UseSources {
  const list = (
    entityType: string,
  ): ReturnType<ServiceRuntime["entityReads"]["listEntities"]> =>
    runtime.entityReads.listEntities({
      entityType,
      options: { filter: { visibilityScope: internalFullScope(REASON) } },
    });
  return {
    state: runtime.classRuntimeState,
    pastes: async () =>
      (await list("paperstage")).flatMap((entity) => {
        if (!keyOf(entity.id)) return [];
        const publishedAt = entity.metadata["publishedAt"];
        return [
          {
            id: entity.id,
            created: entity.created,
            ...(entity.metadata["status"] === "published" &&
            typeof publishedAt === "string"
              ? { publishedAt }
              : {}),
          },
        ];
      }),
    claims: async () =>
      (await list("paperstage-claim")).flatMap((entity) => {
        const claim = paperstageClaimSchema.safeParse(entity);
        if (!claim.success || claimEmail(claim.data) === undefined) return [];
        const paperstageId = claimedPaperstageId(claim.data);
        return paperstageId
          ? [{ paperstageId, receivedAt: claim.data.metadata.receivedAt }]
          : [];
      }),
    pieces: async () =>
      (await list("paperstage-piece")).flatMap((entity) => {
        // A piece's drawings in the other families are not pieces drawn.
        if (!DRAWN_PIECE_ID.test(entity.id)) return [];
        const metadata = paperstagePieceMetadataSchema.safeParse(
          entity.metadata,
        );
        return [
          {
            kind:
              metadata.success && metadata.data.kind === "strip"
                ? ("strip" as const)
                : ("piece" as const),
            created: entity.created,
          },
        ];
      }),
    titleOf: async (id): Promise<string | undefined> => {
      // Older counts can contain private links. Never expose their keys or titles here.
      if (keyOf(id)) return undefined;
      const entity = await runtime.entityReads.getEntity({
        entityType: "paperstage",
        id,
        visibilityScope: "public",
      });
      const title = entity?.metadata["title"];
      return typeof title === "string" && title ? title : undefined;
    },
  };
}

type CountsInput = z.ZodObject<{
  period: z.ZodOptional<
    z.ZodEnum<{
      today: "today";
      week: "week";
      month: "month";
      total: "total";
    }>
  >;
}>;

/** Paperstage's use, in counts, for the owner. */
export const paperstageUseCounts: ReadDefinition<
  "counts",
  CountsInput,
  typeof useDataSchema
> = defineRead({
  name: "counts",
  description:
    "Paperstage usage counts for today (default), the last week, the last month or all time. Links created are talks made (made), not links requested or copied. Also counts visits, talks opened and read, shared links opened and editor steps.",
  permission: "admin",
  input: z.object({
    period: z
      .enum(["today", "week", "month", "total"])
      .optional()
      .describe("Which period to count; today by default"),
  }),
  output: useDataSchema,
});

const useConfigSchema: z.ZodObject<
  { asReport: z.ZodOptional<z.ZodBoolean> },
  z.core.$strict
> = z.strictObject({ asReport: z.boolean().optional() });

/**
 * Paperstage's use in Studio, installed with the try-it page, which counts
 * it. Reading it changes nothing.
 */
export function createPaperstageUsePackage(): ServicePackageDefinition<
  typeof useConfigSchema
> {
  return defineServicePlugin(
    { id: "paperstage-use", config: useConfigSchema },
    {
      operations: (context) => {
        const runtime = serviceRuntime(context);
        const counts = paperstageUseCounts.bind(
          context,
          async ({ input }): Promise<UseData> => ({
            ...(await loadUse(useSources(runtime))),
            period: input.period ?? "today",
          }),
        );
        return [
          context.config.asReport
            ? analytics.report("paperstage-use", counts)
            : counts,
        ];
      },
      studioWorkspaces: (context) => {
        const runtime = serviceRuntime(context);
        return [
          paperstageUseWorkspace.bind(context, {
            load: async ({ query }): Promise<UseData> => ({
              ...(await loadUse(useSources(runtime))),
              period: periodOf(query.get(periodQuery).period),
            }),
            actions: [],
          }),
        ];
      },
    },
  );
}
