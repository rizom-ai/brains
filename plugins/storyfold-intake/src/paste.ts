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
  storyfoldMetadataSchema,
  plainLabel,
  type StoryfoldStage,
} from "@brains/storyfold-format";
import { baseEntityParserSchema } from "@brains/sdk/internal/entity-runtime";
import { z } from "@brains/utils/zod";
import {
  PASTE_ADMISSION,
  PASTE_LIFETIME_DAYS,
  PASTE_MAX_LENGTH,
  PASTE_PAGE_PATH,
  PASTE_SLOTS,
  keyOf,
} from "./state";

const DAY_MS = 86_400_000;

export const pastedStoryfoldSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"storyfold">;
    metadata: typeof storyfoldMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("storyfold"),
  metadata: storyfoldMetadataSchema,
});
export type PastedStoryfold = z.output<typeof pastedStoryfoldSchema>;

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

/** A pasted stage, and a backdrop a visitor can have: no images to upload. */
function pastedLook(markdown: string): {
  stage?: StoryfoldStage;
  backdrop?: string;
} {
  const named = pastedField(markdown, "stage");
  const stage =
    named !== undefined && STAGE_NAME.test(named) ? named : undefined;
  const backdrop = pastedField(markdown, "backdrop");
  return {
    ...(stage !== undefined && { stage }),
    ...((backdrop === "none" || backdrop === "ridges") && { backdrop }),
  };
}

function expiry(receivedAt: number): string {
  return new Date(receivedAt + PASTE_LIFETIME_DAYS * DAY_MS).toISOString();
}

/**
 * Pasted storyfold, as the try-it form produces them: a `storyfold` record the
 * storyfold package renders, restricted (kept off every list, sitemap and
 * public search), named by an unguessable key, and gone after its lifetime
 * unless claimed. A paste alerts no one.
 */
export const pastedStoryfoldTarget: FormTarget<PastedStoryfold> = {
  entityType: "storyfold",
  schema: pastedStoryfoldSchema,

  refuse(form: FormDefinition): string | undefined {
    const fields = formFields(form);
    if (fields.length !== 1 || fields[0]?.id !== "markdown")
      return `Form "${form.id}": a pasted storyfold holds one field, "markdown"`;
    if (fields[0].kind !== "longText" || !fields[0].required)
      return `Form "${form.id}": "markdown" is long text, required`;
    if (form.notify.enabled)
      return `Form "${form.id}": a pasted storyfold alerts no one`;
    if (form.report)
      return `Form "${form.id}": a pasted storyfold has no report`;
    return undefined;
  },

  record({ answers, receivedAt }: FormSubmission): FormRecord {
    const markdown = answerText(answers, "markdown");
    const body = pastedBody(markdown);
    const title =
      pastedField(markdown, "title") ??
      plainLabel(firstHeading(body) ?? /^##\s+(.+)$/m.exec(body)?.[1] ?? "");
    return {
      content: body,
      metadata: storyfoldMetadataSchema.parse({
        title: title || "Untitled",
        slug: "pasted",
        status: "draft",
        expiresAt: expiry(receivedAt),
        ...pastedLook(markdown),
      }),
    };
  },

  matches(
    entity: PastedStoryfold,
    { answers, receivedAt }: FormSubmission,
  ): boolean {
    return (
      entity.content.trim() === pastedBody(answerText(answers, "markdown")) &&
      entity.metadata.expiresAt === expiry(receivedAt)
    );
  },

  notification: () => "none",
  withNotification: (entity: PastedStoryfold): FormRecord => ({
    content: entity.content,
    metadata: entity.metadata,
  }),
  handled: () => true,
  alert: () => ({ answers: [] }),
};

const EXAMPLE = `# How a brain works

What you know, as plain files, working for you.

## Your knowledge, as files you own

<!-- .screen: role="context" -->

Notes, essays and decisions in markdown, on your own server.

## A brain reads them

It answers, publishes and represents you, in your own voice.

### What runs underneath

MCP for your own agents, A2A for other brains, any model.

## Rented, or owned

<!-- .screen: role="counter" -->

A platform keeps your knowledge, and you rent access to it.

<!-- .back -->

Your files stay yours. Move them, read them, run them anywhere.
`;

export const PASTE_COPY: FormCopy = {
  ...FORM_COPY,
  denials: {
    ...FORM_COPY.denials,
    "invalid-submission": `Paste an outline of at most ${PASTE_MAX_LENGTH.toLocaleString("en-US")} characters.`,
    "invalid-token":
      "This page has expired. Copy your outline before opening it again.",
    capacity:
      "There’s no room for new storyfold right now. Please try again later.",
  },
  paused: {
    title: "Storyfold are paused",
    body: "New storyfold can’t be made right now. Please try again later.",
  },
  refusedTitle: "Storyfold unavailable",
};

/** The try-it page: paste an outline, get a link. */
export const PASTE_FORM: BuiltInForm = {
  definition: {
    id: "storyfold-paste",
    target: "storyfold",
    path: `${PASTE_PAGE_PATH}/new`,
    title: "Make a storyfold",
    pageTitle: "Make a storyfold",
    intro: `Paste a markdown outline and get a link to present or send. Each \`##\` heading is a screen; a \`###\` under it is detail behind it. \`<!-- .screen: role="context" -->\` keeps a screen on stage, \`role="counter"\` turns it over at \`<!-- .back -->\`. The storyfold is kept for ${PASTE_LIFETIME_DAYS} days unless you claim it. Start from the example.`,
    submitLabel: "Make the storyfold",
    thanks: { title: "Your storyfold is ready" },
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
  prefill: () => ({ markdown: EXAMPLE }),
  state: {
    admission: PASTE_ADMISSION.namespace,
    storage: PASTE_SLOTS.namespace,
  },
  // Straight to the new storyfold, which shows its link.
  saved: (id: string): string => {
    const key = keyOf(id);
    return key ? `${PASTE_PAGE_PATH}/${key}?new=1` : `${PASTE_PAGE_PATH}/new`;
  },
};
