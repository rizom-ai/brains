import {
  beforePublishing,
  publishCallError,
  type PublishAttemptInfo,
  type PublishImageData,
  type PublishLookup,
  type PublishMediaData,
  type PublishResult,
  type PublishVideoData,
} from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import {
  ButtondownApiError,
  ButtondownClient,
  type ButtondownClientDeps,
  type ButtondownConfig,
} from "./lib/buttondown-client";
import type {
  NewsletterDeliveryProvider,
  NewsletterSubscriber,
  NewsletterSubscriberList,
  NewsletterSubscriberListInput,
  NewsletterSubscribeInput,
  SignupConfirmation,
} from "./contracts";
import { renderNewsletterEmail } from "./email-renderer";
import { readSubject } from "./publish-handler";

const BUTTONDOWN_HTML_MODE = "<!-- buttondown-editor-mode: fancy -->";

/** How long an issue may take to show up among the emails. */
const SHOWN_WITHIN_MS = 10 * 60 * 1000;

/** Newsletter provider adapter backed by Buttondown. */
export class ButtondownNewsletterProvider implements NewsletterDeliveryProvider {
  readonly name = "buttondown";
  private readonly client: ButtondownClient;
  private readonly confirmation: SignupConfirmation;

  constructor(
    config: ButtondownConfig,
    logger: Logger,
    deps: ButtondownClientDeps = {},
  ) {
    this.client = new ButtondownClient(config, logger, deps);
    this.confirmation = config.doubleOptIn ? "provider" : "none";
  }

  async publish(
    content: string,
    metadata: Record<string, unknown>,
    _imageData?: PublishImageData | null,
    _documentData?: PublishMediaData[],
    _videoData?: PublishVideoData,
    attempt?: PublishAttemptInfo,
  ): Promise<PublishResult> {
    const issue = await beforePublishing(() => {
      const subject = readSubject(metadata);
      const rendered = renderNewsletterEmail({ subject, content });
      return { subject, body: `${BUTTONDOWN_HTML_MODE}\n${rendered.html}` };
    });
    const email = await this.client
      .createEmail({ ...issue, status: "about_to_send", key: attempt?.key })
      .catch((error: unknown) => {
        throw publishCallError(error, refusal(error));
      });
    return { id: email.id };
  }

  /**
   * By the name it was sent under. A draft was never sent; one that is
   * deleted or ran into an error may have reached some readers. One that is
   * not there did not arrive, unless it was sent only just now.
   */
  async findPublished(attempt: PublishAttemptInfo): Promise<PublishLookup> {
    const email = await this.client.findEmail(
      attempt.key,
      attempt.firstTriedAt,
    );
    if (email?.status === "draft") return { outcome: "not-sent" };
    if (email?.status === "deleted" || email?.status === "errored")
      return { outcome: "unknown" };
    if (email) return { outcome: "sent", result: { id: email.id } };
    return Date.now() - Date.parse(attempt.lastTriedAt) > SHOWN_WITHIN_MS
      ? { outcome: "not-sent" }
      : { outcome: "unknown" };
  }

  /**
   * With double opt-in Buttondown mails a new address its own confirmation.
   * An address that unsubscribed or never confirmed gets one too, whatever
   * that setting, and is on the list once it is followed. Any other it already has stays as it is, and no
   * mail goes out.
   */
  async signupConfirmation(): Promise<SignupConfirmation> {
    return this.confirmation;
  }

  async createSubscriber(
    input: NewsletterSubscribeInput,
  ): Promise<NewsletterSubscriber> {
    const subscriber = await this.client.createSubscriber({
      email: input.email,
      ...(input.name ? { name: input.name } : {}),
      ...(input.tags ? { tags: input.tags } : {}),
    });
    return {
      id: subscriber.id,
      email: subscriber.email,
      status: subscriber.subscriber_type,
    };
  }

  async unsubscribe(email: string): Promise<void> {
    await this.client.unsubscribe(email);
  }

  async listSubscribers(
    input?: NewsletterSubscriberListInput,
  ): Promise<NewsletterSubscriberList> {
    const result = await this.client.listSubscribers({
      ...(input?.type && { type: input.type }),
      ...(input?.limit && { limit: input.limit }),
    });
    return {
      subscribers: result.results.map((subscriber) => ({
        id: subscriber.id,
        email: subscriber.email,
        status: subscriber.subscriber_type,
      })),
      count: result.count,
    };
  }

  async validateCredentials(): Promise<boolean> {
    return this.client.validateCredentials();
  }
}

/** The status an issue was refused with. A duplicate says that there is one
 * already, which may be this very issue. */
function refusal(error: unknown): number | undefined {
  return error instanceof ButtondownApiError && error.code !== "email_duplicate"
    ? error.status
    : undefined;
}
