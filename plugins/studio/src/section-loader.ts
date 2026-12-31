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
  type SectionPage,
} from "./section-contract";
import { studioWorkspacePath } from "./studio-paths";

/** How far ahead Work looks for what is due. */
const DUE_AHEAD_MS = 14 * 86_400_000;
const DUE_LIMIT = 10;
const MOVED_LIMIT = 8;
/** A page that is slow to say how it stands says nothing. */
const STATE_TIMEOUT_MS = 3_000;
/** The sections whose pages have a state worth telling: what runs, or stopped. */
const TELLS_STATE: readonly ComposedSection[] = ["publish", "settings"];

/** The one line of a page's own view a section repeats. */
const pageStatusSchema = z.object({
  view: z.object({ status: sectionStateSchema.optional() }),
});

type Sources = Omit<StudioHomeSources, "overview">;
type Filter = Awaited<ReturnType<typeof ownView>>;

interface Read {
  readonly field: string;
  readonly direction: "asc" | "desc";
  readonly limit: number;
  readonly status?: string | undefined;
}

async function readType(
  { context }: Sources,
  view: Filter,
  entityType: string,
  { field, direction, limit, status }: Read,
): Promise<BaseEntity[]> {
  return context.entityService
    .listEntities({
      entityType,
      options: {
        limit,
        sortFields: [{ field, direction, nullsLast: true }],
        filter: { ...view, ...(status && { metadata: { status } }) },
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
  read: { field: "updated" | "publishedAt"; limit: number; status?: string },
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
        read.field === "updated"
          ? entity.updated
          : entity.metadata["publishedAt"],
      ),
      ...(read.status === "failed" && { failed: true as const }),
    }))
    .sort(newestFirst)
    .slice(0, read.limit);
}

/** How each of a section's pages stands, where it says so in time. */
async function pageStates(
  { workspaces }: Sources,
  access: StudioRequestAccess,
  section: ComposedSection,
  signal: AbortSignal,
): Promise<SectionPage["states"]> {
  const actor = toStudioWorkspaceActor(access);
  const states = await Promise.all(
    workspaces
      .listOffered()
      .filter((workspace) => workspace.section === section)
      .map(
        async ({ id }): Promise<[string, SectionPage["states"][string]][]> => {
          const workspace = workspaces.get(id);
          if (!workspace || !(await workspace.accessHandler(actor))) return [];
          try {
            const { view } = pageStatusSchema.parse(
              await workspace.dataProvider(
                actor,
                {},
                AbortSignal.any([
                  signal,
                  AbortSignal.timeout(STATE_TIMEOUT_MS),
                ]),
              ),
            );
            return view.status ? [[id, view.status]] : [];
          } catch {
            // The page itself says what is wrong when it is opened.
            return [];
          }
        },
      ),
  );
  return Object.fromEntries(states.flat());
}

async function sectionBands(
  sources: Sources,
  access: StudioRequestAccess,
  section: ComposedSection,
  now: Date,
  offset: number,
): Promise<{ bands: SectionBand[]; next: number | null }> {
  if (section === "brain" || section === "settings")
    return { bands: [], next: null };
  const { context, workspaces } = sources;
  const [view, readable] = await Promise.all([
    ownView(context, access),
    readableContentTypes(context, access),
  ]);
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
      status: "queued" | "failed" | "published",
      field: "updated" | "publishedAt",
    ): Promise<SectionEntry[]> =>
      newest(sources, view, readable, { field, limit: MOVED_LIMIT, status });
    const [failed, queued, published] = await Promise.all([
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
          entries: [...failed, ...queued].slice(0, SECTION_PAGE),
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
        empty: "Nothing here yet. Start with a note.",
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
  const [{ bands, next }, states] = await Promise.all([
    sectionBands(sources, access, id, now, offset),
    TELLS_STATE.includes(id)
      ? pageStates(sources, access, id, signal)
      : Promise.resolve({}),
  ]);
  return { now: now.toISOString(), bands, states, next };
}
