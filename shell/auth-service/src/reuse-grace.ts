/**
 * How long a refresh token or an authorization code may come again after it was
 * used. A client whose answer was lost has nothing else to try with. It may
 * wait half a minute before it gives the answer up, or find the brain
 * restarting: a minute covers both. A copy that turns up later is no retry.
 */
const REUSE_GRACE_SECONDS = 60;

/** Whether a second use may still be a retry of the first. */
export function isWithinReuseGrace(usedAt: number, now: number): boolean {
  return now - usedAt <= REUSE_GRACE_SECONDS;
}
