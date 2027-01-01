import { z } from "./zod";

/** The calls that open a connection: looking its host up, and dialing it. */
const failedToConnect = z.object({
  syscall: z.enum(["getaddrinfo", "connect"]),
});

/**
 * Whether a request failed before there was a connection to send it over, so
 * that nothing of it arrived. False is no proof that it did: a connection
 * that dropped, or an answer that never came, tells nothing either way.
 */
export function neverConnected(error: unknown): boolean {
  return failedToConnect.safeParse(error).success;
}
