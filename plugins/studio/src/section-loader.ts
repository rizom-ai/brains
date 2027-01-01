import { assessmentGapsContract } from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import { getTypeCapabilities, toStudioWorkspaceActor } from "./editor-access";
import type { StudioRequestAccess } from "./editor-contracts";
import { ownView } from "./group-notes";
import {
  homeEntryOf,
  readableContentTypes,
  type StudioHomeSources,
} from "./home-loader";
import { TYPES_PLACED_ELSEWHERE } from "./navigation-tree";
import {
  SECTION_PAGE,
  SECTION_REACH,
  sectionStateSchema,
  type ComposedSection,
  type SectionBand,
  type SectionEntry,
  type SectionLine,
  type SectionPage,
} from "./section-contract";
import { studioEntityPath, studioWorkspacePath } from "./studio-paths";

/** How far ahead Work looks for what is due. */
const DUE_AHEAD_MS = 14 * 86_400_000;
const DUE_LIMIT = 10;
const MOVED_LIMIT = 8;
/** What the brain works out from what it reads and hears, not what people write. */
const LEARNED_TYPES: readonly string[] = ["decision", "insight", "topic"];
/** A page that is slow to say how it stands says nothing. */
const STATE_TIMEOUT_MS = 3_000;
/** The sections whose pages have a state worth telling: what runs, or stopped. */
const TELLS_STATE: readonly ComposedSection[] = ["publish", "settings"];

/** The one line of a page's own view a section repeats, and why it is so. */
const pageStatusSchema = z.object({
  view: z.object({
    status: sectionStateSchema
      .extend({ detail: z.string().min(1).optional() })
      .optional(),
    blocks: z
      .array(
        z.object({
          type: z.string(),
          tone: z.string().optional(),
          title: z.string().optional(),
        }),
      )
      .optional(),
  }),
});
type PageView = z.output<typeof pageStatusSchema>["view"];
type PageStatus = NonNullable<PageView["status"]>;

/** Without words of its own, a page's first warning says why it is so. */
function statusOf({ status, blocks = [] }: PageView): PageStatus | undefined {
  const warning = blocks.find(
    ({ type, tone }) =>
      type === "notice" && (tone === "warn" || tone === "error"),
  );
  const detail = status?.detail ?? warning?.title;
  return status && { ...status, ...(detail && { detail }) };
}

type Sources = Omit<StudioHomeSources, "overview">;
type Filter = Awaited<ReturnType<typeof ownView>>;

interface Read {
  readonly field: string;
  readonly direction: "asc" | "desc";
  readonly limit: number;
  readonly status?: string | undefined;
  /** Leaves out what another record replaced. */
  readonly currentOnly?: boolean | undefined;
}

async function readType(
  { context }: Sources,
  view: Filter,
  entityType: string,
  { field, direction, limit, status, currentOnly }: Read,
): Promise<BaseEntity[]> {
  return context.entityService
    .listEntities({
      entityType,
      options: {
        limit,
        sortFields: [{ field, direction, nullsLast: true }],
        filter: {
          ...view,
          ...(status && { metadata: { status } }),
          ...(currentOnly && { currentOnly }),
        },
        // As stored, as Studio names an entry from its stored document.
        source: true,
      },
    })
    .catch((): BaseEntity[] => []);
}

/** Newest first; on one moment by address, so pages of the list never repeat. */
function newestFirst(left: SectionEntry, right: SectionEntry): number {
  return (
    (right.at ?? "").localeCompare(left.at ?? "") ||
    left.entityType.localeCompare(right.entityType) ||
    left.id.localeCompare(right.id)
  );
}

function entryOf(sources: Sources, entity: BaseEntity): SectionEntry {
  const entry = homeEntryOf(sources, entity);
  return {
    ...entry,
    // A project's page is its own, not its stored brief in the editor.
    ...(entity.entityType === "project" &&
      sources.context.hasPlugin("web-chat") && {
        href: `${studioWorkspacePath(sources.routePath, "studio:projects")}?${new URLSearchParams({ id: entity.id })}`,
      }),
  };
}

function atOf(value: unknown): { at?: string } {
  return typeof value === "string" && !Number.isNaN(Date.parse(value))
    ? { at: new Date(value).toISOString() }
    : {};
}

/** The types whose records have a day to keep, and the projects they are in. */
async function workTypes(
  { context }: Sources,
  access: StudioRequestAccess,
  readable: readonly string[],
): Promise<string[]> {
  const dated = readable.filter(
    (type) => context.entityService.getEntityTypeConfig(type).dates,
  );
  const project =
    context.entityService.getEntityTypes().includes("project") &&
    (await getTypeCapabilities(context, "project", access));
  return [...dated, ...(project ? ["project"] : [])];
}

/** What is due soon or was due before, soonest first. */
async function dueEntries(
  sources: Sources,
  view: Filter,
  types: readonly string[],
  now: Date,
): Promise<SectionEntry[]> {
  const today = now.toISOString().slice(0, 10);
  const until = new Date(now.getTime() + DUE_AHEAD_MS)
    .toISOString()
    .slice(0, 10);
  const { entityService } = sources.context;
  const found = await Promise.all(
    types.flatMap((entityType) =>
      (entityService.getEntityTypeConfig(entityType).dates ?? []).flatMap(
        ({ field, label, statuses }) =>
          (statuses ?? [undefined]).map(async (status) =>
            (
              await readType(sources, view, entityType, {
                field,
                direction: "asc",
                limit: DUE_LIMIT,
                status,
              })
            ).flatMap((entity): SectionEntry[] => {
              const day = entity.metadata[field];
              return typeof day === "string" &&
                /^\d{4}-\d{2}-\d{2}$/.test(day) &&
                !Number.isNaN(Date.parse(day)) &&
                day <= until
                ? [
                    {
                      ...entryOf(sources, entity),
                      due: { label, day, overdue: day < today },
                    },
                  ]
                : [];
            }),
          ),
      ),
    ),
  );
  return found
    .flat()
    .sort(
      (left, right) =>
        (left.due?.day ?? "").localeCompare(right.due?.day ?? "") ||
        left.title.localeCompare(right.title) ||
        left.id.localeCompare(right.id),
    )
    .slice(0, DUE_LIMIT);
}

async function newest(
  sources: Sources,
  view: Filter,
  types: readonly string[],
  read: {
    field: "created" | "updated" | "publishedAt";
    limit: number;
    status?: string;
    currentOnly?: boolean;
  },
): Promise<SectionEntry[]> {
  const found = await Promise.all(
    types.map((entityType) =>
      readType(sources, view, entityType, { ...read, direction: "desc" }),
    ),
  );
  return found
    .flat()
    .map((entity) => ({
      ...entryOf(sources, entity),
      ...atOf(
        read.field === "publishedAt"
          ? entity.metadata["publishedAt"]
          : entity[read.field],
      ),
      ...(read.status === "failed" && { failed: true as const }),
    }))
    .sort(newestFirst)
    .slice(0, read.limit);
}

/** The types among these that the brain has and the person may read. */
async function readableTypes(
  { context }: Sources,
  access: StudioRequestAccess,
  types: readonly string[],
): Promise<string[]> {
  const known = new Set(context.entityService.getEntityTypes());
  const readable = await Promise.all(
    types.map(async (type) =>
      known.has(type) && (await getTypeCapabilities(context, type, access))
        ? [type]
        : [],
    ),
  );
  return readable.flat();
}

/** What the latest assessment says the brain lacks; none where none is made. */
async function gapsBand(
  { context, routePath }: Sources,
  access: StudioRequestAccess,
): Promise<SectionBand[]> {
  const answer = await context.messaging.request(assessmentGapsContract, {
    visibilityScope: access.visibilityScope,
  });
  const assessment =
    answer.status === "answered" ? answer.data.assessment : null;
  if (
    !assessment ||
    !(await getTypeCapabilities(context, assessment.entityType, access))
  )
    return [];
  const href = studioEntityPath(
    routePath,
    assessment.entityType,
    assessment.id,
  );
  return [
    {
      id: "gaps",
      title: "Gaps it sees",
      empty: "It sees no gaps.",
      entries: [],
      lines: assessment.gaps
        .slice(0, MOVED_LIMIT)
        .map(({ title, detail }, index) => ({
          id: `gap-${index}`,
          title,
          ...(detail && { detail }),
          href,
        })),
    },
  ];
}

/** What in a section waits for the person, then which pages do not work. */
async function attentionBand(
  sources: Sources,
  access: StudioRequestAccess,
  section: ComposedSection,
  statuses: ReadonlyMap<string, PageStatus>,
): Promise<SectionBand> {
  const { workspaces, routePath } = sources;
  const inSection = workspaces
    .listOffered()
    .filter((workspace) => workspace.section === section);
  const pages = new Set(inSection.map(({ id }) => id));
  const waiting = (
    await workspaces.listAttention(toStudioWorkspaceActor(access))
  ).filter(({ workspaceId }) => pages.has(workspaceId));
  const said = new Set(waiting.map(({ workspaceId }) => workspaceId));
  return {
    id: "attention",
    title: "Needs attention",
    empty: "Nothing here needs attention.",
    entries: [],
    lines: [
      ...waiting.flatMap(({ workspaceId, items }) =>
        items.map((item): SectionLine => {
          const query = new URLSearchParams(item.action.query).toString();
          return {
            id: `${workspaceId}:${item.id}`,
            title: item.title,
            ...(item.detail && { detail: item.detail }),
            ...(item.severity !== "info" && { tone: item.severity }),
            href: `${studioWorkspacePath(routePath, workspaceId)}${query && `?${query}`}`,
            page: workspaceId,
          };
        }),
      ),
      ...inSection.flatMap(({ id, label }): SectionLine[] => {
        const status = statuses.get(id);
        return !said.has(id) &&
          (status?.tone === "warn" || status?.tone === "error")
          ? [
              {
                id,
                title: label,
                detail: status.detail ?? status.label,
                tone: status.tone,
                href: studioWorkspacePath(routePath, id),
                page: id,
              },
            ]
          : [];
      }),
    ].slice(0, SECTION_PAGE),
  };
}

/** How each of a section's pages stands, where it says so in time. */
async function pageStatuses(
  { workspaces }: Sources,
  access: StudioRequestAccess,
  section: ComposedSection,
  signal: AbortSignal,
): Promise<ReadonlyMap<string, PageStatus>> {
  const actor = toStudioWorkspaceActor(access);
  const states = await Promise.all(
    workspaces
      .listOffered()
      .filter((workspace) => workspace.section === section)
      .map(async ({ id }): Promise<[string, PageStatus][]> => {
        const workspace = workspaces.get(id);
        if (!workspace || !(await workspace.accessHandler(actor))) return [];
        try {
          const { view } = pageStatusSchema.parse(
            await workspace.dataProvider(
              actor,
              {},
              AbortSignal.any([signal, AbortSignal.timeout(STATE_TIMEOUT_MS)]),
            ),
          );
          const status = statusOf(view);
          return status ? [[id, status]] : [];
        } catch {
          // The page itself says what is wrong when it is opened.
          return [];
        }
      }),
  );
  return new Map(states.flat());
}

async function sectionBands(
  sources: Sources,
  access: StudioRequestAccess,
  section: Exclude<ComposedSection, "settings">,
  now: Date,
  offset: number,
): Promise<{ bands: SectionBand[]; next: number | null }> {
  const { context, workspaces } = sources;
  const view = await ownView(context, access);
  if (section === "brain") {
    const [learned, gaps] = await Promise.all([
      readableTypes(sources, access, LEARNED_TYPES).then((types) =>
        newest(sources, view, types, {
          field: "created",
          limit: MOVED_LIMIT,
          currentOnly: true,
        }),
      ),
      gapsBand(sources, access),
    ]);
    return {
      bands: [
        {
          id: "learned",
          title: "Learned lately",
          empty: "Nothing yet. It learns from what you write and say to it.",
          entries: learned,
        },
        ...gaps,
      ],
      next: null,
    };
  }
  const readable = await readableContentTypes(context, access);
  if (section === "work") {
    const types = await workTypes(sources, access, readable);
    const [due, moved] = await Promise.all([
      dueEntries(sources, view, types, now),
      newest(sources, view, types, { field: "updated", limit: MOVED_LIMIT }),
    ]);
    return {
      bands: [
        {
          id: "due",
          title: "Due",
          empty: "Nothing is due in the next two weeks.",
          entries: due,
        },
        {
          id: "moved",
          title: "Moved lately",
          empty: "Nothing here yet.",
          entries: moved,
        },
      ],
      next: null,
    };
  }
  if (section === "publish") {
    const read = (
      status: "unconfirmed" | "failed" | "queued" | "published",
      field: "updated" | "publishedAt",
    ): Promise<SectionEntry[]> =>
      newest(sources, view, readable, { field, limit: MOVED_LIMIT, status });
    const [unconfirmed, failed, queued, published] = await Promise.all([
      read("unconfirmed", "updated"),
      read("failed", "updated"),
      read("queued", "updated"),
      read("published", "publishedAt"),
    ]);
    return {
      bands: [
        {
          id: "queued",
          title: "On its way",
          empty: "Nothing is waiting to go out.",
          entries: [...unconfirmed, ...failed, ...queued].slice(
            0,
            SECTION_PAGE,
          ),
        },
        {
          id: "published",
          title: "Went out",
          empty: "Nothing has been published yet.",
          entries: published,
        },
      ],
      next: null,
    };
  }
  // What has a page of its own, or lies inside another entry, is not listed.
  const types = readable.filter(
    (type) =>
      !TYPES_PLACED_ELSEWHERE.has(type) &&
      !workspaces.hasPageFor(type) &&
      context.entityService.getEntityTypeConfig(type).containedIn === undefined,
  );
  const end = offset + SECTION_PAGE;
  // One more than shown says whether there are any after it.
  const entries = await newest(sources, view, types, {
    field: "updated",
    limit: end + 1,
  });
  return {
    bands: [
      {
        id: "entries",
        title: "Newest",
        empty: "Nothing here yet.",
        entries: entries.slice(offset, end),
      },
    ],
    next: entries.length > end && end < SECTION_REACH ? end : null,
  };
}

/** A section's own page for one person. */
export async function loadStudioSection(
  sources: Sources,
  access: StudioRequestAccess,
  { id, offset }: { id: ComposedSection; offset: number },
  signal: AbortSignal = new AbortController().signal,
): Promise<SectionPage> {
  const now = new Date(sources.now?.() ?? Date.now());
  const statuses = TELLS_STATE.includes(id)
    ? pageStatuses(sources, access, id, signal)
    : Promise.resolve(new Map<string, PageStatus>());
  const [{ bands, next }, told] = await Promise.all([
    id === "settings"
      ? statuses.then(async (read) => ({
          bands: [await attentionBand(sources, access, id, read)],
          next: null,
        }))
      : sectionBands(sources, access, id, now, offset),
    statuses,
  ]);
  return {
    now: now.toISOString(),
    bands,
    states: Object.fromEntries(
      [...told].map(([page, { label, tone }]) => [
        page,
        { label, ...(tone && { tone }) },
      ]),
    ),
    next,
  };
}
