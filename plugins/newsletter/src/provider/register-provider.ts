import {
  beforePublishing,
  newsletterSubscribersContract,
  publishCompletedChannel,
  publishRegisterContract,
  type NewsletterSubscriberChangeResult,
  type PublishProvider,
} from "@brains/contracts";
import { siteBuilderSlotsContract } from "@brains/site-composition";
import {
  SYSTEM_CHANNELS,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import { NewsletterSignup } from "@rizom/brain-ui/internal";
import { getErrorMessage } from "@brains/utils/error";
import { createElement as h, type ReactElement } from "react";
import type {
  NewsletterDeliveryProvider,
  SignupConfirmation,
} from "./contracts";
import {
  NewsletterSignups,
  SIGNUP_NEEDS_MAIL,
  type SignupRuntime,
} from "./signup";
import { issueForReaders, type IssueRuntime } from "./issue-for-readers";
import { queuePostNewsletter } from "./publish-handler";

export interface NewsletterProviderRegistration {
  pluginId: string;
  signupAction: string;
  autoSendOnPublish: boolean;
  available?: () => Promise<boolean>;
}

/** What the form says once a sign-up is taken: true for a new address, one
 * already on the list and one that unsubscribed, without telling which. */
const SIGNUP_TAKEN: Readonly<Record<SignupConfirmation, string>> = {
  brain: "Check your email for a link to confirm your subscription.",
  provider:
    "Thanks, we have your request. If you're new here or coming back, check your email to confirm.",
  none: "Thanks, we have your request. If you're coming back, check your email to confirm.",
};

/** The provider, handed each issue as its readers can use it. */
function sendingForReaders(
  provider: NewsletterDeliveryProvider,
  runtime: IssueRuntime,
): PublishProvider {
  const { findPublished } = provider;
  return {
    name: provider.name,
    publish: async (content, ...rest) =>
      provider.publish(
        await beforePublishing(() => issueForReaders(content, runtime)),
        ...rest,
      ),
    ...(findPublished && { findPublished: findPublished.bind(provider) }),
    validateCredentials: () => provider.validateCredentials(),
  };
}

/**
 * Register the selected newsletter provider's shared runtime integrations,
 * as the provider classes did: publishing for newsletters once every
 * plugin registered, the site's signup slot in every process, and with
 * auto-send, an issue queued for each newly published post. Returns what
 * takes the sign-ups nobody verified.
 */
export function registerNewsletterProvider(
  runtime: Pick<
    ServiceRuntime,
    "listen" | "answer" | "entityReads" | "entityWrites" | "ready"
  > &
    SignupRuntime &
    IssueRuntime,
  provider: NewsletterDeliveryProvider,
  options: NewsletterProviderRegistration,
): NewsletterSignups {
  const { logger } = runtime;
  const signups = new NewsletterSignups(runtime, provider);
  const connected = async (): Promise<boolean> =>
    !options.available || (await options.available());
  runtime.ready(async () => {
    if ((await connected()) && !(await signups.available()))
      logger.warn(SIGNUP_NEEDS_MAIL);
  });
  runtime.listen(
    SYSTEM_CHANNELS.pluginsRegistered,
    async () => {
      await runtime.messaging.command(publishRegisterContract, {
        entityType: "newsletter",
        provider: sendingForReaders(provider, runtime),
        config: { publishTimestampField: "sentAt" },
      });
      logger.info("Newsletter provider registered", {
        provider: provider.name,
      });
    },
    { mode: "subscribe" },
  );

  // Another plugin adds a reader or takes one off, such as a visitor who
  // asked for news; answered in every process, as its jobs may ask. An
  // address the asker did not verify confirms first, as on the site's form,
  // unless it is on the list already.
  runtime.answer(
    newsletterSubscribersContract,
    async ({ request }): Promise<NewsletterSubscriberChangeResult> => {
      try {
        const { action, email, confirmed } = request;
        if (action === "subscribe" && !confirmed)
          return { status: await signups.passedOn({ email }) };
        if (action === "subscribe") await provider.createSubscriber({ email });
        else await provider.unsubscribe(email);
        return { status: "done" };
      } catch {
        // The provider's error may quote the address: it stays unlogged.
        logger.warn("Newsletter list change refused", {
          provider: provider.name,
          action: request.action,
        });
        return { status: "failed" };
      }
    },
    { everyProcess: true },
  );

  // Site builds run in the worker and ask for slots as they render; that
  // process never emits pluginsRegistered, so the signup answers there.
  runtime.answer(
    siteBuilderSlotsContract,
    async () => {
      if (!(await connected()) || !(await signups.available())) return [];
      const successMessage = SIGNUP_TAKEN[await provider.signupConfirmation()];
      return [
        {
          pluginId: options.pluginId,
          slotName: "footer-top",
          render: (): ReactElement =>
            h(NewsletterSignup, {
              variant: "inline",
              action: options.signupAction,
              successMessage,
            }),
        },
      ];
    },
    { everyProcess: true },
  );

  if (!options.autoSendOnPublish) return signups;

  runtime.listen(
    publishCompletedChannel,
    async ({ payload }) => {
      const { entityType, entityId } = payload;
      if (entityType !== "post" || !(await connected())) return;
      try {
        const result = await queuePostNewsletter(payload, runtime);
        logger.info(
          "queued" in result
            ? "Queued the newsletter of a published post"
            : "Sent no newsletter for a published post",
          { entityId, ...result },
        );
      } catch (error) {
        logger.error("Newsletter auto-send failed", {
          provider: provider.name,
          entityId,
          error: getErrorMessage(error),
        });
      }
    },
    { mode: "subscribe" },
  );
  logger.info("Newsletter auto-send on publish enabled", {
    provider: provider.name,
  });
  return signups;
}
