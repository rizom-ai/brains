import type { CommentPerson } from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import {
  defineEntityCatalog,
  defineStudioWorkspace,
} from "@brains/sdk/services";
import { formatShortDate } from "@brains/utils/date";
import { pageVisit, pageVisitSchema } from "@brains/utils/page-visit";
import { z } from "@brains/utils/zod";
import type { ConcerningThread, ThreadStore } from "./thread-store";

/** The most threads the page lists. */
const LISTED = 100;
/** The longest entry id a row can link to. */
const LINKABLE_ID_LENGTH = 120;
/** The longest thread id a row can be keyed by. */
const ROW_ID_LENGTH = 400;

const itemSchema = z.strictObject({
  id: z.string(),
  entityType: z.string(),
  entityId: z.string(),
  /** The entry, by the name people know it under. */
  entry: z.string(),
  quote: z.string(),
  /** Who said the last thing, what, and when. */
  name: z.string(),
  said: z.string(),
  at: z.iso.datetime(),
  remarks: z.number().int(),
  /** The brain suggests it from a conversation; where, when it has a name. */
  suggested: z.boolean(),
  place: z.string().optional(),
  /** The reader opened it or said something in it. */
  theirs: z.boolean(),
  /** Someone else said something the reader has not seen here. */
  fresh: z.boolean(),
});
type Item = z.output<typeof itemSchema>;

const dataSchema = z.object({
  since: z.iso.datetime().optional(),
  items: z.array(itemSchema).max(LISTED),
});

/** Entries of any type lead from the page: a thread is on whatever was commented. */
const commented = defineEntityCatalog({
  id: "commented-entries",
  label: "Entries with comments",
});

function cut(text: string, length: number): string {
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > length ? `${line.slice(0, length - 1)}…` : line;
}

function counted(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** What waits for the reader's own decision or answer. */
function waiting(items: Item[]): { suggested: number; replies: number } {
  return {
    suggested: items.filter(({ suggested }) => suggested).length,
    replies: items.filter(
      ({ suggested, theirs, fresh }) => !suggested && theirs && fresh,
    ).length,
  };
}

/**
 * Comments, under Home: every open thread on an entry the reader can read,
 * last said first, and what the brain suggests to them. It is how someone
 * hears of a comment without opening the entry. The navigation counts what
 * is new to them; Home lists what waits for them: a suggestion, and an
 * answer in a thread they take part in.
 */
const commentsWorkspace = defineStudioWorkspace({
  id: "comments",
  label: "Comments",
  description: "What people said on entries, and what waits for you.",
  priority: 17,
  permission: "trusted",
  section: "library",
  // The agent reads comments through comments_list.
  agent: false,
  entityCatalog: commented,
  data: dataSchema,
  actions: [],
  badge: ({ data }) =>
    data.items.filter(({ fresh, suggested }) => fresh || suggested).length,
  attention: ({ data }) => {
    const { suggested, replies } = waiting(data.items);
    return [
      ...(suggested > 0
        ? [
            {
              id: "suggested",
              title: `${counted(suggested, "suggested comment waits", "suggested comments wait")} for you`,
              detail:
                "The brain suggests them from conversations you were in. Add them to the entry or dismiss them.",
              severity: "info" as const,
              action: { label: "Open comments" },
            },
          ]
        : []),
      ...(replies > 0
        ? [
            {
              id: "replies",
              title: `${counted(replies, "new answer", "new answers")} in your comment threads`,
              severity: "info" as const,
              action: { label: "Open comments" },
            },
          ]
        : []),
    ];
  },
  view: ({ data }) => {
    const fresh = data.items.filter((item) => item.fresh).length;
    return {
      title: "Comments",
      description: "What people said on entries, and what waits for you.",
      ...(fresh > 0
        ? {
            status: {
              label: `${fresh} new`,
              ...(data.since
                ? {
                    detail: `since you were here on ${formatShortDate(data.since)}`,
                  }
                : {}),
              tone: "warn" as const,
            },
          }
        : {}),
      blocks: [
        {
          type: "list" as const,
          id: "comment-threads",
          presentation: "editorial" as const,
          empty:
            "No open comments. A thread appears here when someone comments on an entry you can read.",
          items: data.items.map((item) => ({
            id: item.id,
            title: item.entry,
            description: `${item.name}: ${item.said}`,
            metadata: [
              `On “${item.quote}”`,
              ...(item.suggested
                ? [
                    item.place
                      ? `From the conversation in ${item.place}`
                      : "From a conversation",
                  ]
                : [counted(item.remarks, "remark", "remarks")]),
              formatShortDate(item.at),
            ],
            at: item.at,
            badges: [
              ...(item.suggested
                ? [{ label: "Suggested", tone: "warn" as const }]
                : []),
              ...(item.fresh ? [{ label: "New", tone: "good" as const }] : []),
              ...(item.theirs && !item.suggested
                ? [{ label: "You take part", tone: "neutral" as const }]
                : []),
            ],
            ...(item.entityId.length <= LINKABLE_ID_LENGTH
              ? {
                  link: {
                    catalog: commented,
                    entityType: item.entityType,
                    id: item.entityId,
                  },
                }
              : {}),
          })),
        },
      ],
    };
  },
});

function itemOf(
  { thread, entry, theirs }: ConcerningThread,
  reader: string,
  since: string | undefined,
  titleOf: (entry: BaseEntity) => string | undefined,
): Item[] {
  const last = thread.remarks.at(-1);
  if (!last || thread.id.length > ROW_ID_LENGTH) return [];
  return [
    {
      id: thread.id,
      entityType: thread.entityType,
      entityId: thread.entityId,
      entry: cut(titleOf(entry) ?? thread.entityId, 200),
      quote: cut(thread.passage.quote, 120),
      name: cut(last.name, 80),
      said: cut(last.text, 300),
      at: last.at,
      remarks: thread.remarks.length,
      suggested: thread.proposed !== undefined,
      ...(thread.proposed?.place
        ? { place: cut(thread.proposed.place, 80) }
        : {}),
      theirs,
      fresh:
        thread.proposed === undefined &&
        last.by !== reader &&
        (since === undefined || Date.parse(last.at) > Date.parse(since)),
    },
  ];
}

export const COMMENTS_WORKSPACE_ID = "comments:comments";

export interface CommentsWorkspaceDeps {
  store: Pick<ThreadStore, "concerning">;
  /** How an entry is named to people. */
  titleOf: (entry: BaseEntity) => string | undefined;
  /** The types an entry with comments can have. */
  entityTypes: () => string[];
  now?: () => Date;
}

/**
 * Registers the Comments page; a no-op where Studio does not run. The page
 * remembers when each person last opened it: a page view is a visit, and
 * the navigation counting its badge is not. Someone who has never opened it
 * has seen nothing here, so every thread others spoke in last is new to them.
 */
export async function registerCommentsWorkspace(
  runtime: Pick<ServiceRuntime, "studio" | "classRuntimeState">,
  deps: CommentsWorkspaceDeps,
): Promise<string | undefined> {
  const { studio } = runtime;
  if (!studio.isAvailable()) return undefined;
  const visits = runtime.classRuntimeState.scoped({
    namespace: "comments.comments-page",
    schema: pageVisitSchema,
  });
  return studio.register(
    studio.source({
      definition: commentsWorkspace,
      bind: (bindingContext) =>
        commentsWorkspace.bind(bindingContext, {
          listEntityTypes: deps.entityTypes,
          load: async ({ caller, reading }) => {
            if (!caller)
              throw new Error("Comments requires a signed-in member");
            const reader = caller.actor.id;
            const previous = await visits.get(reader);
            const visit =
              reading === "page"
                ? pageVisit(previous, deps.now?.() ?? new Date())
                : undefined;
            if (visit) await visits.set(reader, visit);
            const since = previous
              ? (visit?.since ?? previous.visitedAt)
              : undefined;
            const person: CommentPerson = {
              userId: reader,
              displayName: caller.actor.displayName ?? reader,
              permissionLevel: caller.permission,
            };
            return {
              ...(since ? { since } : {}),
              items: (await deps.store.concerning(person, LISTED)).flatMap(
                (concerning) => itemOf(concerning, reader, since, deps.titleOf),
              ),
            };
          },
          actions: [],
        }),
    }),
  );
}
