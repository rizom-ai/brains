import {
  jsonObjectSchema,
  jsonValueSchema,
  type JsonObject,
  type JsonValue,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import {
  contentVisibilitySchema,
  type ContentVisibility,
} from "@brains/contracts";

export type ProjectionJsonValue = JsonValue;
export type ProjectionJsonObject = JsonObject;

export const ProjectionJsonValueSchema: typeof jsonValueSchema =
  jsonValueSchema;
export const ProjectionJsonObjectSchema: typeof jsonObjectSchema =
  jsonObjectSchema;

export interface ProjectionEntityWrite<
  TMetadata extends ProjectionJsonObject = ProjectionJsonObject,
> {
  id: string;
  entityType: string;
  content: string;
  metadata: TMetadata;
  visibility: ContentVisibility;
}

/**
 * The content hash of the stored entry the rule worked from. An entry a
 * person made or changed last is written or deleted only by a rule that
 * names the version it read, and only while that version stands. Left out,
 * a rule writes what it wrote itself and leaves everything else as it is.
 */
interface ProjectionReadVersion {
  readContentHash?: string | undefined;
}

export type ProjectionWriteIntent<
  TMetadata extends ProjectionJsonObject = ProjectionJsonObject,
> =
  | ({
      operation: "upsert";
      entity: ProjectionEntityWrite<TMetadata>;
    } & ProjectionReadVersion)
  | ({
      operation: "delete";
      entityType: string;
      id: string;
    } & ProjectionReadVersion);

const ProjectionEntityWriteSchema: z.ZodObject<
  {
    id: z.ZodString;
    entityType: z.ZodString;
    content: z.ZodString;
    metadata: typeof ProjectionJsonObjectSchema;
    visibility: typeof contentVisibilitySchema;
  },
  z.core.$strict
> = z.strictObject({
  id: z.string().trim().min(1),
  entityType: z.string().trim().min(1),
  content: z.string(),
  metadata: ProjectionJsonObjectSchema,
  visibility: contentVisibilitySchema,
});

const readContentHashSchema: z.ZodOptional<z.ZodString> = z
  .string()
  .min(1)
  .optional();

export const ProjectionWriteIntentSchema: z.ZodDiscriminatedUnion<
  [
    z.ZodObject<
      {
        operation: z.ZodLiteral<"upsert">;
        entity: typeof ProjectionEntityWriteSchema;
        readContentHash: typeof readContentHashSchema;
      },
      z.core.$strict
    >,
    z.ZodObject<
      {
        operation: z.ZodLiteral<"delete">;
        entityType: z.ZodString;
        id: z.ZodString;
        readContentHash: typeof readContentHashSchema;
      },
      z.core.$strict
    >,
  ],
  "operation"
> = z.discriminatedUnion("operation", [
  z.strictObject({
    operation: z.literal("upsert"),
    entity: ProjectionEntityWriteSchema,
    readContentHash: readContentHashSchema,
  }),
  z.strictObject({
    operation: z.literal("delete"),
    entityType: z.string().trim().min(1),
    id: z.string().trim().min(1),
    readContentHash: readContentHashSchema,
  }),
]);
