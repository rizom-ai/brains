import { z } from "@brains/utils/zod";
import type { ActorRef } from "./actor-ref";
import {
  contentVisibilitySchema,
  type ContentVisibility,
  type RawContentVisibility,
} from "./content-visibility";

/** History is independent of generation or ingestion status. The replacement
 * address is omitted when it would reveal a more private record. */
export const supersessionFields: {
  superseded: z.ZodOptional<z.ZodLiteral<true>>;
  supersededBy: z.ZodOptional<z.ZodString>;
} = {
  superseded: z.literal(true).optional().meta({ studioWidget: "hidden" }),
  supersededBy: z
    .string()
    .regex(/^[^/\s]+\/.+$/)
    .optional()
    .meta({ studioWidget: "hidden" }),
};

/**
 * Base entity schema that all entities must extend
 */
export const baseEntitySchema: z.ZodObject<{
  id: z.ZodString;
  entityType: z.ZodString;
  content: z.ZodString;
  created: z.ZodString;
  updated: z.ZodString;
  visibility: typeof contentVisibilitySchema;
  metadata: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  contentHash: z.ZodString;
}> = z.object({
  id: z.string(),
  entityType: z.string(),
  content: z.string(),
  created: z.string().datetime(),
  updated: z.string().datetime(),
  visibility: contentVisibilitySchema,
  metadata: z.record(z.string(), z.unknown()),
  contentHash: z.string(),
});

const canonicalContentVisibilityParserSchema: z.ZodEnum<{
  public: "public";
  shared: "shared";
  restricted: "restricted";
}> = z.enum(["public", "shared", "restricted"]);

/** Zod 4-owned parser base for entity schemas whose registration slot is structural. */
export const baseEntityParserSchema: z.ZodObject<{
  id: z.ZodString;
  entityType: z.ZodString;
  content: z.ZodString;
  created: z.ZodString;
  updated: z.ZodString;
  visibility: z.ZodPipe<
    z.ZodOptional<
      z.ZodUnion<
        readonly [
          typeof canonicalContentVisibilityParserSchema,
          z.ZodLiteral<"private">,
        ]
      >
    >,
    z.ZodTransform<ContentVisibility, RawContentVisibility | undefined>
  >;
  metadata: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  contentHash: z.ZodString;
}> = z.object({
  id: z.string(),
  entityType: z.string(),
  content: z.string(),
  created: z.string().datetime(),
  updated: z.string().datetime(),
  visibility: z
    .union([canonicalContentVisibilityParserSchema, z.literal("private")])
    .optional()
    .transform((value): ContentVisibility => {
      if (value === undefined) return "public";
      if (value === "private") return "restricted";
      return value;
    }),
  metadata: z.record(z.string(), z.unknown()),
  contentHash: z.string(),
});

/**
 * Base entity type - generic to support typed metadata
 * TMetadata defaults to Record<string, unknown> for backward compatibility
 */
export interface BaseEntity<TMetadata = Record<string, unknown>> {
  id: string;
  entityType: string;
  content: string;
  created: string;
  updated: string;
  visibility: ContentVisibility;
  /**
   * The people groups a record is kept for, by name; absent when there are
   * none. On a write, absent keeps what is stored and an empty list clears
   * it. The entity service owns it: no type's schema names it.
   */
  groups?: string[];
  /**
   * The brains whose shared content it was written from, by domain; absent
   * when there are none. While it names any, no other brain and no public
   * page is given the entry. The entity service owns it: a write only ever
   * adds to it, unless it says it states it (`statesFromBrains`).
   */
  fromBrains?: string[];
  /**
   * Who made the record: the person, agent, service or other brain whose
   * write created it; absent when the brain was not told, as for a file
   * that arrived through the content repository. The entity service owns
   * it: it is taken from the write that creates the record, never from
   * what the writer says, and no later write changes it.
   */
  createdBy?: ActorRef | undefined;
  /**
   * Who last changed the record: the person, agent or other brain whose
   * write changed it most recently; absent when nobody has since it was
   * made. The entity service owns it, as it owns `createdBy`. The brain's
   * own upkeep, and a write that names no writer, leave it as it was.
   */
  updatedBy?: ActorRef | undefined;
  metadata: TMetadata;
  /** Read-time policy, not a stored property of this entry. */
  frozen?: boolean | undefined;
  /** SHA256 hash of content for change detection */
  contentHash: string;
}
