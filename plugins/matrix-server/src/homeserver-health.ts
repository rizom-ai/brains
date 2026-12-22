/** Health is asked for often, and a page waits for it. */
const ANSWER_LIMIT_MS = 3_000;

/** Whether people's messages have somewhere to go. */
export async function homeserverHealth(
  homeserverUrl: string,
  fetchFn: (url: string, init: RequestInit) => Promise<Response>,
): Promise<{ status: "healthy" | "degraded"; message: string }> {
  const isUp = await fetchFn(
    `${homeserverUrl.replace(/\/+$/, "")}/_matrix/client/versions`,
    { signal: AbortSignal.timeout(ANSWER_LIMIT_MS) },
  ).then(
    ({ ok }) => ok,
    () => false,
  );
  return isUp
    ? { status: "healthy", message: "The Matrix homeserver answers" }
    : {
        status: "degraded",
        message:
          "The Matrix homeserver does not answer; nobody can read or send messages in rooms",
      };
}
