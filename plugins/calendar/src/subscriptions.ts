import { defineAction, type ActionDefinition } from "@brains/sdk/services";
import { SdkError } from "@brains/contracts";
import { getErrorMessage } from "@brains/utils/error";
import { createSafePublicFetch } from "@brains/utils/safe-public-fetch";
import { SerialQueue } from "@brains/utils/serial-queue";
import { slugify } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { CalendarSource } from "./agenda";
import { fromICalendar, type ReadCalendar } from "./ics-read";
import { fromStoredEntry } from "./model";
import { nextSnapshot, type ReadOutcome, type Snapshot } from "./snapshot";
import type { Kept } from "./store";

/** Reads the text an address serves; throws when it cannot. */
export type FetchCalendar = (url: string) => Promise<string>;

type SubscriptionSchema = z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  address: z.ZodString;
  addedAt: z.ZodString;
}>;
/** A calendar the brain follows. Its address is kept sealed when the brain has a key. */
export const subscriptionSchema: SubscriptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  address: z.string(),
  addedAt: z.string(),
});
export type Subscription = z.output<SubscriptionSchema>;

type SubscribeInput = z.ZodObject<{
  url: z.ZodString;
  name: z.ZodOptional<z.ZodString>;
}>;
type SubscribeOutput = z.ZodObject<{
  id: z.ZodString;
  name: z.ZodString;
  events: z.ZodNumber;
}>;
export const calendarSubscribe: ActionDefinition<
  "subscribe",
  SubscribeInput,
  SubscribeOutput
> = defineAction({
  name: "subscribe",
  description:
    "Follow a calendar kept elsewhere by its iCalendar address (https:// or webcal://, such as Google Calendar's secret address in iCal format or a public holidays feed), so its events show in the calendar beside the brain's own. Read-only: the brain never changes that calendar. Takes { url, name? }; the name is the calendar's own when left out.",
  permission: "admin",
  input: z.object({
    url: z.string().trim().min(1).max(2_000),
    name: z.string().trim().min(1).max(80).optional(),
  }),
  output: z.object({ id: z.string(), name: z.string(), events: z.number() }),
});

type IdInput = z.ZodObject<{ id: z.ZodString }>;
export const calendarUnsubscribe: ActionDefinition<
  "unsubscribe",
  IdInput,
  z.ZodObject<{ unsubscribed: z.ZodBoolean }>
> = defineAction({
  name: "unsubscribe",
  description:
    "Stop following a subscribed calendar; its events leave the calendar. Takes { id }, the calendar's id as calendar_list names it.",
  permission: "admin",
  destructive: true,
  input: z.object({ id: z.string().min(1) }),
  output: z.object({ unsubscribed: z.boolean() }),
});

type NoInput = z.ZodObject<Record<never, never>>;
export const calendarRefresh: ActionDefinition<
  "refresh",
  NoInput,
  z.ZodObject<{ read: z.ZodNumber; failed: z.ZodNumber }>
> = defineAction({
  name: "refresh",
  description:
    "Read every calendar the brain follows again now, instead of waiting for the next scheduled read. Takes one item, {}.",
  permission: "admin",
  input: z.object({}),
  output: z.object({ read: z.number(), failed: z.number() }),
});

/** Sealing for an address, when the brain has a key to seal with. */
export interface AddressSealer {
  seal(plaintext: string): string;
  open(stored: string): string;
  isSealed(stored: string): boolean;
}

export interface SubscriptionDeps {
  readonly subscriptions: Kept<Subscription>;
  readonly snapshots: Kept<Snapshot>;
  readonly sealer: AddressSealer | undefined;
  readonly fetchCalendar: FetchCalendar;
  now(): Date;
}

/** The calendars the brain follows, and what each held when last read. */
export interface Subscriptions {
  subscribe(
    input: z.output<SubscribeInput>,
  ): Promise<z.output<SubscribeOutput>>;
  unsubscribe(id: string): Promise<{ unsubscribed: boolean }>;
  /** Read every followed calendar again; a failure keeps its last events. */
  refresh(): Promise<{ read: number; failed: number }>;
  sources(): Promise<CalendarSource[]>;
}

const RESERVED_IDS = new Set(["brain", "google"]);
const FETCH_TIMEOUT_MS = 20_000;
const MAX_CALENDAR_BYTES = 10 * 1024 * 1024;

/** Reads an address as the public internet serves it, never a private host. */
export function publicCalendarFetch(): FetchCalendar {
  const guarded = createSafePublicFetch({
    timeoutMs: FETCH_TIMEOUT_MS,
    maxResponseBytes: MAX_CALENDAR_BYTES,
    maxRedirects: 5,
  });
  return async (url) => {
    const response = await guarded(url, {
      headers: { accept: "text/calendar, text/plain;q=0.8, */*;q=0.5" },
    });
    if (!response.ok) {
      throw new Error(`${response.status} ${response.statusText}`.trim());
    }
    return response.text();
  };
}

function refuse(publicMessage: string): never {
  throw new SdkError("invalid_input", { publicMessage });
}

/** The https address a subscribe request names; webcal is https by another name. */
function addressOf(url: string): string {
  const candidate = url.replace(/^webcals?:\/\//i, "https://");
  const parsed = URL.canParse(candidate) ? new URL(candidate) : undefined;
  if (parsed?.protocol !== "https:") {
    return refuse(
      "A calendar address starts with https:// or webcal://. Copy the calendar's iCal address and try again.",
    );
  }
  return parsed.toString();
}

export function subscriptionsOf(deps: SubscriptionDeps): Subscriptions {
  const keep = (address: string): string =>
    deps.sealer ? deps.sealer.seal(address) : address;
  const open = (kept: string): string =>
    deps.sealer?.isSealed(kept) ? deps.sealer.open(kept) : kept;
  const all = async (): Promise<Subscription[]> =>
    (await deps.subscriptions.list({ limit: 1000 })).map(({ value }) => value);

  /** What an address serves now, with why not said without the address. */
  const read = async (address: string): Promise<ReadCalendar> => {
    const text = await deps.fetchCalendar(address).catch((error: unknown) => {
      throw new Error(
        `The calendar could not be read: ${getErrorMessage(error).replaceAll(address, "its address")}`,
      );
    });
    return fromICalendar(text);
  };
  // An address is read outside it; what is followed and its snapshot change in it.
  const changes = new SerialQueue();
  /** Keep how a read ended, unless the calendar was left or replaced meanwhile. */
  const keepRead = (
    subscription: Subscription,
    outcome: ReadOutcome,
  ): Promise<void> =>
    changes.run(async () => {
      const { id, address, addedAt } = subscription;
      const followed = await deps.subscriptions.get(id);
      if (followed?.address !== address || followed.addedAt !== addedAt) return;
      const last = await deps.snapshots.get(id);
      await deps.snapshots.set(id, nextSnapshot(last, outcome, deps.now()));
    });

  return {
    subscribe: async (input): ReturnType<Subscriptions["subscribe"]> => {
      const address = addressOf(input.url);
      const existing = await all();
      const same = existing.find((kept) => open(kept.address) === address);
      if (same) refuse(`That calendar is already followed, as ${same.name}.`);
      const calendar = await read(address).catch((error: unknown) =>
        refuse(getErrorMessage(error)),
      );
      const name = input.name ?? calendar.name ?? new URL(address).host;
      const id = slugify(name) || "calendar";
      return changes.run(async () => {
        if (RESERVED_IDS.has(id) || (await deps.subscriptions.get(id))) {
          refuse(
            `A calendar named ${name} is already there: pass another name.`,
          );
        }
        const snapshot = nextSnapshot(
          null,
          {
            step: "fetch",
            entries: calendar.entries,
            unread: calendar.unread,
          },
          deps.now(),
        );
        await deps.snapshots.set(id, snapshot);
        await deps.subscriptions.set(id, {
          id,
          name,
          address: keep(address),
          addedAt: deps.now().toISOString(),
        });
        return { id, name, events: snapshot.entries.length };
      });
    },
    unsubscribe: (id) =>
      changes.run(async (): ReturnType<Subscriptions["unsubscribe"]> => {
        const unsubscribed = await deps.subscriptions.delete(id);
        if (!unsubscribed) refuse(`No followed calendar has the id ${id}.`);
        await deps.snapshots.delete(id);
        return { unsubscribed };
      }),
    refresh: async (): ReturnType<Subscriptions["refresh"]> => {
      const results = await Promise.all(
        (await all()).map(async (subscription) => {
          try {
            const { entries, unread } = await read(open(subscription.address));
            await keepRead(subscription, { step: "fetch", entries, unread });
            return true;
          } catch (error) {
            await keepRead(subscription, {
              step: "fail",
              error: getErrorMessage(error),
            });
            return false;
          }
        }),
      );
      const succeeded = results.filter(Boolean).length;
      return { read: succeeded, failed: results.length - succeeded };
    },
    sources: async () =>
      Promise.all(
        (await all()).map(async ({ id, name }): Promise<CalendarSource> => {
          const snapshot = await deps.snapshots.get(id);
          return {
            id,
            name,
            kind: "subscribed",
            entries: (snapshot?.entries ?? []).map(fromStoredEntry),
            unread: snapshot?.unread,
            error: snapshot?.error,
            checkedAt: snapshot?.checkedAt,
          };
        }),
      ),
  };
}
