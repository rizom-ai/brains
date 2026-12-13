import { inboundEmailSchema, type InboundEmail } from "@brains/contracts";
import { sha256Hex } from "@brains/utils/hash";
import { mailItemAdapter } from "../entity/adapters/mail-item-adapter";
import { isBulkMail } from "./bulk-filter";
import {
  mailThreadOrdinalSchema,
  type MailItemMetadata,
} from "../entity/schemas/mail-item";
import {
  retainedMailClassificationSchema,
  type RetainedMailClassification,
} from "../schemas/triage";

export interface MailItemProjection {
  id: string;
  entityType: "mail-item";
  content: string;
  metadata: MailItemMetadata;
  visibility: "restricted";
}

export function mailItemIdForMessage(messageId: string): string {
  return `mail-${sha256Hex(messageId)}`;
}

export function createMailItemProjection(
  input: InboundEmail,
  rawClassification: RetainedMailClassification,
): MailItemProjection {
  const email = inboundEmailSchema.parse(input);
  const classification =
    retainedMailClassificationSchema.parse(rawClassification);
  const bulk = isBulkMail(email);
  return buildProjection(
    email,
    {
      title: classification.title,
      category: classification.category,
      // Mail sent to a list waits and asks nothing of the owner, whatever
      // the model read in it; its category stands, so an opportunity by
      // newsletter is still one.
      priority: bulk ? "low" : classification.priority,
      status: "new",
      needsReply: bulk ? false : classification.needsReply,
      ...(bulk ? { bulk } : {}),
      receivedAt: email.receivedAt,
      source: {
        ref: email.sourceRef,
        ...(email.threadId ? { threadKey: sha256Hex(email.threadId) } : {}),
        ...(email.sender?.personId ? { personId: email.sender.personId } : {}),
      },
      ...senderLabelForEmail(email),
      ...(classification.organization
        ? { organization: classification.organization }
        : {}),
      requestedActions: classification.requestedActions,
    },
    classification.summary,
  );
}

export function withMailThreadOrdinal(
  projection: MailItemProjection,
  rawOrdinal: number,
): MailItemProjection {
  const ordinal = mailThreadOrdinalSchema.parse(rawOrdinal);
  const { frontmatter, summary } = mailItemAdapter.parseMailItemContent(
    projection.content,
  );
  if (!frontmatter.source.threadKey) {
    throw new Error("A thread ordinal requires a thread key");
  }
  const content = mailItemAdapter.createMailItemContent(
    {
      ...frontmatter,
      source: { ...frontmatter.source, threadOrdinal: ordinal },
    },
    summary,
  );
  const metadata = mailItemAdapter.fromMarkdown(content).metadata;
  if (!metadata) throw new Error("Mail item metadata could not be derived");
  return { ...projection, content, metadata };
}

/**
 * The item for mail a machine sent, built without a model: administrative,
 * low priority, no reply needed and marked automated, titled and
 * summarized by its sender alone.
 */
export function createAutomatedMailItemProjection(
  input: InboundEmail,
): MailItemProjection {
  const email = inboundEmailSchema.parse(input);
  const sender = senderLabelForEmail(email);
  return buildProjection(
    email,
    {
      // The subject is never stored: the title says only who sent it.
      title: sender.senderLabel
        ? [...`Automated email from ${sender.senderLabel}`]
            .slice(0, 160)
            .join("")
            .trim()
        : "Automated email",
      category: "administrative",
      priority: "low",
      status: "new",
      needsReply: false,
      automated: true,
      receivedAt: email.receivedAt,
      source: {
        ref: email.sourceRef,
        ...(email.threadId ? { threadKey: sha256Hex(email.threadId) } : {}),
        ...(email.sender?.personId ? { personId: email.sender.personId } : {}),
      },
      ...sender,
      requestedActions: [],
    },
    sender.senderLabel
      ? `Automated message from ${sender.senderLabel}.`
      : "Automated message.",
  );
}

export function createUnclassifiedMailItemProjection(
  input: InboundEmail,
): MailItemProjection {
  const email = inboundEmailSchema.parse(input);
  return buildProjection(
    email,
    {
      title: "Unclassified email",
      category: null,
      priority: "high",
      status: "new",
      needsReply: true,
      ...(isBulkMail(email) ? { bulk: true } : {}),
      receivedAt: email.receivedAt,
      source: {
        ref: email.sourceRef,
        ...(email.threadId ? { threadKey: sha256Hex(email.threadId) } : {}),
        ...(email.sender?.personId ? { personId: email.sender.personId } : {}),
      },
      ...senderLabelForEmail(email),
      requestedActions: ["Review the original message in the mailbox"],
    },
    "Review the original message in the mailbox.",
  );
}

function buildProjection(
  email: InboundEmail,
  frontmatter: Parameters<typeof mailItemAdapter.createMailItemContent>[0],
  summary: string,
): MailItemProjection {
  const content = mailItemAdapter.createMailItemContent(frontmatter, summary);
  const parsed = mailItemAdapter.fromMarkdown(content);
  if (!parsed.metadata) {
    throw new Error("Mail item metadata could not be derived");
  }
  return {
    id: mailItemIdForMessage(email.messageId),
    entityType: "mail-item",
    content,
    metadata: parsed.metadata,
    visibility: "restricted",
  };
}

function senderLabelForEmail(email: InboundEmail): {
  senderLabel?: string;
} {
  const domain = domainFromAddress(email.from.address).domain;
  if (!domain) return {};

  const separator = email.from.address.lastIndexOf("@");
  const localPart =
    separator >= 0 ? email.from.address.slice(0, separator).toLowerCase() : "";
  const displayName = safeSenderName(
    email.sender?.displayName ?? email.from.name,
    localPart,
  );
  return {
    senderLabel: displayName ? `${displayName} · ${domain}` : domain,
  };
}

function safeSenderName(
  value: string | undefined,
  localPart: string,
): string | undefined {
  if (!value) return undefined;
  const normalized = value
    .normalize("NFKC")
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (
    !normalized ||
    normalized.includes("@") ||
    normalized.toLowerCase() === localPart
  ) {
    return undefined;
  }
  const bounded = [...normalized].slice(0, 40).join("").trim();
  return bounded || undefined;
}

function domainFromAddress(address: string): { domain?: string } {
  const separator = address.lastIndexOf("@");
  const domain =
    separator >= 0 ? address.slice(separator + 1).toLowerCase() : "";
  return domain ? { domain } : {};
}
