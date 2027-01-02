import { assetRefSchema } from "@brains/assets";
import { baseEntityParserSchema, supersessionFields } from "@brains/contracts";
import { z } from "@brains/utils/zod";

/** The formats a document's file is stored in. */
export const documentMimeTypeSchema: z.ZodEnum<{
  "application/pdf": "application/pdf";
  "application/epub+zip": "application/epub+zip";
}> = z.enum(["application/pdf", "application/epub+zip"]);

export type DocumentMimeType = z.output<typeof documentMimeTypeSchema>;

export const documentIngestionStatusSchema: z.ZodEnum<{
  pending: "pending";
  draft: "draft";
  failed: "failed";
}> = z.enum(["pending", "draft", "failed"]);

export type DocumentIngestionStatus = z.output<
  typeof documentIngestionStatusSchema
>;

/**
 * Where a document came from: a file a person put in the brain, or a view
 * the brain rendered of another entry.
 */
export const documentOriginSchema: z.ZodEnum<{
  uploaded: "uploaded";
  rendered: "rendered";
}> = z.enum(["uploaded", "rendered"]);

export type DocumentOrigin = z.output<typeof documentOriginSchema>;

/** Who wrote a document's description: the brain, from its text, or its owner. */
export const documentDescriptionSourceSchema: z.ZodEnum<{
  generated: "generated";
  owner: "owner";
}> = z.enum(["generated", "owner"]);

export type DocumentDescriptionSource = z.output<
  typeof documentDescriptionSourceSchema
>;

type DocumentMetadataSchema = z.ZodObject<
  typeof supersessionFields & {
    title: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodString>;
    descriptionSource: z.ZodOptional<typeof documentDescriptionSourceSchema>;
    mimeType: typeof documentMimeTypeSchema;
    filename: z.ZodString;
    pageCount: z.ZodOptional<z.ZodNumber>;
    sectionCount: z.ZodOptional<z.ZodNumber>;
    sizeBytes: z.ZodOptional<z.ZodNumber>;
    status: z.ZodOptional<typeof documentIngestionStatusSchema>;
    origin: z.ZodOptional<typeof documentOriginSchema>;
    processingJobId: z.ZodOptional<z.ZodString>;
    processingError: z.ZodOptional<z.ZodString>;
    sourceEntityType: z.ZodOptional<z.ZodString>;
    sourceEntityId: z.ZodOptional<z.ZodString>;
    sourceUploadId: z.ZodOptional<z.ZodString>;
    sourceFilename: z.ZodOptional<z.ZodString>;
    sourceMediaType: z.ZodOptional<z.ZodString>;
    attachmentType: z.ZodOptional<z.ZodString>;
    dedupKey: z.ZodOptional<z.ZodString>;
    versionedRender: z.ZodOptional<z.ZodBoolean>;
    withdrawn: z.ZodOptional<z.ZodBoolean>;
  }
>;

// A person titles a document; the rest records the file.
export const documentMetadataSchema: DocumentMetadataSchema = z.object({
  ...supersessionFields,
  title: z.string().optional(),
  // One line saying what the document is, written by the brain from its
  // text once it is read, or by a person; a person's is never replaced.
  description: z.string().optional(),
  descriptionSource: documentDescriptionSourceSchema
    .optional()
    .meta({ studioWidget: "provenance" }),
  mimeType: documentMimeTypeSchema.meta({ studioWidget: "provenance" }),
  filename: z.string().min(1).meta({ studioWidget: "provenance" }),
  pageCount: z
    .number()
    .int()
    .min(0)
    .optional()
    .meta({ studioWidget: "provenance" }),
  // An EPUB has no pages: it records the sections of its spine.
  sectionCount: z
    .number()
    .int()
    .min(0)
    .optional()
    .meta({ studioWidget: "provenance" }),
  // Recorded from the bytes of an asset-backed document.
  sizeBytes: z
    .number()
    .int()
    .min(0)
    .optional()
    .meta({ studioWidget: "provenance" }),
  status: documentIngestionStatusSchema
    .optional()
    .meta({ studioWidget: "provenance" }),
  // Absent only on documents stored before they declared it; read those
  // through `documentOrigin`.
  origin: documentOriginSchema.optional().meta({ studioWidget: "provenance" }),
  processingJobId: z.string().optional().meta({ studioWidget: "hidden" }),
  processingError: z.string().optional().meta({ studioWidget: "provenance" }),
  sourceEntityType: z
    .string()
    .min(1)
    .optional()
    .meta({ studioWidget: "provenance" }),
  sourceEntityId: z
    .string()
    .min(1)
    .optional()
    .meta({ studioWidget: "provenance" }),
  sourceUploadId: z.string().optional().meta({ studioWidget: "provenance" }),
  sourceFilename: z.string().optional().meta({ studioWidget: "provenance" }),
  sourceMediaType: z.string().optional().meta({ studioWidget: "provenance" }),
  attachmentType: z
    .string()
    .min(1)
    .optional()
    .meta({ studioWidget: "provenance" }),
  dedupKey: z.string().min(1).optional().meta({ studioWidget: "hidden" }),
  // The renderer allocated this id, not a caller keeping a fixed document.
  versionedRender: z.boolean().optional().meta({ studioWidget: "hidden" }),
  // The brain took it from the public, not a person: see `keptFileState`.
  withdrawn: z.boolean().optional().meta({ studioWidget: "hidden" }),
});

export type DocumentMetadata = z.output<typeof documentMetadataSchema>;

export const documentSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<"document">;
    content: z.ZodUnion<
      readonly [typeof assetRefSchema, z.ZodString, z.ZodLiteral<"">]
    >;
    metadata: DocumentMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal("document"),
  // An asset reference, an inline PDF stored before assets, or nothing yet
  // while the document is pending or failed.
  content: z.union([
    assetRefSchema,
    z.string().regex(/^data:application\/pdf;base64,.+$/),
    z.literal(""),
  ]),
  metadata: documentMetadataSchema,
});

export type DocumentEntity = z.output<typeof documentSchema>;
