import type { PublishProvider } from "@brains/contracts";

export type NewsletterSubscriberStatus =
  "unactivated" | "regular" | "unsubscribed" | "already_subscribed";

export interface NewsletterSubscriber {
  id: string;
  email: string;
  /** A `NewsletterSubscriberStatus`, or another in the provider's own word,
   * such as Buttondown's "premium" for a paying subscriber. */
  status: string;
}

export interface NewsletterSubscribeInput {
  email: string;
  name?: string | undefined;
  tags?: string[] | undefined;
}

export interface NewsletterSubscriberListInput {
  type?: Exclude<NewsletterSubscriberStatus, "already_subscribed"> | undefined;
  limit?: number | undefined;
}

export interface NewsletterSubscriberList {
  subscribers: NewsletterSubscriber[];
  count: number;
}

/**
 * Who has a new reader confirm: the provider, with a mail of its own; the
 * brain, for a provider that sends none; or nobody, as the operator chose.
 */
export type SignupConfirmation = "provider" | "brain" | "none";

/**
 * Provider-neutral newsletter delivery and subscriber operations.
 *
 * Provider-specific adapters normalize their native subscriber states to the
 * existing newsletter tool vocabulary.
 */
export interface NewsletterDeliveryProvider extends PublishProvider {
  /** Who asks an address nobody verified to confirm its sign-up. */
  signupConfirmation(): Promise<SignupConfirmation>;
  /** Put an address on the list, as an admin or its owner decided. */
  createSubscriber(
    input: NewsletterSubscribeInput,
  ): Promise<NewsletterSubscriber>;
  /** Whether an address is on the list and gets its mail: told by a provider
   * whose sign-ups the brain confirms, as nobody is asked twice. */
  isSubscribed?(email: string): Promise<boolean>;
  unsubscribe(email: string): Promise<void>;
  listSubscribers(
    input?: NewsletterSubscriberListInput,
  ): Promise<NewsletterSubscriberList>;
  validateCredentials(): Promise<boolean>;
}
