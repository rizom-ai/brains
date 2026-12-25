import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import type {
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { LINK_LIMITS, personKey, type AccessRuntime } from "./access";
import { PASTE_PAGE_PATH } from "./state";
import { HourlyCount, answer, visitorNetwork } from "./visitors";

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
    confirming: "confirming";
    added: "added";
  }>;
}>;

const entrySchema: EntrySchema = z.object({
  revision: z.number().int(),
  email: z.string(),
  joinedAt: z.string(),
  consent: z.object({ at: z.string(), notice: z.string() }),
  /** Whether the newsletter has the address: it waits for a newsletter, was
   * asked by mail to confirm, or was handed over. */
  list: z.enum(["pending", "confirming", "added"]),
});
type Entry = z.output<typeof entrySchema>;

/** An entry on the list, as the owner reads it. */
export type WaitlistEntry = Omit<Entry, "revision">;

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
  const count = (list: Entry["list"]): number =>
    entries.filter(({ value }) => value.list === list).length;
  return {
    waiting: entries.length,
    onNewsletter: count("added"),
    confirming: count("confirming"),
    pending: count("pending"),
  };
}

/** When each on the list joined, and nothing else about them: read only. */
export async function waitlistJoins(
  state: Pick<IRuntimeStateNamespace, "scoped">,
): Promise<string[]> {
  return (await waitlistStore(state).list()).map(({ value }) => value.joinedAt);
}

/** What the list takes: state, and the newsletter's list to add to. */
export type WaitlistRuntime = Pick<AccessRuntime, "state" | "changeList">;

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

  constructor(runtime: WaitlistRuntime, now: () => number = Date.now) {
    this.runtime = runtime;
    this.now = now;
    const state: Pick<IRuntimeStateNamespace, "scoped"> = runtime.state;
    this.entries = waitlistStore(state);
    this.networks = new HourlyCount(
      state,
      "paperstage-waitlist-asks",
      { perAskerPerHour: WAITLIST_LIMITS.perAskerPerHour },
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
   * An address already on the list gets the same answer as a new one.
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
    if (
      (await this.networks.count(network)) !== "allowed" ||
      (await this.addresses.count(person)) !== "allowed" ||
      (await this.brain.count("brain")) !== "allowed"
    )
      return answer(429, { error: "rate-limited" });
    const at = new Date(this.now()).toISOString();
    await this.entries.setIfNotExists(person, {
      revision: 1,
      email: email.data,
      joinedAt: at,
      consent: { at, notice: WAITLIST_NOTICE.version },
      list: "pending",
    });
    // One asked before may have lost its mail: asking again sends another.
    await this.syncOne(person, ["pending", "confirming"]);
    return answer(200, { status: "joined" });
  }

  /** An address's entry, if it is on the list. */
  async entryOf(email: string): Promise<WaitlistEntry | undefined> {
    const entry = await this.entries.get(personKey(email));
    if (!entry) return undefined;
    const { revision: _revision, ...kept } = entry;
    return kept;
  }

  /** How many wait for the paid plan, and how many the newsletter has. */
  count(): Promise<WaitlistCount> {
    return countWaitlist(this.runtime.state);
  }

  /** Make the newsletter sign-ups that waited; how many were made. */
  async syncList(): Promise<number> {
    const entries = await this.entries.list();
    const results = await Promise.all(
      entries
        .filter(({ value }) => value.list === "pending")
        .map(({ key }) => this.syncOne(key)),
    );
    return results.filter(Boolean).length;
  }

  /** One entry's waiting sign-up, made if the newsletter is there. */
  private async syncOne(
    person: string,
    from: readonly Entry["list"][] = ["pending"],
  ): Promise<boolean> {
    const current = await this.entries.get(person);
    if (!current || !from.includes(current.list)) return false;
    const result = await this.runtime
      .changeList({ action: "subscribe", email: current.email })
      .catch(() => "failed" as const);
    if (result !== "done" && result !== "confirming") return false;
    return this.entries.compareAndSet(person, current, {
      ...current,
      revision: current.revision + 1,
      list: result === "done" ? "added" : "confirming",
    });
  }
}
