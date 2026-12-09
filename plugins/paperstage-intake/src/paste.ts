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
  CUTOUT_SETS,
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
  PASTE_PAGE_PATH,
  PASTE_SLOTS,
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

/** The drawn pieces a backdrop may name: the brain serves them, nothing is uploaded. */
const PIECE_IDS: ReadonlySet<string> = new Set(
  CUTOUT_SETS.flatMap((set) => set.pieces.map((piece) => piece.id)),
);

/** A pasted stage, and a backdrop a visitor can have: ridges, none, or a drawn piece. */
function pastedLook(markdown: string): {
  stage?: PaperstageStage;
  backdrop?: string;
} {
  const named = pastedField(markdown, "stage");
  const stage =
    named !== undefined && STAGE_NAME.test(named) ? named : undefined;
  const backdrop = pastedField(markdown, "backdrop");
  return {
    ...(stage !== undefined && { stage }),
    ...(backdrop !== undefined &&
      (backdrop === "none" ||
        backdrop === "ridges" ||
        PIECE_IDS.has(backdrop)) && { backdrop }),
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
    const body = pastedBody(markdown);
    const title =
      pastedField(markdown, "title") ??
      plainLabel(firstHeading(body) ?? /^##\s+(.+)$/m.exec(body)?.[1] ?? "");
    return {
      content: body,
      metadata: paperstageMetadataSchema.parse({
        title: title || "Untitled",
        slug: "pasted",
        status: "draft",
        expiresAt: expiry(receivedAt),
        ...pastedLook(markdown),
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
    path: `${PASTE_PAGE_PATH}/new`,
    title: "Make a paperstage",
    pageTitle: "Make a paperstage",
    intro: `Paste a markdown outline and get a link to present or send. Each \`##\` heading is a screen; a \`###\` under it is detail behind it. \`<!-- .screen: role="context" -->\` keeps a screen on stage, \`role="counter"\` turns it over at \`<!-- .back -->\`. The paperstage is kept for ${PASTE_LIFETIME_DAYS} days unless you claim it. Start from the example.`,
    submitLabel: "Make the paperstage",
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
  prefill: () => ({ markdown: EXAMPLE }),
  state: {
    admission: PASTE_ADMISSION.namespace,
    storage: PASTE_SLOTS.namespace,
  },
  // An editor: the outline beside the stage that plays it.
  render: renderEditor,
  // Straight to the new paperstage, which shows its link.
  saved: (id: string): string => {
    const key = keyOf(id);
    return key ? `${PASTE_PAGE_PATH}/${key}?new=1` : `${PASTE_PAGE_PATH}/new`;
  },
};
