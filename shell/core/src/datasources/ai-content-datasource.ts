import type {
  DataSource,
  DataSourceSchema,
  DataSourceGenerationContext,
} from "@brains/entity-service";
import { SHELL_ENTITY_TYPES } from "../constants";
import type { AIGenerationSchema, IAIService } from "@brains/ai-service";
import type { IEntityService, SearchResult } from "@brains/entity-service";
import type { TemplateRegistry } from "@brains/templates";
import type { EntityUrlGenerator } from "@brains/site-composition";
import { z } from "@brains/utils/zod";
import { resolvePrompt, readPromptOverride } from "@brains/plugins";
import { generationContextSchema } from "@brains/content-service";

export const GenerationContextSchema: z.ZodObject<
  (typeof generationContextSchema)["shape"] & { templateName: z.ZodString }
> = generationContextSchema.extend({
  templateName: z.string(),
});

export type GenerationContext = z.output<typeof GenerationContextSchema>;

const entitySlugSchema = z.object({ slug: z.string() });

const STYLE_GUIDE_PRECEDENCE =
  "The style guide governs voice, tone, wording and form: paragraphing, sentence rhythm, hooks, rhetorical questions and calls to action. The instructions below and any additional instructions in the request govern the task, required content, length limits, platform constraints and output format. When either conflicts with the style guide on voice or form, follow the style guide.";

// The template instructions live in the system prompt; providers reject an empty user turn.
const EMPTY_REQUEST_PROMPT =
  "Generate the content described in your instructions.";

function isAIGenerationSchema<T>(schema: {
  parse(data: unknown): T;
}): schema is AIGenerationSchema<T> {
  return schema instanceof z.ZodType;
}

function normalizeSiteBaseUrl(
  siteBaseUrl: string | undefined,
): string | undefined {
  if (!siteBaseUrl) return undefined;
  return siteBaseUrl.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

export class AIContentDataSource implements DataSource {
  private readonly aiService: IAIService;
  private readonly entityService: IEntityService;
  private readonly templateRegistry: TemplateRegistry;
  private readonly getIdentityContent: () => string;
  private readonly getProfileContent: () => string;
  private readonly entityUrls: EntityUrlGenerator;
  readonly id = "ai-content";
  readonly name = "AI Content Generator";
  readonly description =
    "Generates content using AI based on templates and prompts";

  constructor(
    aiService: IAIService,
    entityService: IEntityService,
    templateRegistry: TemplateRegistry,
    getIdentityContent: () => string,
    getProfileContent: () => string,
    entityUrls: EntityUrlGenerator,
    siteBaseUrl?: string,
  ) {
    this.aiService = aiService;
    this.entityService = entityService;
    this.templateRegistry = templateRegistry;
    this.getIdentityContent = getIdentityContent;
    this.getProfileContent = getProfileContent;
    this.entityUrls = entityUrls;
    this.siteBaseUrl = normalizeSiteBaseUrl(siteBaseUrl);
  }

  private readonly siteBaseUrl: string | undefined;

  async generate<T>(
    request: unknown,
    schema: DataSourceSchema<T>,
    signal?: AbortSignal,
  ): Promise<T> {
    return this.generateWithContext(request, schema, signal);
  }

  async generateScoped<T>(
    request: unknown,
    schema: DataSourceSchema<T>,
    reads: DataSourceGenerationContext,
  ): Promise<T> {
    return this.generateWithContext(request, schema, reads.signal, reads);
  }

  private async generateWithContext<T>(
    request: unknown,
    schema: DataSourceSchema<T>,
    signal?: AbortSignal,
    reads?: DataSourceGenerationContext,
  ): Promise<T> {
    signal?.throwIfAborted();
    const context = GenerationContextSchema.parse(request);

    const template = this.templateRegistry.get(context.templateName);
    if (!template) {
      throw new Error(`Template not found: ${context.templateName}`);
    }

    if (!template.basePrompt) {
      throw new Error(
        `Template ${context.templateName} must have basePrompt for content generation`,
      );
    }

    // Resolve prompt entity override (falls back to template.basePrompt).
    // The caller's scope bounds what generation searches, not which prompt
    // the brain follows: the override is read at the brain's own scope.
    const basePrompt = reads
      ? await readPromptOverride(
          this.entityService,
          context.templateName,
          template.basePrompt,
          signal,
        )
      : await resolvePrompt(
          this.entityService,
          context.templateName,
          template.basePrompt,
        );

    signal?.throwIfAborted();
    const searchTerms = [basePrompt, context.prompt].filter(Boolean).join(" ");
    const shouldSearchKnowledgeBase =
      searchTerms.length > 0 && template.useKnowledgeContext === true;

    const weightMap = this.entityService.getWeightMap();
    const hasWeights = Object.keys(weightMap).length > 0;

    const relevantEntities = shouldSearchKnowledgeBase
      ? reads
        ? await reads.search(searchTerms, {
            limit: 5,
            ...(hasWeights && { weight: weightMap }),
          })
        : await this.entityService.search({
            query: searchTerms,
            options: {
              limit: 5,
              ...(hasWeights && { weight: weightMap }),
              ...(signal && { signal }),
            },
          })
      : [];

    signal?.throwIfAborted();
    const enhancedPrompt = this.buildPrompt(context, relevantEntities);

    // Bootstrap identity/profile caches are loaded with internal-full scope.
    // Scoped generation must read the persisted singletons afresh instead.
    const identities = reads
      ? await this.readIdentities(reads, context.representedIdentity)
      : undefined;
    const systemPrompt = this.buildSystemPrompt(
      basePrompt,
      context,
      identities,
    );

    if (!isAIGenerationSchema(template.schema)) {
      throw new Error(
        `Template ${template.name} cannot be used for AI generation: schema is not an AI generation schema`,
      );
    }

    signal?.throwIfAborted();
    const result = await this.aiService.generateObject(
      systemPrompt,
      enhancedPrompt,
      template.schema,
      signal,
    );
    signal?.throwIfAborted();
    return schema.parse(result.object);
  }

  /** Both singletons are independent reads; fetch whichever the identity needs at once. */
  private async readIdentities(
    reads: DataSourceGenerationContext,
    representedIdentity: GenerationContext["representedIdentity"],
  ): Promise<{ brain: string; anchor: string }> {
    const singleton = async (type: string): Promise<string> =>
      (await reads.getEntity(type, type))?.content ?? "";
    const [brain, anchor] = await Promise.all([
      representedIdentity !== "none"
        ? singleton(SHELL_ENTITY_TYPES.BRAIN_CHARACTER)
        : "",
      representedIdentity === undefined || representedIdentity === "anchor"
        ? singleton(SHELL_ENTITY_TYPES.ANCHOR_PROFILE)
        : "",
    ]);
    return { brain, anchor };
  }

  private buildSystemPrompt(
    templateBasePrompt: string,
    context: GenerationContext,
    identities?: { brain: string; anchor: string },
  ): string {
    const sections: string[] = [];

    if (
      context.representedIdentity === undefined ||
      context.representedIdentity === "brain" ||
      context.representedIdentity === "anchor"
    ) {
      sections.push(
        "# Brain Identity",
        identities?.brain ?? this.getIdentityContent(),
        "",
      );
    }
    if (
      context.representedIdentity === undefined ||
      context.representedIdentity === "anchor"
    ) {
      sections.push(
        "# Represented Anchor",
        identities?.anchor ?? this.getProfileContent(),
        "",
      );
    }
    const styleGuidance = this.selectStyleGuidance(context);
    if (styleGuidance) {
      sections.push(
        "# Style Guide",
        styleGuidance,
        "",
        "# Precedence",
        STYLE_GUIDE_PRECEDENCE,
        "",
      );
    }
    sections.push("# Instructions", templateBasePrompt);
    return sections.join("\n");
  }

  private selectStyleGuidance(context: GenerationContext): string {
    if (!context.styleGuide) return "";

    const sections: string[] = [];
    if (context.styleGuide.voice) {
      sections.push("## Voice", context.styleGuide.voice);
    }
    if (context.styleGuide.visual) {
      sections.push("## Visual", context.styleGuide.visual);
    }
    return sections.join("\n");
  }

  private buildPrompt(
    context: GenerationContext,
    relevantEntities: SearchResult[] = [],
  ): string {
    const parts: string[] = [];

    if (context.conversationHistory) {
      parts.push(
        `Recent conversation context:\n${context.conversationHistory}`,
      );
    }

    if (relevantEntities.length > 0) {
      const entityContext = relevantEntities
        .map((result) => this.formatRelevantEntity(result, this.entityUrls))
        .join("\n");
      parts.push(
        `Relevant context from your knowledge base:\n${entityContext}`,
      );
    }

    if (context.data) {
      parts.push(`Context data:\n${JSON.stringify(context.data, null, 2)}`);
    }

    if (context.prompt) {
      parts.push(`Additional instructions: ${context.prompt}`);
    }

    return parts.length > 0 ? parts.join("\n\n") : EMPTY_REQUEST_PROMPT;
  }

  private formatRelevantEntity(
    result: SearchResult,
    urlGenerator: EntityUrlGenerator,
  ): string {
    const { entity, excerpt } = result;
    const entityType = entity.entityType;
    const parsed = entitySlugSchema.safeParse(entity.metadata);
    const slug = parsed.success ? parsed.data.slug : entity.id;

    if (this.siteBaseUrl && urlGenerator.hasRoute(entityType)) {
      const path = urlGenerator.generateUrl(entityType, slug);
      const url = `https://${this.siteBaseUrl}${path}`;
      return `[${entityType}] ${entity.id}: ${excerpt} (${url})`;
    }

    return `[${entityType}] ${entity.id}: ${excerpt}`;
  }
}
