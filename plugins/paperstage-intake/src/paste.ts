import {
  FORM_COPY,
  answerText,
  formFields,
  type BuiltInForm,
  type FormCopy,
  type FormDefinition,
  type FormRecord,
  type FormSubmission,
  type FormTarget,
} from "@brains/forms";
import {
  STAGE_NAME,
  firstHeading,
  paperstageMetadataSchema,
  plainLabel,
  type PaperstageStage,
} from "@brains/paperstage-format";
import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import {
  PASTE_ADMISSION,
  PASTE_LIFETIME_DAYS,
  PASTE_MAX_LENGTH,
  EDITOR_PAGE_PATH,
  PASTE_PAGE_PATH,
  PASTE_SLOTS,
  idOf,
  keyOf,
} from "./state";
import { renderEditor } from "./editor";

const DAY_MS = 86_400_000;

export const pastedPaperstageSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"paperstage">;
    metadata: typeof paperstageMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("paperstage"),
  metadata: paperstageMetadataSchema,
});
export type PastedPaperstage = z.output<typeof pastedPaperstageSchema>;

/** A pasted outline without the frontmatter a visitor may have pasted with it. */
export function pastedBody(markdown: string): string {
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/^---\n[\s\S]*?\n---\n?/, "")
    .trim();
}

/** A field a pasted frontmatter states, read as a plain `key: value` line. */
function pastedField(markdown: string, key: string): string | undefined {
  const header = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1];
  const value = header
    ? new RegExp(`^${key}:\\s*["']?(.+?)["']?\\s*$`, "m").exec(header)?.[1]
    : undefined;
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

/** A pasted stage and paper, each kept when it is a well-formed name. */
function pastedLook(markdown: string): {
  stage?: PaperstageStage;
  paper?: string;
} {
  const look = (key: string): string | undefined => {
    const named = pastedField(markdown, key);
    return named !== undefined && STAGE_NAME.test(named) ? named : undefined;
  };
  const stage = look("stage");
  const paper = look("paper");
  return {
    ...(stage !== undefined && { stage }),
    ...(paper !== undefined && { paper }),
  };
}

/** The title a body names by its headings, when no frontmatter names one. */
export function headingTitle(body: string): string {
  return (
    plainLabel(firstHeading(body) ?? /^##\s+(.+)$/m.exec(body)?.[1] ?? "") ||
    "Untitled"
  );
}

/** What a pasted outline says of itself: its title, and its stage and paper when well-formed. */
export function pastedHeader(markdown: string): {
  title: string;
  stage?: PaperstageStage;
  paper?: string;
} {
  return {
    title: pastedField(markdown, "title") ?? headingTitle(pastedBody(markdown)),
    ...pastedLook(markdown),
  };
}

function expiry(receivedAt: number): string {
  return new Date(receivedAt + PASTE_LIFETIME_DAYS * DAY_MS).toISOString();
}

/**
 * Pasted paperstage, as the try-it form produces them: a `paperstage` record the
 * paperstage package renders, restricted (kept off every list, sitemap and
 * public search), named by an unguessable key, and gone after its lifetime
 * unless claimed. A paste alerts no one.
 */
export const pastedPaperstageTarget: FormTarget<PastedPaperstage> = {
  entityType: "paperstage",
  schema: pastedPaperstageSchema,

  refuse(form: FormDefinition): string | undefined {
    const fields = formFields(form);
    if (fields.length !== 1 || fields[0]?.id !== "markdown")
      return `Form "${form.id}": a pasted paperstage holds one field, "markdown"`;
    if (fields[0].kind !== "longText" || !fields[0].required)
      return `Form "${form.id}": "markdown" is long text, required`;
    if (form.notify.enabled)
      return `Form "${form.id}": a pasted paperstage alerts no one`;
    if (form.report)
      return `Form "${form.id}": a pasted paperstage has no report`;
    return undefined;
  },

  record({ answers, receivedAt }: FormSubmission): FormRecord {
    const markdown = answerText(answers, "markdown");
    return {
      content: pastedBody(markdown),
      metadata: paperstageMetadataSchema.parse({
        ...pastedHeader(markdown),
        slug: "pasted",
        status: "draft",
        expiresAt: expiry(receivedAt),
      }),
    };
  },

  matches(
    entity: PastedPaperstage,
    { answers, receivedAt }: FormSubmission,
  ): boolean {
    return (
      entity.content.trim() === pastedBody(answerText(answers, "markdown")) &&
      entity.metadata.expiresAt === expiry(receivedAt)
    );
  },

  notification: () => "none",
  withNotification: (entity: PastedPaperstage): FormRecord => ({
    content: entity.content,
    metadata: entity.metadata,
  }),
  handled: () => true,
  alert: () => ({ answers: [] }),
};

export const PASTE_COPY: FormCopy = {
  ...FORM_COPY,
  denials: {
    ...FORM_COPY.denials,
    "invalid-submission": `Paste an outline of at most ${PASTE_MAX_LENGTH.toLocaleString("en-US")} characters.`,
    // Either way the page comes back with the outline and without its token,
    // so making it again asks for a new one.
    "invalid-token":
      "This page had expired. Your outline is still here: press Create share link again.",
    "submission-conflict":
      "An earlier version of this outline was already sent. Press Create share link again to send this one.",
    capacity:
      "There’s no room for new paperstages right now. Please try again later.",
  },
  paused: {
    title: "Paperstages are paused",
    body: "New paperstages can’t be made right now. Please try again later.",
  },
  refusedTitle: "Paperstage unavailable",
};

/** The try-it page: paste an outline, get a link. */
export const PASTE_FORM: BuiltInForm = {
  definition: {
    id: "paperstage-paste",
    target: "paperstage",
    path: EDITOR_PAGE_PATH,
    title: "Write one",
    pageTitle: "Write a talk — Paperstage",
    intro: `Paste a markdown outline and get a link to present or send. Each \`##\` heading is a screen; a \`###\` under it is detail behind it. \`<!-- .screen: role="context" -->\` keeps a screen on stage, \`role="counter"\` turns it over at \`<!-- .back -->\`. The paperstage is kept for ${PASTE_LIFETIME_DAYS} days unless you claim it.`,
    submitLabel: "Create share link",
    thanks: { title: "Your paperstage is ready" },
    steps: [
      {
        fields: [
          {
            kind: "longText",
            id: "markdown",
            label: "Your outline, in markdown",
            required: true,
            maxLength: PASTE_MAX_LENGTH,
          },
        ],
      },
    ],
    notify: { enabled: false },
  },
  copy: PASTE_COPY,
  state: {
    admission: PASTE_ADMISSION.namespace,
    storage: PASTE_SLOTS.namespace,
  },
  // An editor: the outline beside the stage that plays it.
  render: renderEditor,
  // Its token comes at Make, so opening the editor counts against no limit.
  tokenAt: "save",
  // `?edit=<key>`: the editor opens on that paperstage, to save over it.
  prefill: (url: URL): Record<string, string> => {
    const key = url.searchParams.get("edit") ?? "";
    return idOf(key) ? { edit: key } : {};
  },
  // Straight to the new paperstage, which shows its link.
  saved: (id: string): string => {
    const key = keyOf(id);
    return key ? `${PASTE_PAGE_PATH}/${key}?new=1` : EDITOR_PAGE_PATH;
  },
};
