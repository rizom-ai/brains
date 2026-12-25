import { createSkillContent } from "./agent-content";
import { generateIdFromText } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { agentEntitySchema } from "../schemas/agent";
import { skillEntitySchema, skillFrontmatterSchema } from "../schemas/skill";
import { skillDerivationTemplate } from "../templates/skill-derivation-template";
import {
  SKILL_DERIVATION_PROJECTION_ID,
  SKILL_DERIVATION_TEMPLATE_REF,
  SKILL_ENTITY_TYPE,
} from "./constants";
import { buildSkillPrompt } from "./skill-prompt";
import { buildTagVocabulary } from "./tag-vocabulary";
import {
  ProjectionJsonObjectSchema,
  defineProjectionRule,
  type ProjectionRule,
  type ProjectionWriteIntent,
} from "@brains/sdk/entities";
import { scopedDerivedId } from "@brains/sdk/internal/service-runtime";

const topicMetadataSchema = z.looseObject({ name: z.string().optional() });

/**
 * The visibilities a brain describes itself at. Public skills are for
 * everyone; shared skills are for the brains it trusts. Nobody outside the
 * brain reads at restricted, so it derives no restricted skills.
 */
export type SkillTier = "public" | "shared";

const skillProjectionInputBaseSchema = z.object({
  topicTitles: z.array(z.string()),
  tagVocabulary: z.array(
    z.object({
      tag: z.string(),
      count: z.number().int().nonnegative(),
    }),
  ),
  existingSkills: z.array(
    z.object({
      id: z.string(),
      content: z.string(),
      metadata: skillFrontmatterSchema,
      visibility: z.enum(["public", "shared", "restricted"]),
      projectionOwned: z.boolean(),
    }),
  ),
  prompt: z.string(),
  templatePrompt: z.string(),
  model: z.string(),
  identity: ProjectionJsonObjectSchema,
});

const skillProjectionInputSchema = z.discriminatedUnion("targetVisibility", [
  skillProjectionInputBaseSchema.extend({
    targetVisibility: z.literal("public"),
  }),
  skillProjectionInputBaseSchema.extend({
    targetVisibility: z.literal("shared"),
    /** The public skills' names, which shared skills must not repeat. */
    coveredSkillNames: z.array(z.string()),
  }),
]);

type SkillProjectionInput = z.output<typeof skillProjectionInputSchema>;

function topicTitle(topic: {
  id: string;
  content: string;
  metadata: unknown;
}): string {
  const parsed = topicMetadataSchema.safeParse(topic.metadata);
  if (parsed.success && parsed.data.name) return parsed.data.name;
  return topic.content.match(/^title:\s*(.+)$/m)?.[1]?.trim() ?? topic.id;
}

async function selectSkillInput(
  targetVisibility: SkillTier,
  context: Parameters<ProjectionRule["selectInput"]>[1],
): Promise<SkillProjectionInput> {
  const [topics, agents, existingSkills, appInfo, templatePrompt] =
    await Promise.all([
      context.entities.listEntities({
        entityType: "topic",
        options: { filter: { visibilityScope: targetVisibility } },
      }),
      context.entities.listEntities(
        {
          entityType: "agent",
          options: { filter: { visibilityScope: targetVisibility } },
        },
        agentEntitySchema,
      ),
      context.entities.listEntities(
        {
          entityType: SKILL_ENTITY_TYPE,
          options: { filter: { visibilityScope: targetVisibility } },
        },
        skillEntitySchema,
      ),
      context.appInfo(),
      context.resolvePrompt(
        SKILL_DERIVATION_TEMPLATE_REF,
        skillDerivationTemplate.basePrompt ?? "",
      ),
    ]);
  const projectionOwnership = new Map(
    await Promise.all(
      existingSkills.map(async (skill): Promise<readonly [string, boolean]> => [
        skill.id,
        await context.entities.isProjectionOwnedEntity({
          entityType: SKILL_ENTITY_TYPE,
          id: skill.id,
        }),
      ]),
    ),
  );
  // Shared skills describe what public content does not: they read every
  // domain, but only a shared topic gives them anything to add. Without one,
  // no model call is made.
  const describesNothing =
    targetVisibility === "shared" &&
    !topics.some((topic) => topic.visibility === "shared");
  const topicTitles = describesNothing
    ? []
    : topics
        .sort((left, right) => left.id.localeCompare(right.id))
        .map(topicTitle);
  const coveredSkillNames =
    targetVisibility === "shared"
      ? existingSkills
          .filter((skill) => skill.visibility === "public")
          .map((skill) => skill.metadata.name)
          .sort((left, right) => left.localeCompare(right))
      : undefined;
  const tagVocabulary = buildTagVocabulary([], agents);
  const prompt = buildSkillPrompt({
    topicTitles,
    toolDescriptions: [],
    tagVocabulary,
    coveredSkills: coveredSkillNames,
    currentSkills: existingSkills
      .filter(
        (skill) =>
          skill.visibility === targetVisibility &&
          projectionOwnership.get(skill.id) === true,
      )
      .sort((left, right) => left.id.localeCompare(right.id))
      .map((skill) => skill.metadata.name),
  });

  const base = {
    topicTitles,
    tagVocabulary,
    existingSkills: existingSkills
      .filter((skill) => skill.visibility === targetVisibility)
      .sort((left, right) => left.id.localeCompare(right.id))
      .map((skill) => ({
        id: skill.id,
        content: skill.content,
        metadata: skill.metadata,
        visibility: skill.visibility,
        projectionOwned: projectionOwnership.get(skill.id) ?? false,
      })),
    prompt,
    templatePrompt,
    model: appInfo.ai.model,
    identity: context.identityInput(),
  };
  return coveredSkillNames
    ? { ...base, targetVisibility: "shared", coveredSkillNames }
    : { ...base, targetVisibility: "public" };
}

// Bound this small hosted generation well inside the five-minute job deadline.
// The queue owns retries; never start a second generation in the same attempt.
const SKILL_GENERATION_TIMEOUT_MS = 90_000;

async function deriveSkillIntents(
  input: SkillProjectionInput,
  context: Parameters<ProjectionRule["derive"]>[1],
  attempt: AbortSignal,
): Promise<readonly ProjectionWriteIntent[]> {
  // Nothing left to describe: withdraw what was derived, never authored skills.
  if (input.topicTitles.length === 0) return withdrawals(input, new Set());

  const signal = input.model.startsWith("local:")
    ? attempt
    : AbortSignal.any([
        attempt,
        AbortSignal.timeout(SKILL_GENERATION_TIMEOUT_MS),
      ]);
  signal.throwIfAborted();
  const generated = await context.ai.generate(
    {
      prompt: input.prompt,
      templateName: SKILL_DERIVATION_TEMPLATE_REF,
      representedIdentity: "brain",
    },
    z.object({ skills: z.array(skillFrontmatterSchema) }),
    signal,
  );
  // A late result is not a new skill set, even if the client ignored abort.
  signal.throwIfAborted();
  const coveredIds = new Set(
    (input.targetVisibility === "shared" ? input.coveredSkillNames : []).map(
      (name) => generateIdFromText(name),
    ),
  );
  const skills = generated.skills
    .filter((skill) => !coveredIds.has(generateIdFromText(skill.name)))
    .slice(0, 8);
  const desired = new Map(
    skills.map((skill) => [
      scopedDerivedId(generateIdFromText(skill.name), input.targetVisibility),
      skill,
    ]),
  );
  const authoredIds = new Set(
    input.existingSkills
      .filter((skill) => !skill.projectionOwned)
      .map((skill) => skill.id),
  );
  const intents: ProjectionWriteIntent[] = [...desired.entries()]
    .filter(([id]) => !authoredIds.has(id))
    .map(([id, skill]) => ({
      operation: "upsert",
      entity: {
        id,
        entityType: SKILL_ENTITY_TYPE,
        content: createSkillContent(skill),
        metadata: skill,
        visibility: input.targetVisibility,
      },
    }));
  return [...intents, ...withdrawals(input, new Set(desired.keys()))];
}

function withdrawals(
  input: SkillProjectionInput,
  keep: ReadonlySet<string>,
): ProjectionWriteIntent[] {
  return input.existingSkills
    .filter((existing) => existing.projectionOwned && !keep.has(existing.id))
    .map((existing) => ({
      operation: "delete",
      entityType: SKILL_ENTITY_TYPE,
      id: existing.id,
    }));
}

/** The rule that derives a brain's skills at one visibility. */
export function createSkillProjectionRule(
  targetVisibility: SkillTier = "public",
): ProjectionRule {
  return defineProjectionRule({
    id: scopedDerivedId(SKILL_DERIVATION_PROJECTION_ID, targetVisibility),
    version: "2",
    sources: [
      { kind: "entity", types: ["topic"] },
      { kind: "entity", types: ["agent"] },
    ],
    targetType: SKILL_ENTITY_TYPE,
    inputSchema: skillProjectionInputSchema,
    selectInput: async (_trigger, context) =>
      selectSkillInput(targetVisibility, context),
    derive: deriveSkillIntents,
  });
}
