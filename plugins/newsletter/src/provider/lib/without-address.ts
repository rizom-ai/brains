/** A log line's text without the addresses in it, whether written plainly or
 * in a request's path. */
export function withoutAddress(text: string): string {
  return text.replace(/[^\s/"'<>(]+(?:@|%40)[^\s/?"'<>)]+/giu, "[address]");
}
