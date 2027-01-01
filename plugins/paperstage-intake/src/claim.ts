import {
  FORM_COPY,
  answerText,
  formFields,
  renderForm,
  type BuiltInForm,
  type FormCopy,
  type FormDefinition,
  type FormInboxItem,
  type FormInboxTarget,
  type FormRecord,
  type FormSectionRenderer,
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
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import {
  CLAIM_ADMISSION,
  CLAIM_ID_PREFIX,
  CLAIM_SLOTS,
  KEY_IN_LINK,
  PASTE_PAGE_PATH,
  idOf,
  keyInLink,
} from "./state";
import type { GalleryAsk } from "./pasted-machine";
import { OWNER_LOGIC } from "./page";
import { PRIVACY_PATH } from "./paper";

const statusSchema: z.ZodEnum<{ new: "new"; handled: "handled" }> = z.enum([
  "new",
  "handled",
]);
/** "none": a review to-do no one submitted, which alerts no one. */
const notificationSchema: z.ZodEnum<{
  pending: "pending";
  sent: "sent";
  failed: "failed";
  none: "none";
}> = z.enum(["pending", "sent", "failed", "none"]);

type ClaimHeaderSchema = z.ZodObject<
  {
    email: z.ZodOptional<z.ZodString>;
    link: z.ZodString;
    paperstageId: z.ZodOptional<z.ZodString>;
    proved: z.ZodOptional<z.ZodBoolean>;
    gallery: z.ZodOptional<z.ZodBoolean>;
    edited: z.ZodOptional<z.ZodBoolean>;
    editedAt: z.ZodOptional<z.ZodISODateTime>;
    receivedAt: z.ZodISODateTime;
    status: typeof statusSchema;
    notification: typeof notificationSchema;
  },
  z.core.$strict
>;

/** Who claimed which paperstage, and what happened since: facts, not fields to edit. */
export const claimHeaderSchema: ClaimHeaderSchema = z.strictObject({
  /** Absent only on a review to-do for a gallery paperstage no one claimed. */
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .optional()
    .meta({ studioWidget: "provenance" }),
  link: z.string().trim().min(1).max(300).meta({ studioWidget: "provenance" }),
  /** The paperstage the link names, when it names one. */
  paperstageId: z.string().optional().meta({ studioWidget: "provenance" }),
  /** It came from the browser that made the paperstage. Absent on a claim made before claims had to prove it. */
  proved: z.boolean().optional().meta({ studioWidget: "provenance" }),
  /** Whether the visitor asked to show it in the site's gallery. */
  gallery: z.boolean().optional().meta({ studioWidget: "provenance" }),
  /** Its paperstage was edited after it was shown in the gallery, and waits to be looked at again. */
  edited: z.boolean().optional().meta({ studioWidget: "provenance" }),
  /** When its paperstage last changed since it was asked for, or shown. */
  editedAt: z.iso.datetime().optional().meta({ studioWidget: "provenance" }),
  receivedAt: z.iso.datetime().meta({ studioWidget: "provenance" }),
  status: statusSchema,
  notification: notificationSchema.meta({ studioWidget: "provenance" }),
});
export type ClaimHeader = z.output<typeof claimHeaderSchema>;

type ClaimMetadataSchema = z.ZodObject<{
  title: z.ZodLiteral<"Paperstage claim">;
  receivedAt: z.ZodISODateTime;
  status: typeof statusSchema;
  notification: typeof notificationSchema;
}>;
export const claimMetadataSchema: ClaimMetadataSchema = z.object({
  title: z.literal("Paperstage claim"),
  receivedAt: z.iso.datetime(),
  status: statusSchema,
  notification: notificationSchema,
});

export const paperstageClaimSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"paperstage-claim">;
    visibility: z.ZodLiteral<"restricted">;
    metadata: ClaimMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("paperstage-claim"),
  visibility: z.literal("restricted"),
  metadata: claimMetadataSchema,
});
export type PaperstageClaim = z.output<typeof paperstageClaimSchema>;

function header(content: string): ClaimHeader {
  try {
    return parseTypedFrontmatter(
      "paperstage-claim",
      content,
      claimHeaderSchema,
    );
  } catch {
    // Errors never carry submitted content.
    throw new Error("Invalid paperstage claim");
  }
}

function claimRecord(frontmatter: ClaimHeader): FormRecord {
  return {
    content: generateMarkdownWithFrontmatter(
      "",
      claimHeaderSchema.parse(frontmatter),
    ),
    metadata: claimMetadataSchema.parse({
      title: "Paperstage claim",
      receivedAt: frontmatter.receivedAt,
      status: frontmatter.status,
      notification: frontmatter.notification,
    }),
  };
}

/**
 * A claim on a pasted paperstage: who wants to keep it, by email. Restricted, a
 * to-do in the owner's Inbox, and never model input: the email stays in the
 * file's header, out of metadata.
 */
export const paperstageClaimEntity: EntityDefinition<
  "paperstage-claim",
  typeof claimMetadataSchema
> = withFrontmatterSchema(
  defineEntity({
    type: "paperstage-claim",
    purpose:
      "A visitor's claim on a pasted paperstage, with their email. Restricted; never public knowledge or model input.",
    reader: { exclude: "Holds a visitor's claim and email address." },
    metadata: claimMetadataSchema,
    markdown: storedDocumentCodec({
      header: claimHeaderSchema,
      deriveMetadata: (claim) => ({
        title: "Paperstage claim" as const,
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
      // An email: a deleted claim leaves history too.
      deletedHistory: "purged",
    },
    validatePersist: ({ content, visibility }) => {
      if (visibility !== "restricted") {
        throw new Error("Paperstage claims must have restricted visibility");
      }
      header(content);
    },
  }),
  claimHeaderSchema,
);

/** The pasted paperstage a claim names, by its record id. */
export function claimedPaperstageId(
  claim: PaperstageClaim,
): string | undefined {
  return header(claim.content).paperstageId;
}

/** The id of the claim a paperstage is kept with by signing in. */
export function keptClaimId(key: string): string {
  return `${CLAIM_ID_PREFIX}-kept-${key}`;
}

/** Whether a claim came from the browser that made its paperstage; one made by signing in always did. */
function claimProved(claim: PaperstageClaim): boolean {
  return (
    header(claim.content).proved === true ||
    claim.id.startsWith(keptClaimId(""))
  );
}

/**
 * The claims that make their email an owner, of all on one paperstage: those
 * its maker's browser proved. While none did, the first, which a claim had no
 * way to prove yet: later ones could come from anyone who had the link.
 */
export function ownersClaims(claims: PaperstageClaim[]): PaperstageClaim[] {
  const named = claims.filter((claim) => claimEmail(claim) !== undefined);
  const proved = named.filter(claimProved);
  return proved.length > 0
    ? proved
    : named
        .sort((a, b) =>
          a.metadata.receivedAt.localeCompare(b.metadata.receivedAt),
        )
        .slice(0, 1);
}

/** Whether a claim asks to show its paperstage in the gallery. */
export function claimAsksGallery(claim: PaperstageClaim): boolean {
  return header(claim.content).gallery === true;
}

/** A claim's ask for the gallery, open until its owner is done with it. */
export function galleryAsk(claim: PaperstageClaim): GalleryAsk | undefined {
  const { gallery, edited, status } = header(claim.content);
  return gallery === true
    ? { open: status === "new", edited: edited === true }
    : undefined;
}

/**
 * The claim open again as a gallery ask: its paperstage was edited after it
 * was shown, and waits to be looked at again before it is shown.
 */
export function reviewAgain(claim: PaperstageClaim, at: string): FormRecord {
  return claimRecord({
    ...header(claim.content),
    gallery: true,
    edited: true,
    editedAt: at,
    status: "new",
  });
}

/** The claim of a paperstage that was edited while its ask waits: what its owner looked at is no longer what it says. */
export function askEdited(claim: PaperstageClaim, at: string): FormRecord {
  return claimRecord({ ...header(claim.content), editedAt: at });
}

/**
 * A review to-do for a gallery paperstage no one claimed, edited by the
 * browser that made it: a gallery ask without an email, alerting no one.
 */
export function unclaimedReview(
  paperstageId: string,
  link: string,
  receivedAt: string,
): FormRecord {
  return claimRecord({
    link,
    paperstageId,
    gallery: true,
    edited: true,
    receivedAt,
    status: "new",
    notification: "none",
  });
}

/**
 * A claim made by signing in, not by the claim form: a paperstage made in a
 * signed-in browser, kept with its email. Nothing to do and no one alerted.
 */
export function keptClaim(
  email: string,
  paperstageId: string,
  link: string,
  receivedAt: string,
): FormRecord {
  return claimRecord({
    email,
    link,
    paperstageId,
    proved: true,
    receivedAt,
    status: "handled",
    notification: "none",
  });
}

/** The claim form's field for the proof: the form token the paperstage was made with. */
const MADE_FIELD = "made";
/** What a claim from any other browser is told. */
const NOT_MADE_HERE =
  "Only the browser this paperstage was made in can keep it. Open its link there and choose Keep it.";

/** The gallery box, ticked. */
function askedGallery(answers: FormSubmission["answers"]): boolean {
  const value = answers["gallery"];
  return Array.isArray(value) ? value.includes("show") : value === "show";
}

/**
 * Whether a claim comes from the browser that made the paperstage it names:
 * only that browser has the form token it was made with, whose SHA-256 is the
 * key in the link.
 */
function provedClaim(answers: FormSubmission["answers"]): boolean {
  return (
    sha256Hex(answerText(answers, MADE_FIELD)) ===
    keyInLink(answerText(answers, "link"))
  );
}

/** Claims, as the claim form produces them. */
export const paperstageClaimTarget: FormInboxTarget<PaperstageClaim> = {
  entityType: "paperstage-claim",
  schema: paperstageClaimSchema,

  refuse(form: FormDefinition): string | undefined {
    const fields = formFields(form);
    const kinds = new Map(fields.map((f) => [f.id, f.kind]));
    const asks = fields.filter(
      (f) => f.id !== "gallery" && f.id !== MADE_FIELD,
    );
    if (
      asks.length !== 2 ||
      kinds.get("link") !== "text" ||
      kinds.get("email") !== "email" ||
      kinds.get(MADE_FIELD) !== "text" ||
      (kinds.has("gallery") && kinds.get("gallery") !== "choices")
    )
      return `Form "${form.id}": a paperstage claim holds "link" (text), "email" and "${MADE_FIELD}" (text), and may ask "gallery" (choices)`;
    if (!asks.every((f) => f.required))
      return `Form "${form.id}": a paperstage claim needs "link" and "email", required`;
    if (!form.notify.enabled)
      return `Form "${form.id}": a paperstage claim always alerts its owner`;
    return form.report
      ? `Form "${form.id}": a paperstage claim has no report`
      : undefined;
  },

  /** A paperstage's link is no secret: only the browser that made it claims it. */
  refuseAnswers: (answers) =>
    provedClaim(answers) ? undefined : { link: NOT_MADE_HERE },

  record({ answers, receivedAt }: FormSubmission): FormRecord {
    const link = answerText(answers, "link");
    const key = keyInLink(link);
    const paperstageId = key ? idOf(key) : undefined;
    return claimRecord({
      email: answerText(answers, "email"),
      link,
      ...(paperstageId !== undefined && { paperstageId }),
      // The proof itself is a secret: a claim never holds it.
      ...(provedClaim(answers) && { proved: true }),
      ...(askedGallery(answers) && { gallery: true }),
      receivedAt: new Date(receivedAt).toISOString(),
      status: "new",
      notification: "pending",
    });
  },

  matches(
    entity: PaperstageClaim,
    { answers, receivedAt }: FormSubmission,
  ): boolean {
    const claim = header(entity.content);
    return (
      claim.email === answerText(answers, "email") &&
      claim.link === answerText(answers, "link") &&
      Date.parse(claim.receivedAt) === receivedAt
    );
  },

  notification: (entity: PaperstageClaim) =>
    header(entity.content).notification,

  withNotification(
    entity: PaperstageClaim,
    notification: "sent" | "failed",
  ): FormRecord {
    return claimRecord({ ...header(entity.content), notification });
  },

  handled: (entity: PaperstageClaim): boolean =>
    header(entity.content).status === "handled",

  alert(entity: PaperstageClaim, form: FormDefinition) {
    const claim = header(entity.content);
    const labels = new Map(formFields(form).map((f) => [f.id, f.label]));
    return {
      answers: [
        ...(claim.email !== undefined
          ? [{ label: labels.get("email") ?? "Email", value: claim.email }]
          : []),
        { label: labels.get("link") ?? "Link", value: claim.link },
      ],
      ...(claim.email !== undefined && { replyTo: claim.email }),
    };
  },

  inbox: {
    sourceId: "paperstage-claims",
    displayName: "Paperstage claims",
    label: "Paperstage claims",
    recordLabel: "Paperstage claim",
    /** Who claimed stays out of the list; only an admin reads the detail. */
    item(entity: PaperstageClaim): FormInboxItem {
      const claim = header(entity.content);
      return {
        title: "Paperstage claim",
        summary: claim.paperstageId
          ? claim.edited
            ? "A paperstage in the gallery was edited and needs review again."
            : claim.gallery
              ? `A visitor wants to keep a paperstage they made, and asks to show it in the gallery.${claim.editedAt ? " It was edited since they asked." : ""}`
              : "A visitor wants to keep a paperstage they made."
          : "A visitor claimed a link that names no paperstage.",
        // An edit makes it new again: there is something else to look at.
        receivedAt: claim.editedAt ?? claim.receivedAt,
      };
    },
    detail(entity: PaperstageClaim): string {
      const claim = header(entity.content);
      return `Email: ${claim.email ?? "none, not claimed"}\nLink: ${claim.link}\nPaperstage: ${claim.paperstageId ?? "none"}\nNotification: ${claim.notification}${claim.edited ? "\nGallery: edited, review again" : claim.gallery ? `\nGallery: asked${claim.editedAt ? ", edited since" : ""}` : ""}`;
    },
    withHandled(entity: PaperstageClaim): FormRecord {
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
  privacy: "How we handle your email",
};

/** A link from a paperstage's page fills in the link field. */
function linkDraft(url: URL): Record<string, string> {
  const key = keyInLink(url.searchParams.get("link") ?? "");
  return key ? { link: `${url.origin}${PASTE_PAGE_PATH}/${key}` } : {};
}

/**
 * The claim page's script: sends the proof with the claim, the token this
 * browser kept when it made the paperstage the link names. Only the brain gets
 * it, and keeps no copy: no page the brain serves and no address holds it.
 */
export const CLAIM_SCRIPT: string = `{
${OWNER_LOGIC}const form = document.querySelector('[data-form="paperstage-claim"] form');
const proof = document.createElement("input");
proof.type = "hidden";
proof.name = "${MADE_FIELD}";
form?.append(proof);
form?.addEventListener("submit", (event) => {
  event.preventDefault();
  const key = /${KEY_IN_LINK.source}/.exec(form.querySelector('[name="link"]').value.trim())?.[1];
  let made = [];
  try {
    made = JSON.parse(localStorage.getItem("paperstage-made") || "[]");
  } catch {}
  Promise.all((Array.isArray(made) ? made : []).map((token) => madeHere([token], key).then((yes) => (yes ? token : "")))).then((tokens) => {
    proof.value = tokens.find(Boolean) ?? "";
    form.submit();
  });
});
}
`;

/** The claim form as its visitor sees it: the proof is its script's to send, not theirs to fill in. */
const renderClaim: FormSectionRenderer = (form, options) =>
  `${renderForm(
    {
      ...form,
      steps: form.steps.map((step) => ({
        ...step,
        fields: step.fields.filter((field) => field.id !== MADE_FIELD),
      })),
    },
    options,
  )}<script>${CLAIM_SCRIPT}</script>`;

/** Keep a pasted paperstage: leave an email, and it no longer expires. */
export const CLAIM_FORM: BuiltInForm = {
  definition: {
    id: "paperstage-claim",
    target: "paperstage-claim",
    path: `${PASTE_PAGE_PATH}/claim`,
    privacy: PRIVACY_PATH,
    title: "Keep your paperstage",
    pageTitle: "Keep your paperstage",
    intro:
      "Leave your email and your paperstage no longer expires. Tick the box to ask {owner} to show it in the gallery of paperstages; it appears there once {owner} approves. {owner} gets your email with its link and may write to you about a brain of your own, where paperstages are written from your own notes.",
    submitLabel: "Keep it",
    thanks: {
      title: "Your paperstage is kept",
      body: "It no longer expires. Its link stays the same. If you asked to show it in the gallery, it appears there once approved.",
    },
    steps: [
      {
        fields: [
          {
            kind: "text",
            id: "link",
            label: "Your paperstage’s link",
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
          {
            kind: "choices",
            id: "gallery",
            label: "The gallery",
            options: [
              {
                value: "show",
                label: "Ask to show it in this site’s gallery of paperstages",
              },
            ],
          },
          {
            kind: "text",
            id: MADE_FIELD,
            label: "What this browser made it with",
            maxLength: 64,
          },
        ],
      },
    ],
    notify: { title: "A paperstage was claimed" },
  },
  copy: CLAIM_COPY,
  prefill: linkDraft,
  render: renderClaim,
  state: {
    admission: CLAIM_ADMISSION.namespace,
    storage: CLAIM_SLOTS.namespace,
  },
};

/** The address a claim was made with; none on a review to-do no one claimed. */
export function claimEmail(claim: PaperstageClaim): string | undefined {
  return header(claim.content).email;
}
