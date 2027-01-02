/** How long a page waits before it asks for news again. */
export const NEWS_PAUSE_MS = 250;

/**
 * Before asking again after an answer with nothing new. A brain holds the
 * question for a while, but one that is stopping answers at once.
 */
export async function pauseForNews(signal: AbortSignal): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, NEWS_PAUSE_MS));
  signal.throwIfAborted();
}
