import {
  beforePublishing,
  publishCallError,
  type PublishResult,
} from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import type {
  NewsletterDeliveryProvider,
  NewsletterSubscriber,
  NewsletterSubscriberList,
  NewsletterSubscriberListInput,
  NewsletterSubscribeInput,
  SignupConfirmation,
} from "../contracts";
import { renderNewsletterEmail } from "../email-renderer";
import {
  ResendApiError,
  ResendNewsletterClient,
  type ResendClientConfig,
  type ResendClientDeps,
} from "./resend-client";
import { readSubject } from "../publish-handler";

/** Resend's placeholder for a reader's unsubscribe link in a broadcast. */
const RESEND_UNSUBSCRIBE_URL = "{{{RESEND_UNSUBSCRIBE_URL}}}";

/** Newsletter provider adapter backed by Resend Broadcasts and Segments. */
export class ResendNewsletterProvider implements NewsletterDeliveryProvider {
  readonly name = "resend";
  private readonly client: ResendNewsletterClient;

  constructor(
    config: ResendClientConfig,
    logger: Logger,
    deps: ResendClientDeps = {},
  ) {
    this.client = new ResendNewsletterClient(config, logger, deps);
  }

  async publish(
    content: string,
    metadata: Record<string, unknown>,
  ): Promise<PublishResult> {
    const issue = await beforePublishing(() => {
      const subject = readSubject(metadata);
      const previewText = readOptionalString(metadata, "previewText");
      const rendered = renderNewsletterEmail({
        subject,
        content,
        // Resend fills it with each reader's own link, and handles the opt-out.
        unsubscribeUrl: RESEND_UNSUBSCRIBE_URL,
        ...(previewText ? { previewText } : {}),
      });
      return {
        subject,
        html: rendered.html,
        text: rendered.text,
        ...(previewText ? { previewText } : {}),
      };
    });
    const broadcast = await this.client
      .createBroadcast(issue)
      .catch((error: unknown) => {
        throw publishCallError(
          error,
          error instanceof ResendApiError ? error.status : undefined,
        );
      });
    return { id: broadcast.id };
  }

  /** Resend adds a contact as told and mails nobody: the brain confirms. */
  async signupConfirmation(): Promise<SignupConfirmation> {
    return "brain";
  }

  async createSubscriber(
    input: NewsletterSubscribeInput,
  ): Promise<NewsletterSubscriber> {
    if (input.tags && input.tags.length > 0) {
      throw new Error(
        "Subscriber tags are not supported by the Resend provider",
      );
    }
    const result = await this.client.subscribe({
      email: input.email,
      ...(input.name ? { name: input.name } : {}),
    });
    return {
      id: result.contact.id,
      email: result.contact.email,
      status: result.alreadySubscribed ? "already_subscribed" : "regular",
    };
  }

  async isSubscribed(email: string): Promise<boolean> {
    return this.client.isSubscribed(email);
  }

  async unsubscribe(email: string): Promise<void> {
    await this.client.unsubscribe(email);
  }

  async listSubscribers(
    input?: NewsletterSubscriberListInput,
  ): Promise<NewsletterSubscriberList> {
    if (input?.type === "unactivated") {
      return { subscribers: [], count: 0 };
    }
    const result = await this.client.listContacts({
      ...(input?.limit ? { limit: input.limit } : {}),
    });
    const subscribers = result.contacts
      .map<NewsletterSubscriber>((contact) => ({
        id: contact.id,
        email: contact.email,
        status: contact.unsubscribed ? "unsubscribed" : "regular",
      }))
      .filter((subscriber) => !input?.type || subscriber.status === input.type);
    return { subscribers, count: subscribers.length };
  }

  async validateCredentials(): Promise<boolean> {
    return this.client.validateCredentials();
  }
}

function readOptionalString(
  metadata: Record<string, unknown>,
  field: string,
): string | undefined {
  const value = metadata[field];
  return typeof value === "string" && value.trim().length > 0
    ? value
    : undefined;
}
