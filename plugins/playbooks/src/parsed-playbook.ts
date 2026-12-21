import { recordFields } from "@brains/contracts";
import type { EntityOf } from "@brains/sdk/entities";
import { z } from "@brains/sdk/services";
import { definedFields } from "@brains/utils/strip-undefined";
import {
  parsePlaybookBody,
  type playbookEntity,
  playbookFrontmatterSchema,
  type PlaybookBody,
} from "./entity";

const playbookEntitySchema: z.ZodObject<
  {
    id: z.ZodString;
    entityType: z.ZodLiteral<"playbook">;
    content: z.ZodString;
    metadata: z.ZodObject<
      {
        title: z.ZodString;
        status: z.ZodEnum<{
          draft: "draft";
          active: "active";
          archived: "archived";
        }>;
        audience: z.ZodEnum<{
          admin: "admin";
          trusted: "trusted";
          public: "public";
        }>;
        trigger: z.ZodOptional<z.ZodString>;
        lifecycle: z.ZodOptional<z.ZodString>;
        once: z.ZodOptional<z.ZodBoolean>;
        starterText: z.ZodOptional<z.ZodString>;
        description: z.ZodOptional<z.ZodString>;
        starterPrompt: z.ZodOptional<z.ZodString>;
        completionMode: z.ZodEnum<{
          "agent-confirmed": "agent-confirmed";
          manual: "manual";
        }>;
      },
      z.core.$loose
    >;
  },
  z.core.$loose
> = z
  .object({
    id: z.string().min(1),
    entityType: z.literal("playbook"),
    content: z.string().min(1),
    metadata: z
      .object({
        title: z.string().min(1),
        status: z.enum(["draft", "active", "archived"]),
        audience: z.enum(["admin", "trusted", "public"]),
        trigger: z.string().min(1).optional(),
        lifecycle: z.string().min(1).optional(),
        once: z.boolean().optional(),
        starterText: z.string().min(1).optional(),
        description: z.string().min(1).optional(),
        starterPrompt: z.string().min(1).optional(),
        completionMode: z.enum(["agent-confirmed", "manual"]),
      })
      .passthrough(),
  })
  .passthrough();

export type PlaybookEntity = z.output<typeof playbookEntitySchema>;
export type PlaybookEntityMetadata = PlaybookEntity["metadata"];

export interface ParsedPlaybook {
  entity: PlaybookEntity;
  body: PlaybookBody;
  version: string;
}

/**
 * One playbook from an ordinary read, parsed, or none when its record is
 * not a playbook. Its content is its body, whatever it opens with, and its
 * fields are its metadata.
 */
export function parsedPlaybook(
  record: EntityOf<typeof playbookEntity>,
): ParsedPlaybook | undefined {
  const { fields, body } = recordFields(record, "body");
  const metadata = playbookFrontmatterSchema.safeParse(fields);
  if (!metadata.success) return undefined;
  const entity = playbookEntitySchema.safeParse({
    id: record.id,
    entityType: "playbook",
    content: body,
    metadata: definedFields(metadata.data),
  });
  if (!entity.success) return undefined;
  return {
    entity: entity.data,
    body: parsePlaybookBody(body),
    // The stored document's hash, which a run pins as the class did.
    version: record.contentHash,
  };
}
