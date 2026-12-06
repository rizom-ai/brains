import {
  FORM_COPY,
  answerText,
  formFields,
  type BuiltInForm,
  type FormCopy,
  type FormDefinition,
  type FormInboxItem,
  type FormInboxTarget,
  type FormRecord,
  type FormSubmission,
} from "@brains/forms";
import { defineEntity, type EntityDefinition } from "@brains/sdk/entities";
import {
  baseEntityParserSchema,
  generateMarkdownWithFrontmatter,
  parseTypedFrontmatter,
  storedDocumentCodec,
  withFrontmatterSchema,
} from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import {
  CLAIM_ADMISSION,
  CLAIM_SLOTS,
  PASTE_PAGE_PATH,
  idOf,
  keyInLink,
} from "./state";

const statusSchema: z.ZodEnum<{ new: "new"; handled: "handled" }> = z.enum([
  "new",
  "handled",
]);
const notificationSchema: z.ZodEnum<{
  pending: "pending";
  sent: "sent";
  failed: "failed";
}> = z.enum(["pending", "sent", "failed"]);

type ClaimHeaderSchema = z.ZodObject<
  {
    email: z.ZodString;
    link: z.ZodString;
    storyfoldId: z.ZodOptional<z.ZodString>;
    receivedAt: z.ZodISODateTime;
    status: typeof statusSchema;
    notification: typeof notificationSchema;
  },
  z.core.$strict
>;

/** Who claimed which storyfold, and what happened since: facts, not fields to edit. */
export const claimHeaderSchema: ClaimHeaderSchema = z.strictObject({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .meta({ studioWidget: "provenance" }),
  link: z.string().trim().min(1).max(300).meta({ studioWidget: "provenance" }),
  /** The storyfold the link names, when it names one. */
  storyfoldId: z.string().optional().meta({ studioWidget: "provenance" }),
  receivedAt: z.iso.datetime().meta({ studioWidget: "provenance" }),
  status: statusSchema,
  notification: notificationSchema.meta({ studioWidget: "provenance" }),
});
export type ClaimHeader = z.output<typeof claimHeaderSchema>;

type ClaimMetadataSchema = z.ZodObject<{
  title: z.ZodLiteral<"Storyfold claim">;
  receivedAt: z.ZodISODateTime;
  status: typeof statusSchema;
  notification: typeof notificationSchema;
}>;
export const claimMetadataSchema: ClaimMetadataSchema = z.object({
  title: z.literal("Storyfold claim"),
  receivedAt: z.iso.datetime(),
  status: statusSchema,
  notification: notificationSchema,
});

export const storyfoldClaimSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"storyfold-claim">;
    visibility: z.ZodLiteral<"restricted">;
    metadata: ClaimMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("storyfold-claim"),
  visibility: z.literal("restricted"),
  metadata: claimMetadataSchema,
});
export type StoryfoldClaim = z.output<typeof storyfoldClaimSchema>;

function header(content: string): ClaimHeader {
  try {
    return parseTypedFrontmatter("storyfold-claim", content, claimHeaderSchema);
  } catch {
    // Errors never carry submitted content.
    throw new Error("Invalid storyfold claim");
  }
}

function claimRecord(frontmatter: ClaimHeader): FormRecord {
  return {
    content: generateMarkdownWithFrontmatter(
      "",
      claimHeaderSchema.parse(frontmatter),
    ),
    metadata: claimMetadataSchema.parse({
      title: "Storyfold claim",
      receivedAt: frontmatter.receivedAt,
      status: frontmatter.status,
      notification: frontmatter.notification,
    }),
  };
}

/**
 * A claim on a pasted storyfold: who wants to keep it, by email. Restricted, a
 * to-do in the owner's Inbox, and never model input: the email stays in the
 * file's header, out of metadata.
 */
export const storyfoldClaimEntity: EntityDefinition<
  "storyfold-claim",
  typeof claimMetadataSchema
> = withFrontmatterSchema(
  defineEntity({
    type: "storyfold-claim",
    purpose:
      "A visitor's claim on a pasted storyfold, with their email. Restricted; never public knowledge or model input.",
    metadata: claimMetadataSchema,
    markdown: storedDocumentCodec({
      header: claimHeaderSchema,
      deriveMetadata: (claim) => ({
        title: "Storyfold claim" as const,
        receivedAt: claim.receivedAt,
        status: claim.status,
        notification: claim.notification,
      }),
    }),
    config: {
      embeddable: false,
      fullTextSearchable: false,
      projectionSource: false,
      projectionSourceRole: "excluded",
    },
    validatePersist: ({ content, visibility }) => {
      if (visibility !== "restricted") {
        throw new Error("Storyfold claims must have restricted visibility");
      }
      header(content);
    },
  }),
  claimHeaderSchema,
);

/** The pasted storyfold a claim names, by its record id. */
export function claimedStoryfoldId(claim: StoryfoldClaim): string | undefined {
  return header(claim.content).storyfoldId;
}

/** Claims, as the claim form produces them. */
export const storyfoldClaimTarget: FormInboxTarget<StoryfoldClaim> = {
  entityType: "storyfold-claim",
  schema: storyfoldClaimSchema,

  refuse(form: FormDefinition): string | undefined {
    const fields = formFields(form);
    const kinds = new Map(fields.map((f) => [f.id, f.kind]));
    if (
      fields.length !== 2 ||
      kinds.get("link") !== "text" ||
      kinds.get("email") !== "email"
    )
      return `Form "${form.id}": a storyfold claim holds "link" (text) and "email"`;
    if (!fields.every((f) => f.required))
      return `Form "${form.id}": a storyfold claim needs both, required`;
    if (!form.notify.enabled)
      return `Form "${form.id}": a storyfold claim always alerts its owner`;
    return form.report
      ? `Form "${form.id}": a storyfold claim has no report`
      : undefined;
  },

  record({ answers, receivedAt }: FormSubmission): FormRecord {
    const link = answerText(answers, "link");
    const key = keyInLink(link);
    const storyfoldId = key ? idOf(key) : undefined;
    return claimRecord({
      email: answerText(answers, "email"),
      link,
      ...(storyfoldId !== undefined && { storyfoldId }),
      receivedAt: new Date(receivedAt).toISOString(),
      status: "new",
      notification: "pending",
    });
  },

  matches(
    entity: StoryfoldClaim,
    { answers, receivedAt }: FormSubmission,
  ): boolean {
    const claim = header(entity.content);
    return (
      claim.email === answerText(answers, "email") &&
      claim.link === answerText(answers, "link") &&
      Date.parse(claim.receivedAt) === receivedAt
    );
  },

  notification: (entity: StoryfoldClaim) => header(entity.content).notification,

  withNotification(
    entity: StoryfoldClaim,
    notification: "sent" | "failed",
  ): FormRecord {
    return claimRecord({ ...header(entity.content), notification });
  },

  handled: (entity: StoryfoldClaim): boolean =>
    header(entity.content).status === "handled",

  alert(entity: StoryfoldClaim, form: FormDefinition) {
    const claim = header(entity.content);
    const labels = new Map(formFields(form).map((f) => [f.id, f.label]));
    return {
      answers: [
        { label: labels.get("email") ?? "Email", value: claim.email },
        { label: labels.get("link") ?? "Link", value: claim.link },
      ],
      replyTo: claim.email,
    };
  },

  inbox: {
    sourceId: "storyfold-claims",
    displayName: "Storyfold claims",
    label: "Storyfold claims",
    recordLabel: "Storyfold claim",
    /** Who claimed stays out of the list; only an admin reads the detail. */
    item(entity: StoryfoldClaim): FormInboxItem {
      const claim = header(entity.content);
      return {
        title: "Storyfold claim",
        summary: claim.storyfoldId
          ? "A visitor wants to keep a storyfold they made."
          : "A visitor claimed a link that names no storyfold.",
        receivedAt: claim.receivedAt,
      };
    },
    detail(entity: StoryfoldClaim): string {
      const claim = header(entity.content);
      return `Email: ${claim.email}\nLink: ${claim.link}\nStoryfold: ${claim.storyfoldId ?? "none"}\nNotification: ${claim.notification}`;
    },
    withHandled(entity: StoryfoldClaim): FormRecord {
      return claimRecord({ ...header(entity.content), status: "handled" });
    },
  },
};

export const CLAIM_COPY: FormCopy = {
  ...FORM_COPY,
  denials: {
    ...FORM_COPY.denials,
    "invalid-submission": "Check the link and the email before retrying.",
  },
  refusedTitle: "Claiming unavailable",
};

/** A link from a storyfold's page fills in the link field. */
function linkDraft(url: URL): Record<string, string> {
  const key = keyInLink(url.searchParams.get("link") ?? "");
  return key ? { link: `${url.origin}${PASTE_PAGE_PATH}/${key}` } : {};
}

/** Keep a pasted storyfold: leave an email, and it no longer expires. */
export const CLAIM_FORM: BuiltInForm = {
  definition: {
    id: "storyfold-claim",
    target: "storyfold-claim",
    path: `${PASTE_PAGE_PATH}/claim`,
    title: "Keep your storyfold",
    pageTitle: "Keep your storyfold",
    intro:
      "Leave your email and your storyfold no longer expires. {owner} gets your email with its link and may write to you about a brain of your own, where storyfold are written from your own notes.",
    submitLabel: "Keep it",
    thanks: {
      title: "Your storyfold is kept",
      body: "It no longer expires. Its link stays the same.",
    },
    steps: [
      {
        fields: [
          {
            kind: "text",
            id: "link",
            label: "Your storyfold’s link",
            required: true,
            maxLength: 300,
          },
          {
            kind: "email",
            id: "email",
            label: "Email",
            required: true,
            autocomplete: "email",
          },
        ],
      },
    ],
    notify: { title: "A storyfold was claimed" },
  },
  copy: CLAIM_COPY,
  prefill: linkDraft,
  state: {
    admission: CLAIM_ADMISSION.namespace,
    storage: CLAIM_SLOTS.namespace,
  },
};
