import { z } from "@brains/utils/zod";
import { AGENT_ENTITY_TYPE } from "../lib/constants";
import { skillTagsSchema } from "./skill";
import { anchorProfileKindSchema } from "@brains/sdk/internal/service-runtime";
import {
  baseEntityParserSchema,
  baseEntitySchema,
} from "@brains/sdk/internal/entity-runtime";

/**
 * Shared parser sub-schema — used by body/template parsing.
 */
type AgentSkillSchema = z.ZodObject<{
  name: z.ZodString;
  description: z.ZodString;
  tags: z.ZodArray<z.ZodString>;
}>;

export const agentSkillSchema: AgentSkillSchema = z.object({
  name: z.string(),
  description: z.string(),
  tags: skillTagsSchema,
});

export type AgentSkill = z.output<typeof agentSkillSchema>;

type AgentStatusSchema = z.ZodEnum<{
  discovered: "discovered";
  approved: "approved";
  archived: "archived";
}>;

export const agentStatusSchema: AgentStatusSchema = z
  .enum(["discovered", "approved", "archived"])
  .describe("Discovered for review, approved for calling, or archived");

export type AgentStatus = z.infer<typeof agentStatusSchema>;

type AgentKindSchema = typeof anchorProfileKindSchema;

const agentKindSchema: AgentKindSchema = anchorProfileKindSchema;

export type AgentFrontmatterSchema = z.ZodObject<{
  name: z.ZodString;
  kind: AgentKindSchema;
  organization: z.ZodOptional<z.ZodString>;
  brainName: z.ZodString;
  shownAs: z.ZodOptional<z.ZodString>;
  url: z.ZodString;
  repoDid: z.ZodOptional<z.ZodString>;
  brainDid: z.ZodOptional<z.ZodString>;
  cardUri: z.ZodOptional<z.ZodString>;
  status: AgentStatusSchema;
  discoveredAt: z.ZodString;
  introducedBy: z.ZodOptional<z.ZodArray<z.ZodString>>;
  hops: z.ZodOptional<z.ZodNumber>;
}>;

/**
 * Agent frontmatter schema — structured data in YAML frontmatter.
 * Anchor fields (name, kind, organization) mirror anchorProfileBodySchema.
 * Skills live in the body as markdown sections to keep frontmatter short.
 */
export const agentFrontmatterSchema: AgentFrontmatterSchema = z.object({
  // The fields below marked as provenance are the peer's card: read from
  // it, refreshed from it, never set by a caller.
  // Anchor fields
  name: z.string().meta({ studioWidget: "provenance" }),
  kind: agentKindSchema.meta({ studioWidget: "provenance" }),
  organization: z.string().optional().meta({ studioWidget: "provenance" }),

  // Brain (what)
  brainName: z.string().meta({
    description: "Name of the brain instance",
    studioWidget: "provenance",
  }),

  // The owner's own
  shownAs: z
    .string()
    .min(1)
    .optional()
    .describe(
      "The name this brain shows the agent under, in place of its own name",
    ),

  // The peer's card: where the brain answers
  url: z
    .string()
    .url()
    .meta({ description: "Brain endpoint URL", studioWidget: "provenance" }),
  repoDid: z
    .string()
    .optional()
    .meta({ description: "ATProto repo DID", studioWidget: "provenance" }),
  brainDid: z
    .string()
    .optional()
    .meta({ description: "ATProto brain DID", studioWidget: "provenance" }),
  cardUri: z.string().optional().meta({
    description: "ATProto brain card URI",
    studioWidget: "provenance",
  }),

  // Relationship
  status: agentStatusSchema,
  discoveredAt: z.string().datetime().meta({
    description: "When this agent was first discovered",
    studioWidget: "provenance",
  }),

  // Sighting provenance — present on second-order agents discovered
  // through a connected peer's directory. A discovered agent with
  // introducers charts as a sighting on the proximity map; approval
  // promotes it to a first-order contact and drops the provenance.
  introducedBy: z.array(z.string()).optional().meta({
    description: "Agent ids of the peers whose directories reported this agent",
    studioWidget: "provenance",
  }),
  hops: z.number().int().min(2).optional().meta({
    description: "Discovery order: 2 = sighted through a first-order peer",
    studioWidget: "provenance",
  }),
});

export type AgentFrontmatter = z.infer<typeof agentFrontmatterSchema>;

export type AgentBodyFieldsSchema = z.ZodObject<{
  about: z.ZodString;
  skills: z.ZodArray<AgentSkillSchema>;
  notes: z.ZodOptional<z.ZodString>;
}>;

/**
 * Agent body fields schema — the sections of the markdown body, as an
 * editor presents them beside the header. About and skills are the peer's
 * card, marked as provenance like the card's header fields: read from it,
 * refreshed from it, never set by a caller. Notes are the owner's own.
 */
export const agentBodyFieldsSchema: AgentBodyFieldsSchema = z.object({
  about: z.string().meta({
    description: "What the agent says about itself, from its card",
    studioWidget: "provenance",
  }),
  skills: z.array(agentSkillSchema).meta({
    description: "The skills the agent's card advertises",
    studioWidget: "provenance",
  }),
  notes: z.string().optional().meta({
    description: "The owner's own notes on the agent",
    studioWidget: "text",
  }),
});

export type AgentMetadataSchema = z.ZodObject<{
  name: z.ZodString;
  shownAs: z.ZodOptional<z.ZodString>;
  url: z.ZodString;
  status: AgentStatusSchema;
  discoveredAt: z.ZodOptional<z.ZodString>;
  slug: z.ZodString;
  repoDid: z.ZodOptional<z.ZodString>;
  brainDid: z.ZodOptional<z.ZodString>;
  cardUri: z.ZodOptional<z.ZodString>;
}>;

/**
 * Agent metadata schema — subset of frontmatter for DB queries.
 */
export const agentMetadataSchema: AgentMetadataSchema = z.object({
  name: z.string(),
  shownAs: z.string().min(1).optional(),
  url: z.string().url(),
  status: agentStatusSchema,
  discoveredAt: z.string().datetime().optional(),
  slug: z.string(),
  repoDid: z.string().optional(),
  brainDid: z.string().optional(),
  cardUri: z.string().optional(),
});

export type AgentMetadata = z.infer<typeof agentMetadataSchema>;

/**
 * Agent entity schema
 */
export const agentEntitySchema: ReturnType<
  typeof baseEntitySchema.extend<{
    entityType: z.ZodLiteral<typeof AGENT_ENTITY_TYPE>;
    metadata: AgentMetadataSchema;
  }>
> = baseEntitySchema.extend({
  entityType: z.literal(AGENT_ENTITY_TYPE),
  metadata: agentMetadataSchema,
});

export type AgentEntity = z.infer<typeof agentEntitySchema>;

/**
 * Agent with parsed frontmatter and body sections.
 * Used by the datasource to pass structured data to templates.
 */
const agentEntityParserSchema: ReturnType<
  typeof baseEntityParserSchema.extend<{
    entityType: z.ZodLiteral<typeof AGENT_ENTITY_TYPE>;
    metadata: AgentMetadataSchema;
  }>
> = baseEntityParserSchema.extend({
  entityType: z.literal(AGENT_ENTITY_TYPE),
  metadata: agentMetadataSchema,
});

export const agentWithDataSchema: ReturnType<
  typeof agentEntityParserSchema.extend<{
    frontmatter: AgentFrontmatterSchema;
    about: z.ZodString;
    skills: z.ZodArray<AgentSkillSchema>;
    notes: z.ZodString;
  }>
> = agentEntityParserSchema.extend({
  frontmatter: agentFrontmatterSchema,
  about: z.string(),
  skills: z.array(agentSkillSchema),
  notes: z.string(),
});

export type AgentWithData = z.output<typeof agentWithDataSchema>;

/**
 * Enriched agent schema — includes URL and display fields added by site-builder.
 */
export const enrichedAgentSchema: ReturnType<
  typeof agentWithDataSchema.extend<{
    url: z.ZodOptional<z.ZodString>;
    typeLabel: z.ZodOptional<z.ZodString>;
  }>
> = agentWithDataSchema.extend({
  url: z.string().optional(),
  typeLabel: z.string().optional(),
});

/**
 * Template agent schema — all enrichment fields are required.
 */
export const templateAgentSchema: ReturnType<
  typeof agentWithDataSchema.extend<{
    url: z.ZodString;
    typeLabel: z.ZodString;
  }>
> = agentWithDataSchema.extend({
  url: z.string(),
  typeLabel: z.string(),
});

export type EnrichedAgent = z.output<typeof enrichedAgentSchema>;
export type TemplateAgent = z.output<typeof templateAgentSchema>;
