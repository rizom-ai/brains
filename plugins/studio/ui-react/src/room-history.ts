import type { RoomPageView } from "@brains/contracts";
/** Pages are already scoped and decrypted by Matrix for this caller. Don't build a second index. */
export async function searchHistory(
  start: string,
  read: (cursor: string) => Promise<RoomPageView>,
  take: (page: RoomPageView, cursor: string) => void,
  signal: AbortSignal,
): Promise<"more" | "end"> {
  const visited = new Set<string>();
  let before: string | undefined = start;
  while (before !== undefined && visited.size < 20) {
    signal.throwIfAborted();
    visited.add(before);
    const page = await read(before);
    signal.throwIfAborted();
    if (page.before !== undefined && (!page.before || visited.has(page.before)))
      throw new Error("Room history did not advance");
    take(page, before);
    before = page.before;
  }
  return before === undefined ? "end" : "more";
}
