/** What of Chat an address has open. */
export function studioChatSessionId(rawSearch: string): string | null {
  const value = new URLSearchParams(rawSearch).get("session")?.trim();
  return value && value.length <= 256 ? value : null;
}

/** The room Chat has open, which takes the place of a conversation. */
export function studioChatRoomId(rawSearch: string): string | null {
  const value = new URLSearchParams(rawSearch).get("room")?.trim();
  return value && value.length <= 500 ? value : null;
}

/** The message a link into a room points at. */
export function studioChatMessageId(rawSearch: string): string | undefined {
  const value = new URLSearchParams(rawSearch).get("message")?.trim();
  return value && value.length <= 500 ? value : undefined;
}
