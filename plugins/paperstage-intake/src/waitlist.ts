import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import type {
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { getErrorMessage } from "@brains/utils/error";
import type { Logger } from "@brains/utils/logger";
import { withoutAddress } from "@brains/utils/without-address";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import {
  LINK_LIMITS,
  personKey,
  type AccessRuntime,
  type ListChangeResult,
} from "./access";
import { PASTE_PAGE_PATH } from "./state";
import { HourlyCount, answer, visitorNetwork } from "./visitors";
import { waitlistMachine, type WaitlistPlace } from "./waitlist-machine";

/** Where the Pricing page asks for the notice (GET) and joins the list (POST). */
export const WAITLIST_PATH: string = `${PASTE_PAGE_PATH}/waitlist`;

/**
 * How many joins one network and one address may make in an hour, as with
 * links. The brain's own hour is larger: a join sends no mail of its own.
 */
export const WAITLIST_LIMITS: {
  readonly perAskerPerHour: number;
  readonly perAddressPerHour: number;
  readonly brainPerHour: number;
} = {
  perAskerPerHour: LINK_LIMITS.perAskerPerHour,
  perAddressPerHour: LINK_LIMITS.perAddressPerHour,
  brainPerHour: 600,
};

/**
 * What a visitor is told under the field when they join, kept with their
 * entry as the evidence of their consent. A new wording gets a new version.
 */
export const WAITLIST_NOTICE: {
  readonly version: string;
  readonly text: string;
} = {
  version: "paid-waitlist-1",
  text: "You'll get one email when the paid plan opens, and occasional Paperstage news. Every email has a link to unsubscribe.",
};

type EntrySchema = z.ZodObject<{
  revision: z.ZodNumber;
  email: z.ZodString;
  joinedAt: z.ZodString;
  consent: z.ZodObject<{ at: z.ZodString; notice: z.ZodString }>;
  list: z.ZodEnum<{
    pending: "pending";
    asking: "asking";
    confirming: "confirming";
    added: "added";
  }>;
  askedAt: z.ZodOptional<z.ZodNumber>;
}>;

const entrySchema: EntrySchema = z.object({
  revision: z.number().int(),
  email: z.string(),
  joinedAt: z.string(),
  consent: z.object({ at: z.string(), notice: z.string() }),
  /** Where the address is with the newsletter: it waits for one, is being
   * passed on to it, was asked by mail to confirm, or is on it. */
  list: z.enum(["pending", "asking", "confirming", "added"]),
  /** When the newsletter was last asked to take it. */
  askedAt: z.number().optional(),
});
type Entry = z.output<typeof entrySchema>;

/** An entry on the list, as the owner reads it. */
export type WaitlistEntry = Omit<Entry, "revision" | "askedAt">;

/** After this, whoever was asking the newsletter has stopped: it takes
 * seconds, and the mail with it. */
const ASK_LIFE_MS = 600_000;

/** What the newsletter's answer does with an entry. */
const STEP_AFTER = {
  done: "add",
  confirming: "mailed",
  failed: "unsent",
  unavailable: "unsent",
} as const satisfies Record<ListChangeResult, string>;

/** How many wait, and of them how many the newsletter has, how many were
 * asked to confirm by mail, and how many wait for a newsletter. */
export interface WaitlistCount {
  waiting: number;
  onNewsletter: number;
  confirming: number;
  pending: number;
}

/** The list as kept: one entry per address, under its hash. */
function waitlistStore(
  state: Pick<IRuntimeStateNamespace, "scoped">,
): IRuntimeStateStore<Entry> {
  return state.scoped({
    namespace: "paperstage-paid-waitlist",
    schema: entrySchema,
  });
}

/** How many wait for the paid plan, and how many the newsletter has: read only. */
export async function countWaitlist(
  state: Pick<IRuntimeStateNamespace, "scoped">,
): Promise<WaitlistCount> {
  const entries = await waitlistStore(state).list();
  const count = (...lists: WaitlistPlace[]): number =>
    entries.filter(({ value }) => lists.includes(value.list)).length;
  return {
    waiting: entries.length,
    onNewsletter: count("added"),
    confirming: count("confirming"),
    pending: count("pending", "asking"),
  };
}

/** When each on the list joined, and nothing else about them: read only. */
export async function waitlistJoins(
  state: Pick<IRuntimeStateNamespace, "scoped">,
): Promise<string[]> {
  return (await waitlistStore(state).list()).map(({ value }) => value.joinedAt);
}

/** What the list takes: state, the newsletter's list to add to, and a log. */
export interface WaitlistRuntime extends Pick<
  AccessRuntime,
  "state" | "changeList"
> {
  readonly logger: Pick<Logger, "error">;
}

/**
 * The paid plan's waitlist. A visitor leaves an address on the Pricing page;
 * the brain keeps it under its hash, with the address itself for the one
 * mail and the notice they consented to, in its runtime state, and signs it
 * up for the newsletter, which has an address nobody verified confirm by mail
 * first. Without a newsletter the sign-up waits, and the maintenance makes it
 * once there is one. Addresses are never logged.
 */
export class PaidWaitlist {
  private readonly runtime: WaitlistRuntime;
  private readonly now: () => number;
  private readonly entries: IRuntimeStateStore<Entry>;
  private readonly networks: HourlyCount;
  private readonly addresses: HourlyCount;
  private readonly brain: HourlyCount;
  /** Sign-ups on their way to the newsletter, their visitors answered. */
  private readonly passing = new Set<Promise<void>>();

  constructor(runtime: WaitlistRuntime, now: () => number = Date.now) {
    this.runtime = runtime;
    this.now = now;
    const state: Pick<IRuntimeStateNamespace, "scoped"> = runtime.state;
    this.entries = waitlistStore(state);
    this.networks = new HourlyCount(
      state,
      "paperstage-waitlist-asks",
      {
        perAskerPerHour: WAITLIST_LIMITS.perAskerPerHour,
        togetherPerHour: WAITLIST_LIMITS.brainPerHour,
      },
      now,
    );
    this.addresses = new HourlyCount(
      state,
      "paperstage-waitlist-addresses",
      { perAskerPerHour: WAITLIST_LIMITS.perAddressPerHour },
      now,
    );
    this.brain = new HourlyCount(
      state,
      "paperstage-waitlist-brain",
      { perAskerPerHour: WAITLIST_LIMITS.brainPerHour },
      now,
    );
  }

  /** `POST /paperstage/waitlist`. The GET is the paste page's, as its route holds the prefix. */
  joinRoute(): WebRouteDefinition {
    return {
      path: WAITLIST_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) => this.join(request, transport),
    };
  }

  /** `GET /paperstage/waitlist`: the notice the page shows under the field, and its version. */
  notice(): Response {
    return answer(200, {
      notice: WAITLIST_NOTICE.text,
      version: WAITLIST_NOTICE.version,
    });
  }

  /**
   * `POST /paperstage/waitlist` `{email}`: join, if the hour's limits allow.
   * Every address gets the same answer after the same work: anybody can type
   * one, and may not learn who is on the list or the newsletter, nor from how
   * long it takes.
   */
  async join(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, WAITLIST_PATH);
    if (network instanceof Response) return network;
    const body: unknown = await request.json().catch(() => null);
    const asked = z.object({ email: z.string() }).safeParse(body);
    const email = z
      .email()
      .max(254)
      .safeParse(asked.success ? asked.data.email.trim() : "");
    if (!email.success) return answer(400, { error: "invalid-email" });
    const person = personKey(email.data);
    // Read first: whoever has them mailed meanwhile changes it, and then
    // this ask has no other mail sent.
    const seen = await this.entries.get(person);
    if (
      (await this.networks.count(network)) !== "allowed" ||
      (await this.addresses.count(person)) !== "allowed" ||
      (await this.brain.count("brain")) !== "allowed"
    )
      return answer(429, { error: "rate-limited" });
    const at = new Date(this.now()).toISOString();
    const fresh: Entry = {
      revision: 1,
      email: email.data,
      joinedAt: at,
      consent: { at, notice: WAITLIST_NOTICE.version },
      list: "pending",
    };
    const added = await this.entries.setIfNotExists(person, fresh);
    // One asked before may have lost its mail: asking again sends another.
    // One who confirmed is on the newsletter, and gets none.
    const entry = seen ?? (added ? fresh : undefined);
    if (entry) this.passOn(person, entry);
    return answer(200, { status: "joined" });
  }

  /**
   * A reader confirmed the newsletter: their entry, if they joined the
   * waitlist, is on it now. Someone who did not join is not put on the list.
   */
  async confirmed(email: string, attempts = 8): Promise<void> {
    const person = personKey(email);
    const current = await this.entries.get(person);
    const list = current && waitlistMachine.next(current.list, "confirm");
    if (!current || !list || attempts === 0) return;
    const moved = await this.entries.compareAndSet(person, current, {
      ...current,
      revision: current.revision + 1,
      list,
    });
    if (!moved) await this.confirmed(email, attempts - 1);
  }

  /** An address's entry, if it is on the list. */
  async entryOf(email: string): Promise<WaitlistEntry | undefined> {
    const entry = await this.entries.get(personKey(email));
    if (!entry) return undefined;
    const { revision: _revision, askedAt: _askedAt, ...kept } = entry;
    return kept;
  }

  /** When every sign-up that a visitor left behind is over. */
  async settled(): Promise<void> {
    await Promise.all(this.passing);
  }

  /** How many wait for the paid plan, and how many the newsletter has. */
  count(): Promise<WaitlistCount> {
    return countWaitlist(this.runtime.state);
  }

  /**
   * Have the newsletter take an address once its visitor has their answer,
   * which waits for none of it. The entry is kept already: a sign-up that
   * fails or stops halfway is the maintenance's to make.
   */
  private passOn(person: string, entry: Entry): void {
    const passing = new Promise((resolve) => setTimeout(resolve, 0))
      .then(() => this.signUp(person, entry))
      .then(
        () => undefined,
        (error: unknown) => this.logFailure(error),
      )
      .finally(() => this.passing.delete(passing));
    this.passing.add(passing);
  }

  /** What failed, without an address it may quote. */
  private logFailure(error: unknown): void {
    this.runtime.logger.error(
      "Passing a waitlist entry on to the newsletter failed",
      { error: withoutAddress(getErrorMessage(error)) },
    );
  }

  /** Make the newsletter sign-ups that waited; how many were made. */
  async syncList(): Promise<number> {
    const waiting = (await this.entries.list()).filter(
      ({ value }) => value.list === "pending" || value.list === "asking",
    );
    let made = 0;
    // One after the other: the newsletter's provider takes few at a time.
    for (const { key, value } of waiting)
      if (await this.signUp(key, value)) made += 1;
    return made;
  }

  /**
   * Have the newsletter take an address, from its entry as it was seen:
   * whether it did. Who writes the entry down as being asked for is the one
   * who asks; one that changed since it was seen is another's to ask for.
   */
  private async signUp(person: string, seen: Entry): Promise<boolean> {
    const at = this.now();
    const stopped = at - (seen.askedAt ?? 0) >= ASK_LIFE_MS;
    const list = waitlistMachine.next(
      seen.list,
      seen.list === "asking" && stopped ? "sendOnceMore" : "send",
    );
    if (!list) return false;
    const asking = { ...seen, revision: seen.revision + 1, list, askedAt: at };
    if (!(await this.entries.compareAndSet(person, seen, asking))) return false;
    const result = await this.runtime
      .changeList({ action: "subscribe", email: seen.email })
      .catch((error: unknown) => {
        this.logFailure(error);
        return "failed" as const;
      });
    // Not written over one that confirmed meanwhile, or another's ask.
    const { outcome } = await writeStored(this.entries, person, (current) => {
      const next =
        current.askedAt === at
          ? waitlistMachine.next(current.list, STEP_AFTER[result])
          : undefined;
      return next && { ...current, revision: current.revision + 1, list: next };
    });
    return (
      outcome === "written" && (result === "done" || result === "confirming")
    );
  }
}
