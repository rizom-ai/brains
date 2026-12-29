import { isExpired, type StoredConnection } from "@brains/linkedin-oauth";
import type { LinkedInApp } from "./app";

/** The LinkedIn app in use, and the token issued for it, if any. */
export interface PublishingConnection {
  app: LinkedInApp | null;
  /** Who connected, when their token was issued for this app and page. */
  userId: string | undefined;
  token: StoredConnection | null;
}

/**
 * The state of the Anchor's connection. Consent leads to connected and
 * Disconnect to disconnected from any of them; a connected one expires with
 * its token, and LinkedIn issues none to renew it with.
 */
export type PublishingStatus =
  | { readonly status: "disconnected" }
  | {
      readonly status: "connected" | "expired";
      readonly userId: string;
      readonly token: StoredConnection;
    };

export function publishingStatus(
  { userId, token }: PublishingConnection,
  now: number,
): PublishingStatus {
  if (!userId || !token) return { status: "disconnected" };
  return {
    status: isExpired(token, now) ? "expired" : "connected",
    userId,
    token,
  };
}
