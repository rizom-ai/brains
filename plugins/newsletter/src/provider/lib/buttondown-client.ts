import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { withoutAddress } from "@brains/utils/without-address";

export interface ButtondownConfig {
  apiKey: string;
  doubleOptIn: boolean;
}

/**
 * What the client needs from a response: the status check and the JSON body.
 * A real Response satisfies this, and so does a test's bare object.
 */
export type ButtondownFetch = (
  url: string,
  init: RequestInit,
) => Promise<Pick<Response, "ok" | "status" | "json">>;

/**
 * Runtime collaborators that are not configuration. Production leaves fetch
 * unset and the client uses the global; a test hands in a fake and reads the
 * requests off it instead of reassigning globalThis.fetch.
 */
export interface ButtondownClientDeps {
  fetch?: ButtondownFetch | undefined;
}

/**
 * Buttondown API base URL
 */
const BUTTONDOWN_API_URL = "https://api.buttondown.email/v1";

/**
 * The API version every request asks for. Without it the version is the one
 * the key was made with, and they differ: in field names, and in whether an
 * issue may be sent without an extra header (2026-04-01 and later refuse).
 */
const BUTTONDOWN_API_VERSION = "2026-01-01";

/**
 * A subscriber's status, in Buttondown's own word. It has many ("premium",
 * "gifted", "churning", "undeliverable") and can add more, so any is taken.
 * "already_subscribed" is a local status: a new address it already had.
 */
export type SubscriberType = string;

/**
 * Input for creating a subscriber
 */
export interface CreateSubscriberInput {
  email: string;
  name?: string;
  tags?: string[];
}

/**
 * An email's status, in Buttondown's own word. It has many ("in_flight",
 * "throttled", "paused") and can add more, so any is taken: an issue it took
 * may not read as refused over a word.
 */
export type EmailStatus = string;

/**
 * Input for creating an email
 */
export interface CreateEmailInput {
  subject: string;
  body: string;
  status?: EmailStatus;
  publish_date?: string;
  /**
   * The issue's own name. Buttondown answers a second request with the same
   * one as it did the first, and keeps it with the email to find it by.
   */
  key?: string | undefined;
}

/** Where an email keeps the name its issue was sent under. */
const ISSUE_KEY = "brain_publication";

/**
 * Paginated list response
 */
export interface ListResponse<T> {
  results: T[];
  count: number;
}

/**
 * Buttondown subscriber
 */
const subscriberSchema: z.ZodObject<
  {
    id: z.ZodString;
    email: z.ZodString;
    subscriber_type: z.ZodString;
    metadata: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  },
  z.core.$loose
> = z.looseObject({
  id: z.string(),
  email: z.string(),
  subscriber_type: z.string(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type Subscriber = z.output<typeof subscriberSchema>;

/**
 * A subscriber as Buttondown sends one. API versions since 2024-08-01 name
 * the address `email_address` and the status `type`; both are read.
 */
const wireSubscriberSchema = z
  .looseObject({
    email: z.string().optional(),
    email_address: z.string().optional(),
    subscriber_type: z.string().optional(),
    type: z.string().optional(),
  })
  .transform((sent) => ({
    ...sent,
    email: sent.email_address ?? sent.email,
    subscriber_type: sent.type ?? sent.subscriber_type,
  }));

const readSubscriber = (payload: unknown): Subscriber =>
  subscriberSchema.parse(wireSubscriberSchema.parse(payload));

/** What Buttondown calls a new address it already has. */
const DUPLICATE_CODES: ReadonlySet<string | undefined> = new Set([
  "email_already_exists",
  "subscriber_already_exists",
]);

/**
 * Buttondown email. `publish_date` is null on one with no date set.
 */
const buttondownEmailSchema: z.ZodObject<
  {
    id: z.ZodString;
    subject: z.ZodString;
    body: z.ZodOptional<z.ZodString>;
    status: z.ZodString;
    publish_date: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    metadata: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  },
  z.core.$loose
> = z.looseObject({
  id: z.string(),
  subject: z.string(),
  body: z.string().optional(),
  status: z.string(),
  publish_date: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type ButtondownEmail = z.output<typeof buttondownEmailSchema>;

const emailPageSchema = z.looseObject({
  results: z.array(buttondownEmailSchema),
  next: z.string().nullish(),
});

const listSubscribersResponseSchema = z.looseObject({
  results: z.array(z.unknown().transform(readSubscriber)),
  count: z.number(),
});

const buttondownErrorSchema = z.looseObject({
  detail: z.string().optional(),
  message: z.string().optional(),
  code: z.string().optional(),
});

/**
 * Error thrown for failed Buttondown API requests, preserving the structured
 * error code from the response body (e.g. "email_already_exists")
 */
export class ButtondownApiError extends Error {
  public readonly status: number;
  public readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ButtondownApiError";
    this.status = status;
    this.code = code;
  }
}

/**
 * Buttondown API client
 *
 * Handles subscriber management and email sending through the Buttondown API.
 *
 * @see https://api.buttondown.email/v1/docs
 */
export class ButtondownClient {
  private config: ButtondownConfig;
  private logger: Logger;
  private fetchFn: ButtondownFetch | undefined;
  constructor(
    config: ButtondownConfig,
    logger: Logger,
    deps: ButtondownClientDeps = {},
  ) {
    this.config = config;
    this.logger = logger;
    this.fetchFn = deps.fetch;
  }

  /**
   * Make an authenticated request to the Buttondown API
   */
  private async request(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<unknown> {
    const url = `${BUTTONDOWN_API_URL}${endpoint}`;

    this.logger.debug("Buttondown API request", {
      endpoint: withoutAddress(endpoint),
      method: options.method ?? "GET",
    });

    const response = await (this.fetchFn ?? fetch)(url, {
      ...options,
      headers: {
        Authorization: `Token ${this.config.apiKey}`,
        "Content-Type": "application/json",
        "X-API-Version": BUTTONDOWN_API_VERSION,
        ...options.headers,
      },
    });

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => ({}));
      const error = buttondownErrorSchema.safeParse(errorPayload);
      const message = error.success
        ? (error.data.detail ?? error.data.message ?? `HTTP ${response.status}`)
        : `HTTP ${response.status}`;
      const code = error.success ? error.data.code : undefined;
      this.logger.error("Buttondown API error", {
        endpoint: withoutAddress(endpoint),
        status: response.status,
        code,
        error: withoutAddress(message),
      });
      throw new ButtondownApiError(
        `Buttondown API error: ${message}`,
        response.status,
        code,
      );
    }

    return response.json();
  }

  /**
   * Create a new subscriber
   * Returns subscriber with subscriber_type "already_subscribed" if they
   * exist, and one who unsubscribed or never confirmed as pending, asked by
   * Buttondown to confirm
   */
  async createSubscriber(input: CreateSubscriberInput): Promise<Subscriber> {
    const body: {
      email_address: string;
      type: string;
      metadata?: { name: string };
      tags?: string[];
    } = {
      email_address: input.email,
      type: this.config.doubleOptIn ? "unactivated" : "regular",
    };

    if (input.name) {
      body.metadata = { name: input.name };
    }

    if (input.tags && input.tags.length > 0) {
      body.tags = input.tags;
    }

    this.logger.info("Creating subscriber");

    try {
      return readSubscriber(
        await this.request("/subscribers", {
          method: "POST",
          body: JSON.stringify(body),
        }),
      );
    } catch (error) {
      // Duplicate email - look up the existing subscriber and flag it
      if (
        error instanceof ButtondownApiError &&
        DUPLICATE_CODES.has(error.code)
      ) {
        this.logger.info("Subscriber already exists");
        const existing = wireSubscriberSchema.parse(
          await this.request(`/subscribers/${encodeURIComponent(input.email)}`),
        );
        const pending =
          existing.subscriber_type === "unactivated"
            ? await this.remindToConfirm(input.email)
            : existing.subscriber_type === "unsubscribed" &&
              (await this.askToConfirm(input.email));
        return subscriberSchema.parse({
          ...existing,
          subscriber_type: pending ? "unactivated" : "already_subscribed",
        });
      }
      throw error;
    }
  }

  /**
   * Have Buttondown mail an unsubscribed address its confirmation. It is
   * pending until the link is followed, also where new addresses need no
   * confirmation: whoever asked may not be who unsubscribed. False when
   * another sign-up just before this one already had it asked.
   */
  private async askToConfirm(email: string): Promise<boolean> {
    this.logger.info("Asking an unsubscribed address to confirm");
    try {
      await this.request(`/subscribers/${encodeURIComponent(email)}`, {
        method: "PATCH",
        body: JSON.stringify({ type: "unactivated" }),
      });
      return true;
    } catch (error) {
      if (
        error instanceof ButtondownApiError &&
        error.code === "subscriber_type_invalid"
      )
        return false;
      throw error;
    }
  }

  /** Have Buttondown mail an address that never confirmed once more. */
  private async remindToConfirm(email: string): Promise<true> {
    this.logger.info("Reminding a pending address to confirm");
    await this.request(
      `/subscribers/${encodeURIComponent(email)}/send-reminder`,
      { method: "POST" },
    );
    return true;
  }

  /**
   * Get a subscriber by email address
   */
  async getSubscriberByEmail(email: string): Promise<Subscriber> {
    return readSubscriber(
      await this.request(`/subscribers/${encodeURIComponent(email)}`),
    );
  }

  /**
   * Unsubscribe a subscriber by email. The address stays on record as
   * unsubscribed: DELETE would, since API version 2024-09-30, erase it and
   * with it that it unsubscribed. Buttondown ends a paid subscription too.
   *
   * Only who gets the newsletter can be unsubscribed. For one who already is,
   * there is nothing to do; any other status is reported, and left.
   */
  async unsubscribe(email: string): Promise<void> {
    this.logger.info("Unsubscribing");

    try {
      await this.request(`/subscribers/${encodeURIComponent(email)}`, {
        method: "PATCH",
        body: JSON.stringify({ type: "unsubscribed" }),
      });
    } catch (error) {
      if (
        !(error instanceof ButtondownApiError) ||
        error.code !== "subscriber_type_invalid"
      )
        throw error;
      const { subscriber_type: status } =
        await this.getSubscriberByEmail(email);
      if (status === "unsubscribed") return;
      throw new ButtondownApiError(
        `Not changed: this address has the status "${status}" at Buttondown, which only unsubscribes active subscribers`,
        error.status,
        error.code,
      );
    }
  }

  /**
   * List subscribers with optional filtering
   */
  async listSubscribers(options?: {
    type?: SubscriberType;
    limit?: number;
  }): Promise<ListResponse<Subscriber>> {
    const params = new URLSearchParams();
    if (options?.type) {
      params.set("type", options.type);
    }
    if (options?.limit) {
      params.set("page_size", String(options.limit));
    }

    const query = params.toString();
    const endpoint = query ? `/subscribers?${query}` : "/subscribers";

    return listSubscribersResponseSchema.parse(await this.request(endpoint));
  }

  /**
   * Create an email (draft or send immediately)
   */
  async createEmail(input: CreateEmailInput): Promise<ButtondownEmail> {
    const body: {
      subject: string;
      body: string;
      status: EmailStatus;
      publish_date?: string;
      metadata?: Record<string, string>;
    } = {
      subject: input.subject,
      body: input.body,
      status: input.status ?? "draft",
    };

    if (input.publish_date) {
      body.publish_date = input.publish_date;
    }
    if (input.key) {
      body.metadata = { [ISSUE_KEY]: input.key };
    }

    this.logger.info("Creating email", {
      subject: input.subject,
      status: input.status ?? "draft",
    });

    return buttondownEmailSchema.parse(
      await this.request("/emails", {
        method: "POST",
        body: JSON.stringify(body),
        ...(input.key && { headers: { "X-Idempotency-Key": input.key } }),
      }),
    );
  }

  /** The email an issue was sent as, if any, among those made since a time. */
  async findEmail(
    key: string,
    since: string,
    page = 1,
  ): Promise<ButtondownEmail | undefined> {
    const params = new URLSearchParams({
      // It takes a date, and may leave out that day itself.
      creation_date__start: daysBefore(since, 2),
      ordering: "-creation_date",
      excluded_fields: "body",
      page: String(page),
    });
    const { results, next } = emailPageSchema.parse(
      await this.request(`/emails?${params.toString()}`),
    );
    const found = results.find((email) => email.metadata?.[ISSUE_KEY] === key);
    if (found || !next) return found;
    return this.findEmail(key, since, page + 1);
  }

  /**
   * Get an email by ID
   */
  async getEmail(id: string): Promise<ButtondownEmail> {
    return buttondownEmailSchema.parse(await this.request(`/emails/${id}`));
  }

  /**
   * Validate that the API credentials are working
   */
  async validateCredentials(): Promise<boolean> {
    try {
      await this.request("/subscribers?page_size=1");
      return true;
    } catch {
      return false;
    }
  }
}

/** The date so many days before a time, as YYYY-MM-DD. */
function daysBefore(time: string, days: number): string {
  return new Date(Date.parse(time) - days * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
}
