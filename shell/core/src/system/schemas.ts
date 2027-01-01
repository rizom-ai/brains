import { canonicalContentVisibilitySchema } from "@brains/entity-service";
import { brainNameSchema } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { isRecord } from "@brains/utils/is-record";

type StrictObjectSchema<Shape extends z.ZodRawShape> = ReturnType<
  z.ZodObject<Shape>["strict"]
>;

// ── Input schemas ──

type SearchScopeInputSchema = z.ZodDiscriminatedUnion<
  [
    StrictObjectSchema<{ kind: z.ZodLiteral<"all"> }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"type">;
      entityType: z.ZodString;
    }>,
  ],
  "kind"
>;

const searchScopeInputSchema: SearchScopeInputSchema = z.discriminatedUnion(
  "kind",
  [
    z
      .object({ kind: z.literal("all") })
      .strict()
      .describe("Search across all entity types"),
    z
      .object({
        kind: z.literal("type"),
        entityType: z.string().min(1).describe("Entity type to search"),
      })
      .strict()
      .describe("Search within one entity type"),
  ],
);

const includeHistory: z.ZodOptional<z.ZodBoolean> = z
  .boolean()
  .optional()
  .describe(
    "Include superseded records and frozen applications when asked about history or what was sent. Label historical results and name the replacement when available.",
  );

export const searchInputSchema: z.ZodObject<{
  query: z.ZodString;
  scope: typeof searchScopeInputSchema;
  limit: z.ZodOptional<z.ZodNumber>;
  minScore: z.ZodOptional<z.ZodNumber>;
  includeUngenerated: z.ZodOptional<z.ZodBoolean>;
  includeHistory: typeof includeHistory;
}> = z.object({
  query: z.string().describe("Search term"),
  scope: searchScopeInputSchema.describe(
    "Structured search scope. Use { kind: 'all' } for broad search across all entity types. Use { kind: 'type', entityType } only when the user asks for a specific entity type.",
  ),
  limit: z.number().optional().describe("Maximum number of results"),
  minScore: z
    .number()
    .min(0)
    .optional()
    .describe(
      "Minimum relevance score. Default is 0.5; lower it only for exploratory or loose recall when weak candidates are acceptable.",
    ),
  includeUngenerated: z
    .boolean()
    .optional()
    .describe("Include queued/failed generation stubs in results"),
  includeHistory,
});

export const getInputSchema: z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  part: z.ZodOptional<z.ZodEnum<{ full: "full"; body: "body" }>>;
}> = z.object({
  entityType: z.string().describe("Entity type"),
  id: z.string().describe("Entity ID, slug, or title"),
  part: z
    .enum(["full", "body"])
    .optional()
    .describe(
      "full (default) returns the stored Markdown including frontmatter; body returns only the Markdown body, without frontmatter, for requests to show or copy the body verbatim.",
    ),
});

export const listInputSchema: z.ZodObject<{
  entityType: z.ZodString;
  status: z.ZodOptional<z.ZodString>;
  limit: z.ZodOptional<z.ZodNumber>;
  includeHistory: typeof includeHistory;
}> = z.object({
  entityType: z.string().describe("Entity type to list"),
  status: z
    .string()
    .optional()
    .describe(
      "Filter by status. Omit unless the user asks for a known status; do not invent generic statuses. For wish statuses: new, planned, in-progress, done, declined.",
    ),
  limit: z
    .number()
    .optional()
    .describe("Maximum number of results (default: 20)"),
  includeHistory,
});

const uploadIdInputSchema: z.ZodString = z
  .string()
  .min(1)
  .describe("Upload id from the conversation's upload refs");

// Models fill unused optional fields with empty strings, so an empty string
// here means omitted rather than an invalid call.
export const userMessageSourceInputSchema: StrictObjectSchema<{
  kind: z.ZodLiteral<"user-message">;
  messageId: z.ZodOptional<z.ZodString>;
  boundaryMode: z.ZodOptional<
    z.ZodEnum<{
      literal: "literal";
      lines: "lines";
      frontmatter: "frontmatter";
    }>
  >;
  startAfter: z.ZodOptional<z.ZodString>;
  endBefore: z.ZodOptional<z.ZodString>;
  contentHash: z.ZodOptional<z.ZodString>;
}> = z
  .object({
    kind: z
      .literal("user-message")
      .describe(
        "Use verbatim text already supplied by the user. The server reads the stored message; do not copy its body into tool arguments.",
      ),
    messageId: z
      .string()
      .optional()
      .describe(
        "Stored user message ID in this conversation; omit for the latest user message.",
      ),
    boundaryMode: z
      .enum(["literal", "lines", "frontmatter"])
      .optional()
      .describe(
        "Use lines for standalone delimiter lines: supply marker text without newline characters. The server excludes the opening line and its line ending, and stops at the start of the closing line, preserving every byte between them, including final newlines. Omit or use literal for inline text boundaries. Use frontmatter when the pasted text opens with a --- frontmatter block: the saved text starts at its opening fence, so no startAfter is needed.",
      ),
    startAfter: z
      .string()
      .optional()
      .describe(
        "Exact unique opening boundary, excluded from saved text; never a --- fence (use boundaryMode frontmatter). In lines mode, supply the whole marker line WITHOUT newline characters. In literal mode, supply the exact prefix to exclude. Omit to start at the beginning of the message.",
      ),
    endBefore: z
      .string()
      .optional()
      .describe(
        "Omit when the content runs to the end of the message. Otherwise the exact unique closing boundary, excluded from saved text; never a --- fence (use boundaryMode frontmatter). In lines mode, supply the whole marker line WITHOUT newline characters; preceding content newlines are preserved. In literal mode, supply the exact suffix to exclude.",
      ),
    contentHash: z
      .string()
      .optional()
      .describe(
        "Internal source hash returned with the confirmation; omit on the initial request.",
      ),
  })
  .strict();

const uploadTransformSchema: z.ZodEnum<{
  "extract-markdown": "extract-markdown";
  preserve: "preserve";
}> = z
  .enum(["extract-markdown", "preserve"])
  .describe(
    "extract-markdown imports upload text into a note-like entity; preserve saves raw uploaded bytes via the registered upload-save handler and derives the durable entity type from media type. Use preserve only for explicit file/document preservation, not for saving an assistant summary response.",
  );

type UploadsSourceInputSchema = StrictObjectSchema<{
  kind: z.ZodLiteral<"uploads">;
  items: z.ZodArray<
    StrictObjectSchema<{
      id: typeof uploadIdInputSchema;
      transform: typeof uploadTransformSchema;
      title: z.ZodOptional<z.ZodString>;
      fields: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    }>
  >;
}>;

/** Several uploads saved from one request under one confirmation. */
export const uploadsSourceInputSchema: UploadsSourceInputSchema = z
  .object({
    kind: z
      .literal("uploads")
      .describe(
        "Keep several uploaded files from one request: one call listing every attached file, never one call per file; entityType names the note type for extract-markdown files, or another type such as post.",
      ),
    items: z
      .array(
        z.strictObject(
          {
            id: uploadIdInputSchema,
            transform: uploadTransformSchema,
            title: z
              .string()
              .optional()
              .describe("Only a title the user named for this file."),
            fields: z
              .record(z.string(), z.unknown())
              .optional()
              .describe(
                "Frontmatter the user stated for this file alone, such as the date and address it was first published at: { publishedAt, canonicalUrl }; facts shared by every file go in the top-level fields.",
              ),
          },
          {
            error: (issue) =>
              issue.code === "unrecognized_keys" &&
              issue.keys.includes("upload")
                ? "Each file is `{ id, transform }`; its `upload` object was removed."
                : undefined,
          },
        ),
      )
      .min(2)
      .max(20),
  })
  .strict();

export const createPreferredSourceInputSchema: z.ZodDiscriminatedUnion<
  [
    StrictObjectSchema<{
      kind: z.ZodLiteral<"text">;
      content: z.ZodString;
    }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"document">;
      document: z.ZodString;
    }>,
    typeof userMessageSourceInputSchema,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"url">;
      url: z.ZodString;
    }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"upload">;
      id: typeof uploadIdInputSchema;
      transform: z.ZodEnum<{
        "extract-markdown": "extract-markdown";
        preserve: "preserve";
      }>;
    }>,
    UploadsSourceInputSchema,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"prior-response">;
      messageId: z.ZodOptional<z.ZodString>;
      startsWith: z.ZodOptional<z.ZodString>;
    }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"entity">;
      entityType: z.ZodString;
      entityId: z.ZodString;
    }>,
  ],
  "kind"
> = z.discriminatedUnion("kind", [
  z
    .object({
      kind: z
        .literal("text")
        .describe(
          "Store exact/direct user-provided content without generation",
        ),
      content: z
        .string()
        .min(1)
        .describe(
          "Literal body text for a direct save request without a stored user-message source. It is stored as the body and never read for frontmatter: state frontmatter in `fields`, or use source.kind document. For pasted text already in this conversation, prefer source.kind user-message with exact boundaries instead of reproducing the body here.",
        ),
    })
    .strict(),
  z
    .object({
      kind: z
        .literal("document")
        .describe(
          "Store a whole Markdown document you hold: its --- frontmatter block and its body. The frontmatter is read as the entity's fields.",
        ),
      document: z
        .string()
        .min(1)
        .describe(
          "The whole document, opening with its --- frontmatter block. For a pasted document already in this conversation, prefer source.kind user-message with boundaryMode frontmatter.",
        ),
    })
    .strict(),
  userMessageSourceInputSchema,
  z
    .object({
      kind: z
        .literal("url")
        .describe("Create URL/domain-backed entities such as links"),
      url: z
        .string()
        .min(1)
        .describe(
          "URL or domain to create from; preserve a bare domain as provided instead of adding a scheme.",
        ),
    })
    .strict(),
  z.strictObject(
    {
      kind: z
        .literal("upload")
        .describe(
          "Use extract-markdown to import upload text into a note, or preserve only when the user explicitly wants to save the uploaded file/document bytes themselves. Do not use for saving a previous assistant summary about an upload; use prior-response for that.",
        ),
      id: uploadIdInputSchema,
      transform: uploadTransformSchema,
    },
    {
      error: (issue) =>
        issue.code === "unrecognized_keys" && issue.keys.includes("upload")
          ? 'The upload id goes in `source.id`: `{ kind: "upload", id, transform }`; `source.upload` was removed.'
          : undefined,
    },
  ),
  uploadsSourceInputSchema,
  z
    .object({
      kind: z
        .literal("prior-response")
        .describe(
          "Save a previous assistant response as durable content, especially an assistant summary or answer about an upload.",
        ),
      messageId: z
        .string()
        .min(1)
        .optional()
        .describe("Stored assistant message ID; omit for latest savable"),
      startsWith: z
        .string()
        .min(1)
        .optional()
        .describe(
          "The opening words of the response, copied exactly, to save one that is not the latest, such as 'your first answer'; omit for latest savable",
        ),
    })
    .strict(),
  z
    .object({
      kind: z
        .literal("entity")
        .describe(
          "Reuse an existing entity's text verbatim, without its frontmatter, as a new entity of another type ('turn my note X into a post'). For new text written from a source, use system_generate prompt-from-source.",
        ),
      entityType: z
        .string()
        .min(1)
        .describe("Source entity type, such as note"),
      entityId: z
        .string()
        .min(1)
        .describe(
          "Source entity ID, slug, or exact title copied from the user's request or a prior tool result",
        ),
    })
    .strict(),
]);

type EntityRefInputSchema = StrictObjectSchema<{
  entityType: z.ZodString;
  entityId: z.ZodString;
}>;

type GenerateOperationInputSchema = z.ZodDiscriminatedUnion<
  [
    StrictObjectSchema<{
      kind: z.ZodLiteral<"prompt">;
      entityType: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
      prompt: z.ZodString;
    }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"prompt-from-source">;
      entityType: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
      source: EntityRefInputSchema;
      additionalSourceIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
      prompt: z.ZodOptional<z.ZodString>;
    }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"standalone-image">;
      title: z.ZodOptional<z.ZodString>;
      prompt: z.ZodString;
    }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"cover-image">;
      target: EntityRefInputSchema;
      title: z.ZodOptional<z.ZodString>;
      prompt: z.ZodString;
    }>,
    StrictObjectSchema<{
      kind: z.ZodLiteral<"attachment">;
      source: EntityRefInputSchema;
      attachmentType: z.ZodString;
      title: z.ZodOptional<z.ZodString>;
      replace: z.ZodOptional<z.ZodBoolean>;
    }>,
  ],
  "kind"
>;

export const generateOperationInputSchema: GenerateOperationInputSchema =
  z.discriminatedUnion("kind", [
    z
      .object({
        kind: z
          .literal("prompt")
          .describe(
            "A new non-image entity from a broad prompt; this branch has no source field.",
          ),
        entityType: z
          .string()
          .min(1)
          .describe(
            "Entity type to generate from the prompt. Do not use image here; use standalone-image or cover-image.",
          ),
        title: z.string().optional().describe("Title for the generated entity"),
        prompt: z
          .string()
          .min(1)
          .describe(
            "Prompt for creating new generated content, written from the user's request without added voice, tone or engagement directions; the style guide supplies the voice.",
          ),
      })
      .strict(),
    z
      .object({
        kind: z
          .literal("prompt-from-source")
          .describe(
            "A new non-image entity grounded in a resolved existing entity, such as a newsletter from a blog post.",
          ),
        entityType: z
          .string()
          .min(1)
          .describe(
            "Entity type to generate from the source and prompt. Do not use image here; use standalone-image or cover-image.",
          ),
        title: z.string().optional().describe("Title for the generated entity"),
        source: z
          .object({
            entityType: z
              .string()
              .min(1)
              .describe(
                "Resolved content source entity type, such as post for a newsletter from a blog post. Do not use brain-character or anchor-profile.",
              ),
            entityId: z
              .string()
              .min(1)
              .describe(
                "Resolved source entity ID from a prior tool result or typed entity ref.",
              ),
          })
          .strict()
          .describe(
            "The resolved existing entity that grounds this generation.",
          ),
        additionalSourceIds: z
          .array(z.string().min(1))
          .optional()
          .describe("More source IDs of the same type."),
        prompt: z
          .string()
          .min(1)
          .optional()
          .describe(
            "Direction from the user's request, without added voice, tone or engagement directions; the style guide supplies the voice. Omit if none is given.",
          ),
      })
      .strict(),
    z
      .object({
        kind: z
          .literal("standalone-image")
          .describe(
            "An unattached image; never a substitute for a requested cover.",
          ),
        title: z.string().optional().describe("Title for the generated image"),
        prompt: z
          .string()
          .min(1)
          .describe(
            "Prompt for creating an unattached image. Not for cover images requested for a generated post/entity.",
          ),
      })
      .strict(),
    z
      .object({
        kind: z
          .literal("cover-image")
          .describe(
            "An image attached as coverImageId to an existing entity whose real id is known.",
          ),
        target: z
          .object({
            entityType: z
              .string()
              .min(1)
              .describe(
                "Existing target entity type. Use the actual type of the entity being covered: social-post for LinkedIn/social posts, post for blog posts, etc.",
              ),
            entityId: z
              .string()
              .min(1)
              .describe(
                "Existing target entity ID from a prior tool result or typed entity ref",
              ),
          })
          .strict()
          .describe(
            "Existing entity that should receive the generated coverImageId",
          ),
        title: z.string().optional().describe("Title for the generated image"),
        prompt: z
          .string()
          .min(1)
          .describe("Prompt for creating the cover image"),
      })
      .strict(),
    z
      .object({
        kind: z
          .literal("attachment")
          .describe(
            "Generate a deterministic durable artifact from an existing entity attachment provider",
          ),
        source: z
          .object({
            entityType: z.string().min(1).describe("Source entity type"),
            entityId: z
              .string()
              .min(1)
              .describe(
                "Canonical source entity ID from a prior tool result or typed entity ref",
              ),
          })
          .strict()
          .describe(
            "The resolved existing entity whose attachment provider renders the artifact.",
          ),
        attachmentType: z
          .string()
          .min(1)
          .describe(
            'Source artifact type such as "carousel", "printable", or "og-image"',
          ),
        title: z
          .string()
          .optional()
          .describe("Title for the generated artifact"),
        replace: z
          .boolean()
          .optional()
          .describe(
            "Set true for regenerate, replace, refresh, or update requests so a deterministic artifact is regenerated instead of reused",
          ),
      })
      .strict(),
  ]);

/** What a write says of the other brains' words it is made from. */
const peerContentInputShape: {
  keepHere: z.ZodOptional<z.ZodLiteral<true>>;
  writtenFrom: z.ZodOptional<z.ZodArray<typeof brainNameSchema>>;
} = {
  keepHere: z
    .literal(true)
    .optional()
    .describe(
      "Only once the person chose that this public entry stays in this brain, off the site",
    ),
  writtenFrom: z
    .array(brainNameSchema)
    .max(50)
    .optional()
    .describe(
      "Domains earlier results named in fromBrains, when this is written from them",
    ),
};

export const createInputSchema: StrictObjectSchema<{
  entityType: z.ZodString;
  title: z.ZodOptional<z.ZodString>;
  visibility: z.ZodOptional<typeof canonicalContentVisibilitySchema>;
  source: typeof createPreferredSourceInputSchema;
  fields: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  replace: z.ZodOptional<z.ZodBoolean>;
  keepHere: z.ZodOptional<z.ZodLiteral<true>>;
  writtenFrom: z.ZodOptional<z.ZodArray<z.ZodString>>;
  confirmed: z.ZodOptional<z.ZodLiteral<true>>;
  confirmationToken: z.ZodOptional<z.ZodString>;
}> = z
  .object({
    entityType: z
      .string()
      .describe(
        "Entity type to create. Use wish for explicitly saved or tracked unmet requested capabilities or outcomes.",
      ),
    title: z
      .string()
      .optional()
      .describe(
        "Title for a new entity. For an upload, give only a title the user named; otherwise leave it out, so the first heading of the file titles it. Leave it out when saving several uploads: each item in source.items takes its own title.",
      ),
    visibility: canonicalContentVisibilitySchema
      .optional()
      .describe(
        "Content visibility. Omit unless the user says who may read it: the entry then starts where its type does, which is public for most types when the caller may publish them, and shared when not. Use shared for team/collaborator content readable by Trusted and Admin callers. Use restricted for private/admin-only content.",
      ),
    source: createPreferredSourceInputSchema.describe(
      "Concrete source selector. Use exactly one source branch. For AI generation or source-derived artifacts, use system_generate instead.",
    ),
    fields: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(
        "Frontmatter for facts the user states outside the source text, e.g. a post first published elsewhere: { status: 'published', publishedAt: '2025-03-12', canonicalUrl }; the section a doc goes in, named exactly as the user names it: { section }; the year a project began: { year }. Never copy values from the text or its frontmatter; omit when nothing extra is stated.",
      ),
    replace: z.boolean().optional().describe("Create a new copy intentionally"),
    ...peerContentInputShape,
    confirmed: z.literal(true).optional().describe("Confirm the creation"),
    confirmationToken: z
      .string()
      .optional()
      .describe(
        "Internal confirmation token returned by the confirmation flow",
      ),
  })
  .strict();

export const generateInputSchema: StrictObjectSchema<{
  operation: typeof generateOperationInputSchema;
  keepHere: z.ZodOptional<z.ZodLiteral<true>>;
  writtenFrom: z.ZodOptional<z.ZodArray<z.ZodString>>;
  confirmed: z.ZodOptional<z.ZodLiteral<true>>;
  confirmationToken: z.ZodOptional<z.ZodString>;
}> = z
  .object({
    operation: generateOperationInputSchema.describe(
      "Exactly one generation operation.",
    ),
    ...peerContentInputShape,
    confirmed: z.literal(true).optional().describe("Confirm generation"),
    confirmationToken: z
      .string()
      .optional()
      .describe(
        "Internal confirmation token returned by the confirmation flow",
      ),
  })
  .strict();

export const contentEditSchema: z.ZodObject<{
  oldText: z.ZodString;
  newText: z.ZodString;
}> = z
  .object({
    oldText: z
      .string()
      .min(1)
      .describe(
        "Exact text occurring once in the original stored Markdown. Include enough context to be unique.",
      ),
    newText: z
      .string()
      .describe("Literal replacement text; empty string deletes oldText."),
  })
  .strict();

export type ContentEdit = z.output<typeof contentEditSchema>;

type UpdateOperationInputSchema = StrictObjectSchema<{
  fields: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
  content: z.ZodOptional<z.ZodString>;
  document: z.ZodOptional<z.ZodString>;
  edits: z.ZodOptional<z.ZodArray<typeof contentEditSchema>>;
  source: z.ZodOptional<typeof userMessageSourceInputSchema>;
}>;

export const exactlyOneUpdateOperation =
  "An update operation is exactly one of `fields`, `content`, `document`, `edits` or `source`.";

/** Exactly one operation, named by the one field it carries. */
export const updateOperationInputSchema: UpdateOperationInputSchema = z
  .strictObject(
    {
      fields: z
        .record(z.string(), z.unknown())
        .optional()
        .describe(
          "Update partial frontmatter or metadata fields. Partial frontmatter fields to update. Use this for status, title, coverImageId, ogImageId, and metadata changes such as approving an agent. To set an existing image as an entity cover, set coverImageId to that image id. To remove or clear a cover image, set coverImageId to null, not an empty string. Do not use fields for anchor-profile; anchor-profile updates require the document operation.",
        ),
      content: z
        .string()
        .optional()
        .describe(
          "Replace the body. Full replacement body text you wrote yourself, stored literally under the stored frontmatter, which is kept. It is never read for frontmatter: text that opens with a --- block is stored as body text. To change frontmatter, use fields; to replace frontmatter and body together, use document. When the user supplied the replacement text, use the source operation instead of copying it here. For small changes, use the edits operation instead of regenerating the whole body.",
        ),
      document: z
        .string()
        .optional()
        .describe(
          "Replace the whole stored document: its --- frontmatter block and its body, as you wrote them. The frontmatter is read as the entity's fields and replaces the stored frontmatter. Use only when frontmatter and body change together; for a body alone use content, for fields alone use fields.",
        ),
      edits: z
        .array(contentEditSchema)
        .min(1)
        .max(50)
        .optional()
        .describe(
          "Apply exact text replacements to the stored Markdown. Preferred for small content edits, especially long notes. Exact, unique, non-overlapping replacements matched against the original Markdown, applied atomically after confirmation. Fetch the entity first; an upload ref marked saved already holds its text, so edit that note without fetching it. Unchanged text is preserved without regeneration.",
        ),
      source: userMessageSourceInputSchema
        .optional()
        .describe(
          "Replace the stored Markdown with user-supplied text. Full replacement taken verbatim from a user message, for large rewrites the user supplied. Select the text with exact boundaries instead of copying it into content. The selected text replaces the body and keeps the stored frontmatter; only text selected with boundaryMode frontmatter is a whole document, whose frontmatter replaces the stored one.",
        ),
    },
    {
      error: (issue) => {
        if (issue.code !== "unrecognized_keys") return undefined;
        if (issue.keys.includes("kind"))
          return isRecord(issue.input) && issue.input["kind"] === "user-message"
            ? 'A user-message source is the source operation: put it under `source`, as in `{ source: { kind: "user-message", ... } }`.'
            : "An update operation has no `kind`: name it by its field, as in `{ edits: [...] }`.";
        return `Unrecognized key ${issue.keys.map((key) => `"${key}"`).join(", ")}: ${exactlyOneUpdateOperation}`;
      },
    },
  )
  .refine(
    (operation) =>
      [
        operation.fields,
        operation.content,
        operation.document,
        operation.edits,
        operation.source,
      ].filter((field) => field !== undefined).length === 1,
    { message: exactlyOneUpdateOperation },
  )
  .describe(exactlyOneUpdateOperation);

export type UpdateOperationInput = z.output<typeof updateOperationInputSchema>;

export const updateInputSchema: StrictObjectSchema<{
  entityType: z.ZodString;
  id: z.ZodString;
  operation: typeof updateOperationInputSchema;
  keepHere: z.ZodOptional<z.ZodLiteral<true>>;
  writtenFrom: z.ZodOptional<z.ZodArray<z.ZodString>>;
  confirmed: z.ZodOptional<z.ZodLiteral<true>>;
  confirmationToken: z.ZodOptional<z.ZodString>;
  keptHereFor: z.ZodOptional<z.ZodArray<z.ZodString>>;
  contentHash: z.ZodOptional<z.ZodString>;
}> = z
  .object({
    entityType: z.string().describe("Entity type"),
    id: z.string().describe("Entity ID, slug, or title"),
    operation: updateOperationInputSchema.describe(
      "Exactly one update operation",
    ),
    ...peerContentInputShape,
    confirmed: z.literal(true).optional().describe("Confirm the update"),
    confirmationToken: z
      .string()
      .optional()
      .describe(
        "Internal confirmation token returned by the confirmation flow",
      ),
    keptHereFor: z
      .array(brainNameSchema)
      .max(50)
      .optional()
      .describe("Internal: the brains the approval named"),
    contentHash: z
      .string()
      .optional()
      .describe("Content hash for optimistic concurrency"),
  })
  .strict();

export const deleteInputSchema: z.ZodObject<{
  entityType: z.ZodString;
  id: z.ZodString;
  contentHash: z.ZodOptional<z.ZodString>;
  confirmed: z.ZodOptional<z.ZodLiteral<true>>;
  confirmationToken: z.ZodOptional<z.ZodString>;
}> = z.object({
  entityType: z.string().describe("Entity type"),
  id: z.string().describe("Entity ID"),
  contentHash: z
    .string()
    .optional()
    .describe("Content hash of the version to delete"),
  confirmed: z.literal(true).optional().describe("Confirm the deletion"),
  confirmationToken: z
    .string()
    .optional()
    .describe("Internal confirmation token returned by the confirmation flow"),
});

export const extractInputSchema: z.ZodObject<{
  entityType: z.ZodString;
  source: z.ZodOptional<z.ZodString>;
  mode: z.ZodOptional<z.ZodEnum<{ derive: "derive"; rebuild: "rebuild" }>>;
  confirmed: z.ZodOptional<z.ZodLiteral<true>>;
  confirmationToken: z.ZodOptional<z.ZodString>;
}> = z.object({
  entityType: z.string().describe("Entity type to extract"),
  source: z.string().optional().describe("Source entity ID — omit for batch"),
  mode: z
    .enum(["derive", "rebuild"])
    .optional()
    .describe("Batch mode: project incrementally or rebuild from scratch"),
  confirmed: z.literal(true).optional().describe("Confirm destructive rebuild"),
  confirmationToken: z
    .string()
    .optional()
    .describe("Internal confirmation token returned by the confirmation flow"),
});

export const jobStatusInputSchema: z.ZodObject<{
  batchId: z.ZodOptional<z.ZodString>;
  jobTypes: z.ZodOptional<z.ZodArray<z.ZodString>>;
  jobId: z.ZodOptional<z.ZodString>;
}> = z.object({
  batchId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Specific batch ID to check"),
  jobTypes: z.array(z.string()).optional().describe("Filter by job types"),
  jobId: z
    .string()
    .trim()
    .min(1)
    .optional()
    .describe("Individual job ID, instead of batchId"),
});

// ── Output schemas ──

const createResultAttachmentSourceSchema: z.ZodObject<{
  entityType: z.ZodOptional<z.ZodString>;
  entityId: z.ZodOptional<z.ZodString>;
  attachmentType: z.ZodOptional<z.ZodString>;
}> = z.object({
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  attachmentType: z.string().optional(),
});

const createResultAttachmentSchema: z.ZodObject<{
  mediaType: z.ZodString;
  url: z.ZodString;
  downloadUrl: z.ZodOptional<z.ZodString>;
  previewUrl: z.ZodOptional<z.ZodString>;
  filename: z.ZodOptional<z.ZodString>;
  sizeBytes: z.ZodOptional<z.ZodNumber>;
  source: z.ZodOptional<typeof createResultAttachmentSourceSchema>;
}> = z.object({
  mediaType: z.string(),
  url: z.string(),
  downloadUrl: z.string().optional(),
  previewUrl: z.string().optional(),
  filename: z.string().optional(),
  sizeBytes: z.number().optional(),
  source: createResultAttachmentSourceSchema.optional(),
});

export const createOutputSchema: z.ZodObject<{
  entityId: z.ZodOptional<z.ZodString>;
  status: z.ZodEnum<{ created: "created"; generating: "generating" }>;
  jobId: z.ZodOptional<z.ZodString>;
  attachment: z.ZodOptional<typeof createResultAttachmentSchema>;
}> = z.object({
  entityId: z.string().optional(),
  status: z.enum(["created", "generating"]),
  jobId: z.string().optional(),
  attachment: createResultAttachmentSchema.optional(),
});

export const extractOutputSchema: z.ZodObject<{
  status: z.ZodLiteral<"extracting">;
  jobId: z.ZodString;
  entityType: z.ZodString;
  source: z.ZodOptional<z.ZodString>;
  mode: z.ZodOptional<z.ZodEnum<{ derive: "derive"; rebuild: "rebuild" }>>;
}> = z.object({
  status: z.literal("extracting"),
  jobId: z.string(),
  entityType: z.string(),
  source: z.string().optional(),
  mode: z.enum(["derive", "rebuild"]).optional(),
});
