import {
  BROWSER_USE_KINDS,
  USE_EVENTS_PATH,
  type BrowserUseKind,
} from "@brains/paperstage-format";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import type {
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { OUTLINES_NAMESPACE } from "./outline";
import { keyOf } from "./state";
import {
  HourlyCount,
  answer,
  visitorNetwork,
  type VisitorLimits,
} from "./visitors";
import { countWaitlist, waitlistJoins } from "./waitlist";

/**
 * How Paperstage is used, in counts only: what the brain does for visitors
 * (an edit saved, a sign-in) and what their browsers do (a save, a play),
 * each counted into its UTC day. No address, network or cookie is kept: the
 * hour's limit keeps a network only as its hash, and forgets it each hour.
 */

/** What the brain counts as it happens, which no record keeps. */
export const SERVER_USE_KINDS = [
  "edited",
  "signin-link",
  "signin-code",
] as const;
export type ServerUseKind = (typeof SERVER_USE_KINDS)[number];
export type UseKind = ServerUseKind | BrowserUseKind;

/** How many events one network may send in an hour. */
export const USE_LIMITS: VisitorLimits = {
  perAskerPerHour: 120,
  togetherPerHour: 600,
};

const DAY = 86_400_000;
/** The most played talks the page lists. */
const MOST_PLAYED = 10;
/** A body larger than this is not an event. */
const MAX_EVENT_BYTES = 2048;

const daySchema = z.object({
  revision: z.number().int(),
  counts: z.record(z.string(), z.number().int()),
});
type Day = z.output<typeof daySchema>;
const playsSchema = z.object({
  revision: z.number().int(),
  plays: z.number().int(),
});
type Plays = z.output<typeof playsSchema>;
const atSchema = z.object({ at: z.number() });

const eventSchema = z
  .strictObject({
    kind: z.enum(BROWSER_USE_KINDS),
    path: z.string().max(512).optional(),
  })
  .refine(({ kind, path }) => (kind === "played") === (path !== undefined));

/** The stores, shared by the process that counts and the one that reads. */
function stores(state: Pick<IRuntimeStateNamespace, "scoped">): {
  days: IRuntimeStateStore<Day>;
  plays: IRuntimeStateStore<Plays>;
  made: IRuntimeStateStore<z.output<typeof atSchema>>;
  since: IRuntimeStateStore<z.output<typeof atSchema>>;
  outlines: IRuntimeStateStore<z.output<typeof atSchema>>;
} {
  return {
    /** Each UTC day's counts, by kind. */
    days: state.scoped({ namespace: "paperstage-use-days", schema: daySchema }),
    /** Each talk's plays, by its id. */
    plays: state.scoped({
      namespace: "paperstage-use-plays",
      schema: playsSchema,
    }),
    /** Each talk made, under its id's hash: counted once, kept past its expiry. */
    made: state.scoped({ namespace: "paperstage-use-made", schema: atSchema }),
    /** When counting began. */
    since: state.scoped({
      namespace: "paperstage-use-since",
      schema: atSchema,
    }),
    /** "Write it for me" runs, as outline writing keeps them. */
    outlines: state.scoped({ namespace: OUTLINES_NAMESPACE, schema: atSchema }),
  };
}

const dayOf = (at: number): string => new Date(at).toISOString().slice(0, 10);

/** One more of `kind` on `day`, atomically. */
async function addToDay(
  days: IRuntimeStateStore<Day>,
  day: string,
  kind: UseKind,
  attempts = 8,
): Promise<void> {
  if (attempts === 0) return;
  const current = await days.get(day);
  const next: Day = {
    revision: (current?.revision ?? 0) + 1,
    counts: { ...current?.counts, [kind]: (current?.counts[kind] ?? 0) + 1 },
  };
  const written = current
    ? await days.compareAndSet(day, current, next)
    : await days.setIfNotExists(day, next);
  if (!written) await addToDay(days, day, kind, attempts - 1);
}

/** One more play of a talk, atomically. */
async function addPlay(
  plays: IRuntimeStateStore<Plays>,
  talk: string,
  attempts = 8,
): Promise<void> {
  if (attempts === 0) return;
  const current = await plays.get(talk);
  const next: Plays = {
    revision: (current?.revision ?? 0) + 1,
    plays: (current?.plays ?? 0) + 1,
  };
  const written = current
    ? await plays.compareAndSet(talk, current, next)
    : await plays.setIfNotExists(talk, next);
  if (!written) await addPlay(plays, talk, attempts - 1);
}

/** What counting takes: state, and the talk a page's path shows, if the brain has it. */
export interface UseDeps {
  readonly state: Pick<IRuntimeStateNamespace, "scoped">;
  talkAt(path: string): Promise<string | undefined>;
}

/** A body as JSON; null when it is none. */
function jsonOf(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON: no event, answered as one off the list.
    return null;
  }
}

const NOTHING = (): Response =>
  new Response(null, {
    status: 204,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });

/** Counting Paperstage's use, for the owner's page. */
export class PaperstageUse {
  private readonly deps: UseDeps;
  private readonly now: () => number;
  private readonly stores: ReturnType<typeof stores>;
  private readonly networks: HourlyCount;

  constructor(deps: UseDeps, now: () => number = Date.now) {
    this.deps = deps;
    this.now = now;
    this.stores = stores(deps.state);
    this.networks = new HourlyCount(
      deps.state,
      "paperstage-use-asks",
      USE_LIMITS,
      now,
    );
  }

  /** Counting begins, once: the page says since when. */
  async start(): Promise<void> {
    await this.stores.since.setIfNotExists("since", { at: this.now() });
  }

  /** One more of `kind` today. */
  async count(kind: UseKind): Promise<void> {
    await this.start();
    await addToDay(this.stores.days, dayOf(this.now()), kind);
  }

  /** A talk was made: counted once, however often its form is sent again. */
  async made(id: string): Promise<void> {
    await this.start();
    await this.stores.made.setIfNotExists(sha256Hex(id), { at: this.now() });
  }

  /** `POST /paperstage/events`. */
  eventsRoute(): WebRouteDefinition {
    return {
      path: USE_EVENTS_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) => this.record(request, transport),
    };
  }

  /**
   * `POST /paperstage/events` `{kind}`, or `{kind: "played", path}`: one
   * event from the brain's own page, if its network's hour has room. A play
   * counts only for a talk the brain has. The answer says nothing either way.
   */
  async record(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, USE_EVENTS_PATH);
    if (network instanceof Response) return network;
    const text = await request.text().catch(() => "");
    if (text.length > MAX_EVENT_BYTES)
      return answer(413, { error: "too-large" });
    const parsed = eventSchema.safeParse(jsonOf(text));
    if (!parsed.success) return answer(400, { error: "invalid" });
    const { kind, path } = parsed.data;
    if ((await this.networks.count(network)) !== "allowed")
      return answer(429, { error: "rate-limited" });
    if (kind !== "played") {
      await this.count(kind);
      return NOTHING();
    }
    const talk = await this.deps.talkAt(path ?? "");
    if (talk && keyOf(talk)) {
      // Cached older players can still send the path of a shared link.
      await this.count("shared-open");
    } else if (talk) {
      await addPlay(this.stores.plays, talk);
      await this.count("played");
    }
    return NOTHING();
  }
}

/** A talk made on the site, as its record stands. */
export interface MadeTalk {
  id: string;
  created: string;
  /** When the owner showed it in the gallery. */
  publishedAt?: string | undefined;
}

/** A claim made with an address: only which talk, and when. */
export interface ClaimedTalk {
  paperstageId: string;
  receivedAt: string;
}

/** A piece a visitor had drawn. */
export interface DrawnRecord {
  kind: "piece" | "strip";
  created: string;
}

/** What the page reads: the counts, and the records that tell the rest from the start. */
export interface UseSources {
  readonly state: Pick<IRuntimeStateNamespace, "scoped">;
  /** The talks made on the site that are still kept. */
  pastes(): Promise<MadeTalk[]>;
  claims(): Promise<ClaimedTalk[]>;
  pieces(): Promise<DrawnRecord[]>;
  /** A talk's title, if it is still there. */
  titleOf(id: string): Promise<string | undefined>;
}

const measureSchema: z.ZodObject<{
  id: z.ZodString;
  label: z.ZodString;
  caption: z.ZodString;
  total: z.ZodNumber;
  today: z.ZodNumber;
  week: z.ZodNumber;
  month: z.ZodNumber;
  from: z.ZodEnum<{ start: "start"; now: "now"; milestones: "milestones" }>;
}> = z.object({
  id: z.string(),
  label: z.string(),
  caption: z.string(),
  total: z.number().int(),
  today: z.number().int(),
  week: z.number().int(),
  month: z.number().int(),
  /** Record history, the original counters, or the newer page milestones. */
  from: z.enum(["start", "now", "milestones"]),
});

export const useDataSchema: z.ZodObject<{
  period: z.ZodOptional<
    z.ZodEnum<{ today: "today"; week: "week"; month: "month"; total: "total" }>
  >;
  milestonesSince: z.ZodOptional<z.ZodString>;
  since: z.ZodNullable<z.ZodString>;
  measures: z.ZodArray<typeof measureSchema>;
  played: z.ZodArray<
    z.ZodObject<{ id: z.ZodString; title: z.ZodString; plays: z.ZodNumber }>
  >;
}> = z.object({
  period: z.enum(["today", "week", "month", "total"]).optional(),
  milestonesSince: z.string().optional(),
  since: z.string().nullable(),
  measures: z.array(measureSchema),
  played: z.array(
    z.object({ id: z.string(), title: z.string(), plays: z.number().int() }),
  ),
});
export type UseData = z.output<typeof useDataSchema>;
type Measure = z.output<typeof measureSchema>;

/** What each measure is called, what it counts, and where it is counted from. */
const MEASURES: readonly (Pick<Measure, "id" | "label" | "caption"> & {
  from: Measure["from"];
})[] = [
  {
    id: "made",
    label: "Talks made",
    caption: "Pasted, or made in the editor",
    from: "start",
  },
  {
    id: "edited",
    label: "Edits",
    caption: "Saved over a talk already made",
    from: "now",
  },
  {
    id: "claimed",
    label: "Claimed by email",
    caption: "Talks kept with an address",
    from: "start",
  },
  {
    id: "listed",
    label: "In the gallery",
    caption: "Talks shown in the gallery",
    from: "start",
  },
  {
    id: "pieces",
    label: "Pieces drawn",
    caption: "Cut-outs drawn on request",
    from: "start",
  },
  {
    id: "strips",
    label: "Strips drawn",
    caption: "Scenery drawn on request",
    from: "start",
  },
  {
    id: "written",
    label: "Write it for me",
    caption: "Outlines written on request",
    from: "start",
  },
  {
    id: "signin-link",
    label: "Sign-ins by link",
    caption: "The link in the mail opened",
    from: "now",
  },
  {
    id: "signin-code",
    label: "Sign-ins by code",
    caption: "The code in the mail typed",
    from: "now",
  },
  {
    id: "waitlist",
    label: "Paid waitlist",
    caption: "Asked to hear when the paid plan opens",
    from: "start",
  },
  {
    id: "pdf-print",
    label: "PDF, printed",
    caption: "On a computer, through its print",
    from: "now",
  },
  {
    id: "pdf-phone",
    label: "PDF, 16:9 pages",
    caption: "On a phone or tablet, drawn in the browser",
    from: "now",
  },
  { id: "video", label: "Save as video", caption: "Asked for", from: "now" },
  {
    id: "download",
    label: "Download",
    caption: "The talk as one file",
    from: "now",
  },
  {
    id: "play-open",
    label: "Play opened",
    caption: "In the editor",
    from: "now",
  },
  {
    id: "played",
    label: "Talks opened",
    caption: "A talk's page opened, even if no step changed",
    from: "now",
  },
];

const MILESTONES = [
  {
    id: "shared-open",
    label: "Shared links opened",
    caption: "Excludes the creation receipt; can include author revisits",
  },
  {
    id: "step-changed",
    label: "Changed step",
    caption: "Moved to another step on a talk page",
  },
  {
    id: "edit-link",
    label: "Edit clicked",
    caption: "Chose an editable copy from a talk",
  },
  {
    id: "editor-open",
    label: "Editor opened",
    caption: "New talks and copies, not updates to a saved link",
  },
  {
    id: "first-change",
    label: "First change",
    caption: "Changed the draft, not just opened it",
  },
  {
    id: "create-request",
    label: "Link requested",
    caption: "Submitted a changed draft to create a link",
  },
  {
    id: "link-copied",
    label: "Link copied",
    caption: "Copy succeeded, not proof of a recipient",
  },
] as const satisfies readonly {
  id: BrowserUseKind;
  label: string;
  caption: string;
}[];

/** A total and the last 7 and 30 UTC days, today among them. */
interface Tally {
  total: number;
  today: number;
  week: number;
  month: number;
}

function windows(now: number): { week: string; month: string } {
  return { week: dayOf(now - 6 * DAY), month: dayOf(now - 29 * DAY) };
}

/** The tally of things that happened at these times. */
function tallyTimes(times: readonly (string | number)[], now: number): Tally {
  const { week, month } = windows(now);
  const today = dayOf(now);
  const days = times.map((at) =>
    dayOf(typeof at === "number" ? at : Date.parse(at)),
  );
  return {
    today: days.filter((day) => day === today).length,
    total: days.length,
    week: days.filter((day) => day >= week && day <= today).length,
    month: days.filter((day) => day >= month && day <= today).length,
  };
}

/** The tally of one kind over the days counted. */
function tallyDays(
  days: readonly { key: string; value: Day }[],
  kind: string,
  now: number,
): Tally {
  const { week, month } = windows(now);
  const today = dayOf(now);
  const sum = (from: string): number =>
    days
      .filter(({ key }) => key >= from && key <= today)
      .reduce((total, { value }) => total + (value.counts[kind] ?? 0), 0);
  return {
    total: sum(""),
    today: sum(today),
    week: sum(week),
    month: sum(month),
  };
}

/** The first claim of each talk claimed with an address. */
function firstClaims(claims: readonly ClaimedTalk[]): string[] {
  const first = claims.reduce<Map<string, string>>((seen, claim) => {
    const earlier = seen.get(claim.paperstageId);
    if (!earlier || claim.receivedAt < earlier)
      seen.set(claim.paperstageId, claim.receivedAt);
    return seen;
  }, new Map());
  return [...first.values()];
}

/** The most played talks still there, with their titles. */
async function mostPlayed(
  sources: UseSources,
  plays: IRuntimeStateStore<Plays>,
): Promise<UseData["played"]> {
  const ranked = (await plays.list())
    .sort((a, b) => b.value.plays - a.value.plays || a.key.localeCompare(b.key))
    .slice(0, MOST_PLAYED * 5);
  const titled = await Promise.all(
    ranked.map(async ({ key, value }) => {
      const title = await sources.titleOf(key);
      return title ? [{ id: key, title, plays: value.plays }] : [];
    }),
  );
  return titled.flat().slice(0, MOST_PLAYED);
}

/** The page's counts, as they stand at `now`. */
export async function loadUse(
  sources: UseSources,
  now: number = Date.now(),
): Promise<UseData> {
  const kept = stores(sources.state);
  const [
    since,
    days,
    made,
    outlines,
    pastes,
    claims,
    pieces,
    waiting,
    joins,
    played,
  ] = await Promise.all([
    kept.since.get("since"),
    kept.days.list(),
    kept.made.list(),
    kept.outlines.list(),
    sources.pastes(),
    sources.claims(),
    sources.pieces(),
    countWaitlist(sources.state),
    waitlistJoins(sources.state),
    mostPlayed(sources, kept.plays),
  ]);
  const counted = new Set(made.map(({ key }) => key));
  // Talks made before counting began are told by their records: those still kept.
  const madeTimes = [
    ...made.map(({ value }) => value.at),
    ...pastes
      .filter((talk) => !counted.has(sha256Hex(talk.id)))
      .map((talk) => talk.created),
  ];
  const fromRecords: Record<string, Tally> = {
    made: tallyTimes(madeTimes, now),
    claimed: tallyTimes(firstClaims(claims), now),
    listed: tallyTimes(
      pastes.flatMap((talk) => (talk.publishedAt ? [talk.publishedAt] : [])),
      now,
    ),
    pieces: tallyTimes(
      pieces
        .filter((piece) => piece.kind === "piece")
        .map((piece) => piece.created),
      now,
    ),
    strips: tallyTimes(
      pieces
        .filter((piece) => piece.kind === "strip")
        .map((piece) => piece.created),
      now,
    ),
    written: tallyTimes(
      outlines.map(({ value }) => value.at),
      now,
    ),
    // The waitlist's own count, and when each joined for the windows.
    waitlist: { ...tallyTimes(joins, now), total: waiting.waiting },
  };
  const milestonesSince = days
    .filter(({ value }) => MILESTONES.some(({ id }) => value.counts[id]))
    .map(({ key }) => key)
    .sort()[0];
  return {
    ...(milestonesSince ? { milestonesSince } : {}),
    since: since ? new Date(since.at).toISOString() : null,
    measures: [
      ...MEASURES,
      ...MILESTONES.map((row) => ({ ...row, from: "milestones" as const })),
    ].map((measure) => ({
      ...measure,
      ...(fromRecords[measure.id] ?? tallyDays(days, measure.id, now)),
    })),
    played,
  };
}
