import type { InboundEmail } from "@brains/contracts";

const bulkPrecedenceValues = new Set(["bulk", "list", "junk"]);

/**
 * Whether the mail was sent to a list rather than to the brain's owner:
 * any one of `List-Unsubscribe`, `List-Id`, or a bulk, list or junk
 * `Precedence` marks it. Bulk mail is kept and classified, then stored
 * at low priority with no reply needed and left out of the default Inbox.
 */
export function isBulkMail(email: InboundEmail): boolean {
  const { listUnsubscribe, listId, precedence } = email.headers;
  return (
    Boolean(listUnsubscribe ?? listId) ||
    bulkPrecedenceValues.has(precedence?.trim().toLowerCase() ?? "")
  );
}
