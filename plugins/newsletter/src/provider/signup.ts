import { randomBytes } from "node:crypto";
import { notificationsSendContract } from "@brains/contracts";
import { newsletterConfirmedContract } from "@brains/contracts/newsletter-subscribers";
import type {
  IRuntimeStateStore,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { sha256Hex } from "@brains/utils/hash";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import type {
  NewsletterDeliveryProvider,
  NewsletterSubscribeInput,
} from "./contracts";
import { confirmationMail } from "./confirmation-mail";

/** Where the link in the confirmation mail leads. */
export const CONFIRM_PATH = "/subscribe/confirm";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const LINK_LIFE_MS = DAY;
/** How many confirmation mails one address gets in a day (no flooding an
 * inbox), and the brain as a whole sends in an hour. */
const MAILS_PER_ADDRESS_PER_DAY = 3;
const MAILS_PER_HOUR = 100;

/** What the operator is told while sign-ups cannot be confirmed. */
export const SIGNUP_NEEDS_MAIL =
  "Newsletter sign-up is off: this provider sends no confirmation of its own, so the brain mails one, and it cannot send email yet. Set up outgoing email (the email interface, or Studio → Settings → Connections → Outgoing email) and the brain's domain, then rebuild the site.";

const linkSchema = z.object({
  /** The address's hash, to find its other links by. */
  person: z.string(),
  email: z.string(),
  name: z.string().optional(),
  expiresAt: z.number(),
});
type Link = z.output<typeof linkSchema>;

type LinkState = "mailed" | "confirmed" | "expired";

/**
 * A mailed link works once and for a day. Only a mailed one is stored:
 * confirming deletes it, which one request alone can do, and one that
 * expired is swept.
 */
export const signupLinkMachine: StateMachine<
  LinkState,
  "confirm" | "refuse" | "expire"
> = defineStateMachine({
  name: "newsletter sign-up link",
  initial: ["mailed"],
  states: ["mailed", "confirmed", "expired"],
  steps: {
    confirm: { from: ["mailed"], to: "confirmed" },
    /** The provider did not take the sign-up: the reader can try again. */
    refuse: { from: ["confirmed"], to: "mailed" },
    expire: { from: ["mailed"], to: "expired" },
  },
});

/** Where a link is; one that is gone was used or swept, and works no more. */
function linkState(link: Link | null, now: number): LinkState {
  if (!link) return "confirmed";
  return link.expiresAt > now ? "mailed" : "expired";
}

const countSchema = z.object({
  revision: z.number().int(),
  endsAt: z.number(),
  used: z.number().int(),
});
type Count = z.output<typeof countSchema>;

/** The runtime a sign-up needs: its state, the brain's mail and its address. */
export type SignupRuntime = Pick<
  ServiceRuntime,
  | "classRuntimeState"
  | "deliveryProvider"
  | "messaging"
  | "identity"
  | "logger"
  | "siteUrl"
  | "localSiteUrl"
  | "preferLocalUrls"
>;

/** A sign-up taken: on the provider's hands, or waiting for the mailed link. */
export type SignupResult = "done" | "confirming";

const personKey = (email: string): string =>
  sha256Hex(email.trim().toLowerCase());

/**
 * Sign-ups nobody verified, from whichever door: the site's form, or another
 * plugin's. A provider that mails its own confirmation gets them at once. For
 * one that does not (Resend), the brain mails a link and changes nothing at
 * the provider until it is confirmed; the asker is answered alike whether the
 * address is new, subscribed or unsubscribed. Links are stored hashed, work
 * once and for a day. Addresses are never logged.
 */
export class NewsletterSignups {
  private readonly runtime: SignupRuntime;
  private readonly provider: NewsletterDeliveryProvider;
  private readonly links: IRuntimeStateStore<Link>;
  private readonly counts: IRuntimeStateStore<Count>;

  constructor(runtime: SignupRuntime, provider: NewsletterDeliveryProvider) {
    this.runtime = runtime;
    this.provider = provider;
    this.links = runtime.classRuntimeState.scoped({
      namespace: "newsletter.signup.links",
      schema: linkSchema,
    });
    this.counts = runtime.classRuntimeState.scoped({
      namespace: "newsletter.signup.mails",
      schema: countSchema,
    });
  }

  /** Whether a sign-up can be taken: the brain can confirm it, or need not. */
  async available(): Promise<boolean> {
    if ((await this.provider.signupConfirmation()) !== "brain") return true;
    const mail = this.runtime.deliveryProvider("email");
    return (
      this.origin() !== undefined &&
      mail !== undefined &&
      (await mail.isAvailable())
    );
  }

  /**
   * Take a sign-up another plugin passes on. A reader who is on the list
   * already is asked nothing: the plugin hears so, and shows it to no one, as
   * anybody can type an address. One the provider cannot tell of is mailed a
   * link, as anyone.
   */
  async passedOn(input: NewsletterSubscribeInput): Promise<SignupResult> {
    const onList =
      (await this.provider.signupConfirmation()) === "brain" &&
      (await this.provider.isSubscribed?.(input.email).catch(() => false));
    return onList ? "done" : this.request(input);
  }

  /** Take one sign-up. Throws when it could not be taken. */
  async request(input: NewsletterSubscribeInput): Promise<SignupResult> {
    if ((await this.provider.signupConfirmation()) !== "brain") {
      return this.handOver(input);
    }
    const origin = this.origin();
    if (!origin || !(await this.available())) {
      this.runtime.logger.warn(SIGNUP_NEEDS_MAIL);
      throw new Error("Newsletter sign-up cannot be confirmed");
    }
    await this.sweep();
    const person = personKey(input.email);
    // An address with its day's mails has the link already: answered as ever.
    if (!(await this.take(person, MAILS_PER_ADDRESS_PER_DAY, DAY)))
      return "confirming";
    if (!(await this.take("brain", MAILS_PER_HOUR, HOUR))) {
      await this.giveBack(person);
      this.runtime.logger.warn(
        "Newsletter sign-up refused: the hour's confirmation mails are used",
      );
      throw new Error("Newsletter sign-up is over its limit");
    }
    const token = randomBytes(24).toString("base64url");
    const key = sha256Hex(token);
    await this.links.set(key, {
      person,
      email: input.email.trim(),
      ...(input.name ? { name: input.name } : {}),
      expiresAt: Date.now() + LINK_LIFE_MS,
    });
    if (
      !(await this.mail(input.email, `${origin}${CONFIRM_PATH}?t=${token}`))
    ) {
      await this.links.delete(key);
      await this.giveBack(person);
      throw new Error("Newsletter confirmation was not sent");
    }
    return "confirming";
  }

  /** Have the provider take a sign-up. It mails an address that still has to
   * confirm each time, so an address with its day's sign-ups is only answered. */
  private async handOver(input: NewsletterSubscribeInput): Promise<"done"> {
    await this.sweep();
    const person = personKey(input.email);
    if (!(await this.take(person, MAILS_PER_ADDRESS_PER_DAY, DAY)))
      return "done";
    try {
      await this.provider.createSubscriber(input);
    } catch (error) {
      await this.giveBack(person);
      throw error;
    }
    return "done";
  }

  /** Whether a link still works, without using it. */
  async pending(token: string): Promise<boolean> {
    const link = token ? await this.links.get(sha256Hex(token)) : null;
    return signupLinkMachine.can(linkState(link, Date.now()), "confirm");
  }

  /** Use a mailed link: the address is subscribed, once. A provider that
   * fails leaves the link good, so the reader can try again. */
  async confirm(token: string): Promise<"confirmed" | "expired" | "failed"> {
    const key = sha256Hex(token);
    const link = token ? await this.links.get(key) : null;
    if (!link || !signupLinkMachine.can(linkState(link, Date.now()), "confirm"))
      return "expired";
    // Single use: whoever deletes it first has it.
    if (!(await this.links.delete(key))) return "expired";
    try {
      await this.provider.createSubscriber({
        email: link.email,
        ...(link.name ? { name: link.name } : {}),
      });
    } catch {
      // The provider's error may quote the address: it stays unlogged.
      this.runtime.logger.warn("Newsletter confirmation refused", {
        provider: this.provider.name,
      });
      await this.links.set(key, link);
      return "failed";
    }
    const others = await this.links.list();
    await Promise.all(
      others
        .filter(({ value }) => value.person === link.person)
        .map(({ key: other }) => this.links.delete(other)),
    );
    await this.tellConfirmed(link.email);
    return "confirmed";
  }

  /** Tell the plugins that asked for a reader that they are on the list now. */
  private async tellConfirmed(email: string): Promise<void> {
    try {
      await this.runtime.messaging.command(newsletterConfirmedContract, {
        email,
      });
    } catch {
      // The reader is subscribed whether anyone hears of it or not, and an
      // error may quote the address: it stays unlogged.
      this.runtime.logger.warn("Newsletter confirmation was not passed on");
    }
  }

  /** The brain's configured address: a request's Host is never mailed. */
  private origin(): string | undefined {
    const { preferLocalUrls, localSiteUrl, siteUrl } = this.runtime;
    const configured =
      (preferLocalUrls ? localSiteUrl : siteUrl) ?? localSiteUrl ?? siteUrl;
    return configured ? new URL(configured).origin : undefined;
  }

  private async mail(email: string, link: string): Promise<boolean> {
    const mail = confirmationMail(
      link,
      this.runtime.identity.getProfile().name,
    );
    try {
      const sent = await this.runtime.messaging.request(
        notificationsSendContract,
        {
          recipient: { type: "email", address: email.trim() },
          ...mail,
          sensitivity: "secret",
        },
      );
      return sent.status === "answered" && sent.data.status === "sent";
    } catch {
      // A transport's error may quote the address: it stays unlogged.
      this.runtime.logger.warn("Newsletter confirmation mail failed");
      return false;
    }
  }

  /** Count one mail against `key`'s window, if it has room. */
  private async take(
    key: string,
    limit: number,
    windowMs: number,
    attempts = 8,
  ): Promise<boolean> {
    if (attempts === 0) return false;
    const now = Date.now();
    const current = await this.counts.get(key);
    const open = current !== null && current.endsAt > now;
    const used = open ? current.used : 0;
    if (used >= limit) return false;
    const next: Count = {
      revision: (current?.revision ?? 0) + 1,
      endsAt: open ? current.endsAt : now + windowMs,
      used: used + 1,
    };
    const written = current
      ? await this.counts.compareAndSet(key, current, next)
      : await this.counts.setIfNotExists(key, next);
    return written || this.take(key, limit, windowMs, attempts - 1);
  }

  /** Give back a mail that was counted and not sent. */
  private async giveBack(key: string, attempts = 8): Promise<void> {
    const current = await this.counts.get(key);
    if (!current || current.used === 0 || attempts === 0) return;
    const written = await this.counts.compareAndSet(key, current, {
      ...current,
      revision: current.revision + 1,
      used: current.used - 1,
    });
    if (!written) await this.giveBack(key, attempts - 1);
  }

  /** Forget links and counts that are over, and the addresses with them. */
  private async sweep(): Promise<void> {
    const now = Date.now();
    const [links, counts] = await Promise.all([
      this.links.list(),
      this.counts.list(),
    ]);
    await Promise.all([
      ...links
        .filter(({ value }) => linkState(value, now) === "expired")
        .map(({ key }) => this.links.delete(key)),
      ...counts
        .filter(({ value }) => value.endsAt <= now)
        .map(({ key }) => this.counts.delete(key)),
    ]);
  }
}
