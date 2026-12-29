import type { InboundEmail } from "@brains/contracts";

/** Sender local parts that name a machine rather than a person. */
const machineLocalParts = new Set([
  "noreply",
  "no-reply",
  "do-not-reply",
  "donotreply",
  "mailer-daemon",
  "postmaster",
  "notifications",
  "notification",
]);

/**
 * Whether the mail was sent by a machine rather than written by a person:
 * an RFC 3834 `Auto-Submitted` header of anything but `no`, an
 * `X-Auto-Response-Suppress` header, a sender local part that names a
 * machine (`noreply`, `mailer-daemon`, `notifications` and the like), or a
 * sender the owner listed in `automatedSenders`: a full address, or a bare
 * domain that also covers its subdomains. Automated mail is filed without
 * a model call, at low priority, and left out of the default Inbox.
 */
export function isAutomatedMail(
  email: InboundEmail,
  automatedSenders: readonly string[] = [],
): boolean {
  const { autoSubmitted, autoResponseSuppress } = email.headers;
  const address = email.from.address.trim().toLowerCase();
  return (
    isAutoSubmitted(autoSubmitted) ||
    autoResponseSuppress !== undefined ||
    machineLocalParts.has(localPartOf(address)) ||
    automatedSenders.some((sender) => senderMatches(address, sender))
  );
}

function isAutoSubmitted(value: string | undefined): boolean {
  if (value === undefined) return false;
  const [keyword = ""] = value.split(";");
  return keyword.trim().toLowerCase() !== "no";
}

function localPartOf(address: string): string {
  const separator = address.lastIndexOf("@");
  return separator >= 0 ? address.slice(0, separator) : "";
}

function senderMatches(address: string, rawSender: string): boolean {
  const sender = rawSender.trim().toLowerCase();
  if (sender.includes("@")) return address === sender;
  const domain = address.slice(address.lastIndexOf("@") + 1);
  return domain === sender || domain.endsWith(`.${sender}`);
}
