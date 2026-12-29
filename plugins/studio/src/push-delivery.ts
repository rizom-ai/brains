import { z } from "@brains/utils/zod";
import { generateRequestDetails } from "web-push";

// A subscription comes from the browser but is still untrusted input. Never
// let a subscriber choose an arbitrary host or follow a provider redirect.
function isPushEndpoint(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    url.hash
  )
    return false;
  switch (url.hostname) {
    case "fcm.googleapis.com":
      return /^\/(fcm\/send|wp)\/.+/.test(url.pathname);
    case "updates.push.services.mozilla.com":
      return url.pathname.startsWith("/wpush/");
    case "web.push.apple.com":
      return url.pathname.length > 1;
    default:
      return (
        url.hostname.endsWith(".notify.windows.com") &&
        url.pathname.startsWith("/w/")
      );
  }
}

export interface StudioPushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export const pushSubscriptionSchema: z.ZodType<StudioPushSubscription> =
  z.strictObject({
    endpoint: z.string().max(2048).refine(isPushEndpoint),
    keys: z.strictObject({
      p256dh: z
        .base64url()
        .length(87)
        .refine((value) => Buffer.from(value, "base64url")[0] === 4),
      auth: z.base64url().length(22),
    }),
  });

export type PushKind = "inbox" | "approval" | "assignment" | "test";
/**
 * How the push service answered (RFC 8030): `expired` for a subscription it
 * no longer has (404, 410); `refused` for another 4xx, which may be this
 * request's fault as much as the subscription's; `retry` for a transient
 * failure (408, 429, 5xx).
 */
export type PushResult = "accepted" | "expired" | "refused" | "retry";

const transientStatuses: ReadonlySet<number> = new Set([408, 425, 429]);

/** Only the encrypted destination category goes to the browser. No title,
 * identity, URL, conversation, action, or approval credential leaves Studio. */
export async function deliverPush(
  subscription: StudioPushSubscription,
  kind: PushKind,
  vapidDetails: { publicKey: string; privateKey: string; subject: string },
): Promise<PushResult> {
  const details = generateRequestDetails(subscription, kind, {
    TTL: 120,
    vapidDetails,
  });
  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: details.headers,
    body: new Uint8Array(details.body),
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  await response.body?.cancel();
  if (response.ok) return "accepted";
  if (response.status === 404 || response.status === 410) return "expired";
  return response.status >= 400 &&
    response.status < 500 &&
    !transientStatuses.has(response.status)
    ? "refused"
    : "retry";
}
