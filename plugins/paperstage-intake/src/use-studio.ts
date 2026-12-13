import {
  DRAWN_PIECE_ID,
  paperstagePieceMetadataSchema,
} from "@brains/paperstage-format";
import {
  defineServicePlugin,
  defineStudioWorkspace,
  z,
  type ServicePackageDefinition,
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
  const records =
    "Talks made, claims, the gallery, drawings, Write it for me and the paid waitlist are counted from the brain's records, from the start. A talk made before counting began is counted while it is still kept: an unclaimed talk is removed after 30 days.";
  return since
    ? `Counting began ${day.format(new Date(since))}: edits, sign-ins, saves and plays are counted from then. ${records}`
    : `Edits, sign-ins, saves and plays are counted from the next visit. ${records}`;
}

/**
 * Whether people use Paperstage, for the owner: counts only, for all time
 * and the last 7 and 30 days. No address, network or visitor is shown or
 * kept; the most played talks are counted by talk alone.
 */
export const paperstageUseWorkspace: ReturnType<
  typeof defineStudioWorkspace<"paperstage-use", typeof useDataSchema, []>
> = defineStudioWorkspace({
  id: "paperstage-use",
  label: "Paperstage",
  priority: 60,
  permission: "admin",
  section: "publish",
  data: useDataSchema,
  actions: [],
  view: ({ data }) => ({
    kicker: "Paperstage",
    title: "Use",
    description:
      "Whether people use paperstage.tech: what they make, keep, draw and save. Days are UTC; the last 7 and 30 days include today.",
    blocks: [
      {
        type: "notice" as const,
        id: "paperstage-use-since",
        text: sinceNotice(data.since),
      },
      {
        type: "table" as const,
        id: "paperstage-use",
        empty: "Nothing counted yet.",
        columns: [
          { key: "measure", label: "What" },
          { key: "counts", label: "Counts" },
          { key: "total", label: "Total", align: "end" as const },
          { key: "week", label: "Last 7 days", align: "end" as const },
          { key: "month", label: "Last 30 days", align: "end" as const },
          { key: "counted", label: "Counted" },
        ],
        rows: data.measures.map((measure) => ({
          id: measure.id,
          cells: {
            measure: measure.label,
            counts: measure.caption,
            total: measure.total,
            week: measure.week,
            month: measure.month,
            counted: countedFrom(measure.from, data.since),
          },
        })),
      },
      {
        type: "table" as const,
        id: "paperstage-played",
        empty: "No talk played yet.",
        columns: [
          { key: "talk", label: "Most played" },
          { key: "plays", label: "Plays", align: "end" as const },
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
      const entity = await runtime.entityReads.getEntity({
        entityType: "paperstage",
        id,
        visibilityScope: internalFullScope(REASON),
      });
      const title = entity?.metadata["title"];
      return typeof title === "string" && title ? title : undefined;
    },
  };
}

const useConfigSchema: z.ZodObject<
  Record<never, never>,
  z.core.$strict
> = z.strictObject({});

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
      studioWorkspaces: (context) => {
        const runtime = serviceRuntime(context);
        return [
          paperstageUseWorkspace.bind(context, {
            load: (): Promise<UseData> => loadUse(useSources(runtime)),
            actions: [],
          }),
        ];
      },
    },
  );
}
