import type { JSX } from "react";
import { Head, LinkButton } from "@rizom/brain-ui/internal";

/**
 * Subscribe thank-you page
 * Shown after successful newsletter subscription
 */
export const SubscribeThanksLayout = (): JSX.Element => {
  return (
    <>
      <Head
        title="Thanks for signing up"
        description="Your newsletter sign-up was received."
      />
      <div className="min-h-[60vh] flex items-center justify-center px-6">
        <div className="text-center max-w-md">
          <div className="text-6xl mb-6">&#127881;</div>
          <h1 className="text-3xl font-semibold mb-4 text-heading">
            Thanks for signing up
          </h1>
          <p className="text-lg text-theme-muted mb-8">
            If we need you to confirm your address, an email with a link is on
            its way. Follow it and you're subscribed.
          </p>
          <LinkButton href="/" variant="primary">
            Back to Home
          </LinkButton>
        </div>
      </div>
    </>
  );
};

/**
 * Subscribe error page
 * Shown when newsletter subscription fails
 */
export const SubscribeErrorLayout = (): JSX.Element => {
  return (
    <>
      <Head
        title="Subscription failed"
        description="There was a problem with your subscription."
      />
      <div className="min-h-[60vh] flex items-center justify-center px-6">
        <div className="text-center max-w-md">
          <div className="text-6xl mb-6">&#128546;</div>
          <h1 className="text-3xl font-semibold mb-4 text-heading">
            Something went wrong
          </h1>
          <p className="text-lg text-theme-muted mb-8">
            We couldn't process your subscription. Please try again or contact
            us if the problem persists.
          </p>
          <LinkButton href="/" variant="primary">
            Back to Home
          </LinkButton>
        </div>
      </div>
    </>
  );
};
