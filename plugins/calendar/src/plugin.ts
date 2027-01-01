import {
  connections as agentConnections,
  defineServicePlugin,
  type OperatorCaller,
  type ServicePackageDefinition,
} from "@brains/sdk/services";
import type { EntityReader } from "@brains/sdk/entities";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  BunSchedulerBackend,
  serviceRuntime,
  withWebRoutes,
  type ScheduledJob,
  type SchedulerBackend,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { dayIn } from "./agenda";
import {
  gridOf,
  calendarQuerySchema,
  calendarWorkspace,
  calendarWorkspaceActions,
  type CalendarData,
} from "./workspace";
import type { CalendarSource } from "./agenda";
import { calendarConfigSchema } from "./config";
import {
  datedEntries,
  datedTypes,
  datesOfAll,
  levelReach,
  pageReach,
  type Reach,
} from "./dates";
import { entryOfEvent, type StoredEvent } from "./entity/entry";
import { eventEntity } from "./entity/event-entity";
import { EVENT_ENTITY_TYPE, eventMetadataSchema } from "./entity/schema";
import {
  calendarFeed,
  calendarLinks,
  calendarResetLinks,
  feedLinkSchema,
  type CalendarFeed,
  type FeedScope,
} from "./feed";
import type { GoogleFetch } from "./google/client";
import {
  calendarGoogleDisconnect,
  calendarGoogleStatus,
  googleConnection,
  type GoogleConnection,
} from "./google/connection";
import { connectedAccountSchema } from "./google/connection-machine";
import type { CalendarEntry } from "./model";
import { openEvent } from "./opened-event";
import {
  calendarDetails,
  calendarReword,
  changeDetails,
  editEvent,
  rewordEvent,
} from "./event-changes";
import { publicEvents } from "./public-events";
import packageJson from "../package.json";
import {
  calendarRefresh,
  calendarSubscribe,
  calendarUnsubscribe,
  publicCalendarFetch,
  subscriptionSchema,
  subscriptionsOf,
  type FetchCalendar,
  type Subscriptions,
} from "./subscriptions";
import { snapshotSchema } from "./snapshot";
import {
  addEvent,
  calendarAdd,
  calendarReschedule,
  noEvent,
  rescheduleEvent,
} from "./planning";
import {
  calendarList,
  listingOf,
  type CalendarListing,
  type ReadDates,
  type listInput,
} from "./reading";

/** How many event records one read of the calendar takes in. */
const EVENT_LIMIT = 5_000;
/** A brain with no domain is reached where it runs. */
const LOCAL_ORIGIN = "http://localhost:8080";
const DEFAULT_WORKSPACE_URL = "/studio";

/** What the calendar is built with, for tests. */
export interface CalendarDeps {
  readonly now?: (() => Date) | undefined;
  /** Reads a followed calendar's address. */
  readonly fetchCalendar?: FetchCalendar | undefined;
  readonly scheduler?: SchedulerBackend | undefined;
  /** The fetch calls to Google go through. */
  readonly googleFetch?: GoogleFetch | undefined;
}

/** What the calendar holds once set up. */
export interface CalendarState {
  /** The calendar as a caller may read it: by their level, unless told more. */
  read(
    caller: OperatorCaller | null,
    entities: EntityReader,
    input: z.output<typeof listInput>,
    reach?: Reach,
  ): Promise<CalendarListing>;
  readonly feed: CalendarFeed;
  readonly subscriptions: Subscriptions;
  readonly google: GoogleConnection;
  /** The types whose dates it shows, whichever package they come from. */
  datedTypes(): string[];
  /** Read the followed calendars again and bring Google in step, now. */
  refresh(): Promise<{ read: number; failed: number }>;
  /** What the Calendar page shows a caller for a month; this one unless named. */
  page(
    caller: OperatorCaller | null,
    entities: EntityReader,
    asked: {
      month?: string | undefined;
      view?: CalendarData["tab"] | undefined;
      projectScope?: string | undefined;
      show?: CalendarData["show"] | undefined;
      event?: string | undefined;
    },
    outcome?: CalendarData["outcome"],
  ): Promise<CalendarData>;
  readonly routes: readonly WebRouteDefinition[];
}

/** The brain's own events, as the reader may see them. */
export async function brainCalendar(
  entities: EntityReader,
  name: string,
): Promise<CalendarSource> {
  const events = await entities.list(eventEntity, { limit: EVENT_LIMIT });
  return {
    id: "brain",
    name,
    kind: "brain",
    entries: events.map(entryOfEvent),
    ...(events.length >= EVENT_LIMIT && { incomplete: true }),
  };
}

/** How many of a project's records one read takes in. */
const PROJECT_PAGE = 100;

type GroupingMember = Awaited<
  ReturnType<ServiceRuntime["groupingReads"]["queryGroupingMembers"]>
>["entities"][number];

/** Project membership is resolved by Studio. Expand recurrences only after
 * reading all matching events; unrelated feeds never enter this calendar. */
async function projectCalendar(
  runtime: ServiceRuntime,
  caller: OperatorCaller | null,
  scope: string,
  name: string,
): Promise<{ source: CalendarSource; dates: ReadDates }> {
  if (!caller) throw new Error("Project calendar unavailable");
  const binding = z
    .strictObject({ grouping: z.string().min(1), value: z.string().min(1) })
    .parse(JSON.parse(scope));
  const { keptTargets = [], ...level } = await pageReach(runtime, caller);
  const kept = keptTargets.filter(
    ({ entityType }) => entityType !== EVENT_ENTITY_TYPE,
  );
  const members = new Map<string, GroupingMember>();
  let total: number | undefined;
  let offset = 0;
  do {
    const page = await runtime.groupingReads.queryGroupingMembers({
      ...binding,
      ...level,
      ...(kept.length > 0 && { keptTargets: kept }),
      entityTypes: [EVENT_ENTITY_TYPE, ...datedTypes(runtime)],
      sort: "updated-desc",
      offset,
      limit: PROJECT_PAGE,
    });
    offset += PROJECT_PAGE;
    total ??= page.total;
    if (total !== page.total) throw new Error("Project calendar changed");
    // A record that does not read is counted and not returned: it is left
    // out, as the whole calendar leaves it out.
    for (const item of page.entities) {
      const key = `${item.entityType}:${item.id}`;
      if (members.has(key)) throw new Error("Project calendar changed");
      members.set(key, item);
    }
  } while (offset < total);
  const all = [...members.values()];
  return {
    source: {
      id: "brain",
      kind: "brain",
      name,
      entries: all
        .filter(({ entityType }) => entityType === EVENT_ENTITY_TYPE)
        .map((item) =>
          entryOfEvent({
            ...item,
            metadata: eventMetadataSchema.parse(item.metadata),
          }),
        ),
    },
    dates: async (days, today) => ({
      entries: datesOfAll(runtime, all, days, today),
      more: false,
    }),
  };
}

/** Stored records as events, without those whose fields do not read. */
function readable(
  stored: readonly {
    id: string;
    content: string;
    updated?: string | undefined;
    metadata: unknown;
  }[],
): StoredEvent[] {
  return stored.flatMap((entity) => {
    const metadata = eventMetadataSchema.safeParse(entity.metadata);
    return metadata.success
      ? [
          {
            id: entity.id,
            content: entity.content,
            updated: entity.updated,
            metadata: metadata.data,
          },
        ]
      : [];
  });
}

/**
 * The brain's events at a scope a feed address stands for, read as stored:
 * no caller is signed in when another calendar fetches its address.
 */
async function eventsAt(
  runtime: ServiceRuntime,
  scope: FeedScope | "public",
): Promise<CalendarEntry[]> {
  const stored = await runtime.entityReads.listEntities({
    entityType: EVENT_ENTITY_TYPE,
    options: { filter: { visibilityScope: scope }, limit: EVENT_LIMIT },
  });
  return readable(stored).map(entryOfEvent);
}

/**
 * The brain's calendar: events kept as records, read as the times they
 * happen, and served as a feed other calendars subscribe to.
 */
export function createCalendarPackage(
  deps: CalendarDeps = {},
): ServicePackageDefinition<typeof calendarConfigSchema> {
  const now = deps.now ?? ((): Date => new Date());
  const service = defineServicePlugin(
    {
      id: "calendar",
      config: calendarConfigSchema,
      entities: [eventEntity],
      setup: (context): CalendarState => {
        const runtime = serviceRuntime(context);
        const { timezone } = context.config;
        const name = (): string => runtime.identity.get().name;
        const feed = calendarFeed({
          links: context.runtimeState({
            namespace: "feed-links",
            schema: feedLinkSchema,
          }),
          origin: runtime.siteUrl ?? runtime.localSiteUrl ?? LOCAL_ORIGIN,
          name,
          events: (scope) => eventsAt(runtime, scope),
          now,
        });
        // A site lists the public events, and nothing else, through this.
        runtime.dataSource({
          id: "events",
          name: "Calendar Events DataSource",
          description:
            "The brain's public events for a site: what is planned above what has been",
          fetch: async (query, { corpus }) => {
            const stored = await corpus.listEntities({
              entityType: EVENT_ENTITY_TYPE,
              options: { filter: { visibility: "public" }, limit: EVENT_LIMIT },
            });
            return publicEvents(readable(stored), query, now(), timezone);
          },
        });
        const subscriptions = subscriptionsOf({
          subscriptions: context.runtimeState({
            namespace: "subscriptions",
            schema: subscriptionSchema,
          }),
          snapshots: context.runtimeState({
            namespace: "snapshots",
            schema: snapshotSchema,
          }),
          sealer: runtime.sealer("calendar-address"),
          fetchCalendar: deps.fetchCalendar ?? publicCalendarFetch(),
          now,
        });
        const google = googleConnection({
          runtime,
          packageName: packageJson.name,
          origin: runtime.siteUrl ?? runtime.localSiteUrl ?? LOCAL_ORIGIN,
          account: context.runtimeState({
            namespace: "google-account",
            schema: connectedAccountSchema,
          }),
          synced: context.runtimeState({
            namespace: "google-events",
            schema: snapshotSchema,
          }),
          // The Anchor's own calendar gets everything the brain plans.
          planned: () => eventsAt(runtime, "restricted"),
          workspaceUrl: () =>
            runtime.workspaceUrl(calendarWorkspace) ?? DEFAULT_WORKSPACE_URL,
          now,
          fetch: deps.googleFetch,
        });
        const refreshAll: CalendarState["refresh"] = async () => {
          const read = await subscriptions.refresh();
          await google.sync();
          return read;
        };
        const refresh = async (): Promise<void> => {
          try {
            await refreshAll();
          } catch (error) {
            runtime.logger.warn("Reading the other calendars failed", {
              error: getErrorMessage(error),
            });
          }
        };
        // One timer, in the process that runs the ready phase.
        let job: ScheduledJob | undefined;
        runtime.ready(async () => {
          const scheduler = deps.scheduler ?? new BunSchedulerBackend();
          job = scheduler.scheduleInterval(
            context.config.refreshMinutes * 60_000,
            refresh,
          );
          void refresh();
        });
        context.lifecycle.onCleanup(async () => {
          await job?.stop();
          job = undefined;
        });
        // What the brain follows is its Admins': a member reads the
        // brain's own events, at their visibility, and nothing else.
        const read: CalendarState["read"] = async (
          caller,
          entities,
          input,
          reach = levelReach(caller),
        ) =>
          listingOf(
            [
              await brainCalendar(entities, name()),
              ...(caller?.permission === "admin"
                ? [
                    ...(await google.sources()),
                    ...(await subscriptions.sources()),
                  ]
                : []),
            ],
            (days, today) => datedEntries(runtime, reach, days, today),
            input,
            timezone,
            now(),
          );
        return {
          read,
          page: async (
            caller,
            entities,
            asked,
            outcome,
          ): Promise<CalendarData> => {
            const tab = asked.view ?? "month";
            const project =
              asked.projectScope !== undefined
                ? await projectCalendar(
                    runtime,
                    caller,
                    asked.projectScope,
                    name(),
                  )
                : undefined;
            const admin = !project && caller?.permission === "admin";
            const today = dayIn(now(), timezone);
            const open =
              asked.event === undefined ||
              (project &&
                !project.source.entries.some(
                  (entry) => entry.uid === asked.event,
                ))
                ? undefined
                : await openEvent(entities, asked.event, timezone);
            const thisMonth = today.slice(0, 7);
            const starts = open?.date.slice(0, 7) ?? thisMonth;
            // An event opened by itself shows where it is; one that has been
            // repeating since before is in this month too.
            const month =
              asked.month ??
              (open?.recurrence && starts < thisMonth ? thisMonth : starts);
            const grid = gridOf(month);
            const window = {
              from: grid.from,
              to: grid.until,
              ...(asked.show ? { show: asked.show } : {}),
              limit: 500,
            };
            const listing = project
              ? await listingOf(
                  [project.source],
                  project.dates,
                  window,
                  timezone,
                  now(),
                )
              : await read(
                  caller,
                  entities,
                  window,
                  await pageReach(runtime, caller),
                );
            return {
              timezone,
              today,
              month,
              // Setup is for those who run the calendar.
              tab: tab === "setup" && !admin ? "month" : tab,
              admin,
              events: listing.events,
              dates: listing.dates,
              ...(asked.show ? { show: asked.show } : {}),
              more: listing.more,
              ...(listing.skipped ? { skipped: listing.skipped } : {}),
              calendars: admin ? listing.calendars : [],
              links: admin ? (await feed.read()).links : [],
              ...(admin ? { google: await google.status() } : {}),
              ...(admin && outcome ? { outcome } : {}),
              ...(asked.event === undefined ? {} : { asked: asked.event }),
              ...(open ? { open } : {}),
            };
          },
          feed,
          subscriptions,
          google,
          datedTypes: () => datedTypes(runtime),
          refresh: refreshAll,
          routes: [feed.route(), feed.publicRoute(), ...google.routes],
        };
      },
    },
    {
      studioWorkspaces: (context) => {
        const { state } = context;
        const [
          add,
          subscribe,
          unsubscribe,
          refresh,
          resetLinks,
          disconnectGoogle,
          edit,
          details,
        ] = calendarWorkspaceActions;
        return [
          calendarWorkspace.bind(context, {
            load: ({ caller, entities, query }) => {
              const { google, ...asked } = query.get(calendarQuerySchema);
              return state.page(caller, entities, asked, google);
            },
            // What the page shows, so a change to any of it is seen here.
            listEntityTypes: () => [EVENT_ENTITY_TYPE, ...state.datedTypes()],
            actions: [
              add.bind(context, ({ entities, input, config }) =>
                addEvent(entities, input, config.timezone),
              ),
              subscribe.bind(context, ({ input }) =>
                state.subscriptions.subscribe(input),
              ),
              unsubscribe.bind(context, ({ input }) =>
                state.subscriptions.unsubscribe(input.id),
              ),
              refresh.bind(context, () => state.refresh()),
              resetLinks.bind(context, () => state.feed.reset()),
              disconnectGoogle.bind(context, () => state.google.disconnect()),
              edit.bind(context, ({ entities, input, config }) =>
                editEvent(entities, input, config.timezone),
              ),
              details.bind(context, ({ entities, input }) =>
                changeDetails(entities, input),
              ),
            ],
          }),
        ];
      },
      operations: (context) => {
        const { state } = context;
        return [
          calendarList.bind(
            context,
            async ({ caller, entities, input, config }) => {
              const listing = await state.read(caller, entities, input);
              if (input.event === undefined) return listing;
              const open = await openEvent(
                entities,
                input.event,
                config.timezone,
              );
              return { ...listing, open: open ?? noEvent(input.event) };
            },
          ),
          calendarLinks.bind(context, () => state.feed.read()),
          calendarResetLinks.bind(context, () => state.feed.reset()),
          calendarSubscribe.bind(context, ({ input }) =>
            state.subscriptions.subscribe(input),
          ),
          calendarUnsubscribe.bind(context, ({ input }) =>
            state.subscriptions.unsubscribe(input.id),
          ),
          calendarRefresh.bind(context, () => state.refresh()),
          agentConnections.status(
            "google-calendar",
            calendarGoogleStatus.bind(context, () => state.google.status()),
          ),
          agentConnections.disconnect(
            "google-calendar",
            calendarGoogleDisconnect.bind(context, () =>
              state.google.disconnect(),
            ),
          ),
          calendarAdd.bind(context, ({ entities, input, config }) =>
            addEvent(entities, input, config.timezone),
          ),
          calendarReschedule.bind(context, ({ entities, input, config }) =>
            rescheduleEvent(entities, input, config.timezone),
          ),
          calendarReword.bind(context, ({ entities, input }) =>
            rewordEvent(entities, input),
          ),
          calendarDetails.bind(context, ({ entities, input }) =>
            changeDetails(entities, input),
          ),
        ];
      },
    },
  );
  return withWebRoutes<typeof calendarConfigSchema, CalendarState>(
    service,
    ({ state }) => state.routes,
  );
}
