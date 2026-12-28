import { AsyncLocalStorage } from "node:async_hooks";
import {
  generateReportFailureContract,
  generateReportSuccessContract,
  type GenerationResult,
} from "@brains/contracts";
import {
  entityRevision,
  internalFullScope,
  isVisibleWithinScope,
  type BaseEntity,
  type ContentVisibility,
} from "@brains/entity-service";
import { getErrorMessage } from "@brains/utils/error";
import { headerlessDocument } from "@brains/utils/markdown-frontmatter";
import { parseWithSchema } from "@brains/utils/parse-schema";
import { isPlainRecord } from "@brains/utils/predicates";
import type { ProgressReporter } from "@brains/utils/progress";
import { definedFields } from "@brains/utils/strip-undefined";
import { escapeRegExp, slugify } from "@brains/utils/string-utils";
import type { Logger } from "@brains/utils/logger";
import { z } from "@brains/utils/zod";
import { generationPlaceholderSchema } from "../service/generation-placeholder";
import {
  BaseGenerationJobHandler,
  type GeneratedContent,
} from "../service/base-generation-job-handler";
import {
  packageSelfCall,
  queuedJobCall,
  serviceJobDataSchema,
  type QueuedJobCall,
} from "../service/job-authority";
import type { EntityPluginContext } from "./context";
import type {
  EntityGenerationAI,
  EntityGenerationContext,
  EntityGenerationDeclaration,
  EntityGenerationText,
} from "./entity-definition-contract";
import { groupingChoiceSchema, placeInGrouping } from "./grouping-placement";
import {
  afterGenerationOf,
  type GenerationOutcome,
} from "./generation-outcome";
import { isDeduplicated } from "./entity-create-resolutions";
import { withEntityRuntime, type EntityRuntimeBinding } from "./entity-runtime";
import { createGenerationAI, jobContext } from "./entity-job-context";
import { runAuthority, type EntityRunAuthority } from "./entity-run-authority";
import { generationLinkProblem, writeGenerationLink } from "./generation-links";

/** How many of an open grouping's values in use the brain is offered. */
const GROUPING_VALUES_OFFERED = 50;

const generationSourceSchema: z.ZodObject<{
  entityType: z.ZodString;
  ids: z.ZodArray<z.ZodString>;
}> = z.object({
  entityType: z.string().min(1),
  ids: z.array(z.string().min(1)).min(1),
});

/** The entries a generation is written from, as the runtime records them. */
export type GenerationSource = z.output<typeof generationSourceSchema>;

/**
 * The source a generation's queued data names, in the fields the content
 * pipeline, `system_generate` and a create request write it in:
 * `sourceEntityType` with `sourceEntityId` or `sourceEntityIds`.
 */
export function generationSource(fields: {
  readonly sourceEntityType?: unknown;
  readonly sourceEntityId?: unknown;
  readonly sourceEntityIds?: unknown;
}): GenerationSource | undefined {
  const { sourceEntityType, sourceEntityId, sourceEntityIds } = fields;
  if (typeof sourceEntityType !== "string" || sourceEntityType === "") {
    return undefined;
  }
  const named = [
    ...(typeof sourceEntityId === "string" ? [sourceEntityId] : []),
    ...(Array.isArray(sourceEntityIds)
      ? sourceEntityIds.filter((id): id is string => typeof id === "string")
      : []),
  ].filter((id) => id !== "");
  const ids = [...new Set(named)];
  return ids.length > 0 ? { entityType: sourceEntityType, ids } : undefined;
}

/** The more private of two visibilities. */
function morePrivate(
  held: ContentVisibility | undefined,
  next: ContentVisibility,
): ContentVisibility {
  return held === undefined || isVisibleWithinScope(held, next) ? next : held;
}

/** The allocated entity a generation fills, when its job was given one. */
function allocatedEntityId(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || !("entityId" in data)) {
    return undefined;
  }
  const entityId = data.entityId;
  return typeof entityId === "string" && entityId.trim().length > 0
    ? entityId.trim()
    : undefined;
}

/**
 * A generation's text as the document it is written as, read from the form
 * it states: a body framed as a document stating no header, so nothing it
 * opens with is read as one, or the document it built, as it is. Exactly one
 * of the two; an untyped generation can send neither or both.
 */
const generatedDocumentSchema = z.union([
  z
    .object({ body: z.string(), document: z.never().optional() })
    .transform(({ body }) => headerlessDocument(body)),
  z
    .object({ document: z.string(), body: z.never().optional() })
    .transform(({ document }) => document),
]);

const linkTarget = {
  entityType: z.string(),
  entityId: z.string(),
};

/**
 * What a generation still has to do once it is saved, recorded with the save
 * so a rerun can finish it. Consumed sources use their content hashes.
 * Supersession requires proof of both the version and the original record.
 */
const generationFollowUpsSchema = z.object({
  linkInto: z
    .union([
      z.object({ ...linkTarget, field: z.string() }),
      z.object({
        ...linkTarget,
        list: z.string(),
        replaces: z.array(z.string()).optional(),
      }),
    ])
    .optional(),
  sourcesRead: z.record(z.string(), z.string()).default({}),
  originals: z
    .record(
      z.string(),
      z.object({
        revision: z.string().min(1),
        created: z.number().int(),
      }),
    )
    .default({}),
});

type GenerationFollowUps = z.output<typeof generationFollowUpsSchema>;

export interface GenerationTarget {
  readonly entityType: string;
  readonly jobTypeName: string;
  /** The registered name of a template this type declares. */
  readonly template: (localName: string) => string;
  /** Whether a type is one the declaring package owns. */
  readonly ownsType: (entityType: string) => boolean;
  /** Tell the content pipeline how each run went: the type is scheduled. */
  readonly reportsToPipeline?: boolean | undefined;
  /**
   * Whether this is the type's own `{type}:generation`, which an entity
   * plugin class queued in its handler's raw shape before the type was
   * declared; no other declared job ever was.
   */
  readonly readsLegacyRawData?: boolean | undefined;
  /** The plugin a job queued in the class handler's raw shape runs as. */
  readonly pluginId: string;
  /** The internal runtime a run reaches, at the run's authority. */
  readonly runtime: (authority: EntityRunAuthority) => EntityRuntimeBinding;
}

/**
 * A generation's queued data: a package job's, with the entity it fills and
 * the entries it is written from beside its input; the runtime alone writes
 * both. The input is checked by the base handler, which also reads a cover
 * request from it.
 */
const generationJobDataSchema = serviceJobDataSchema(z.unknown()).extend({
  entityId: z.string().optional(),
  placeholder: generationPlaceholderSchema.optional(),
  source: generationSourceSchema.optional(),
});

/**
 * A generation queued before its type was declared, in the class handler's
 * raw shape: its input as written, with the entity it fills beside it and
 * no requester recorded. Tracked in docs/legacy-code-inventory.json
 * (legacy-raw-generation-data) for removal once no such job can be pending.
 */
const legacyGenerationDataSchema = z.object({
  legacyRawData: z.literal(true),
  input: z.unknown(),
  entityId: z.string().optional(),
  source: generationSourceSchema.optional(),
});

type LegacyGenerationData = z.output<typeof legacyGenerationDataSchema>;

/**
 * Queued data in the class handler's raw shape, read as a legacy job; data
 * that names a requester is a package job's, whose envelope it failed.
 */
function legacyGenerationData(data: unknown): LegacyGenerationData | null {
  const stored = legacyGenerationDataSchema.safeParse(data);
  if (stored.success) return stored.data;
  if (!isPlainRecord(data) || "authority" in data) return null;
  const { entityId, ...input } = data;
  return {
    legacyRawData: true,
    input,
    ...(typeof entityId === "string" && { entityId }),
    ...definedFields({ source: generationSource(data) }),
  };
}

/** One running generation: its signal, its input, and whom it acts as. */
interface GenerationRun {
  readonly jobId: string;
  readonly signal: AbortSignal;
  readonly input: unknown;
  readonly authority: EntityRunAuthority;
  readonly source: GenerationSource | undefined;
  /** Sources that could not be updated or removed, each with why. */
  readonly kept: string[];
}

/**
 * A declared generation on main's generation lifecycle: the base handler
 * fills a pre-allocated stub (keeping edits made while it generated), marks
 * it failed on refusal, error or terminal failure, and creates the entity
 * when nothing was allocated. This class supplies the declared `generate`,
 * the link write, and whom both act as: the generation's requester, or the
 * package when the package queued it.
 */
export class DeclarativeGenerationHandler extends BaseGenerationJobHandler<unknown> {
  private readonly runs = new AsyncLocalStorage<GenerationRun>();
  private readonly declaration: EntityGenerationDeclaration;
  private readonly target: GenerationTarget;

  constructor(
    logger: Logger,
    context: EntityPluginContext,
    declaration: EntityGenerationDeclaration,
    target: GenerationTarget,
  ) {
    super(logger, context, {
      schema: declaration.input,
      jobTypeName: target.jobTypeName,
      entityType: target.entityType,
    });
    this.declaration = declaration;
    this.target = target;
  }

  /**
   * Queued data names who started the generation; data without it is
   * invalid. The input is checked as the base handler checks it, which also
   * reads a cover request from it, and kept as written, since the queue
   * stores what this answers: `generate` parses it once.
   */
  override validateAndParse(data: unknown): unknown {
    const job = generationJobDataSchema.safeParse(data);
    const queued = job.success
      ? job.data
      : this.target.readsLegacyRawData === true
        ? legacyGenerationData(data)
        : null;
    if (!queued) return null;
    const checked = super.validateAndParse(queued.input);
    if (checked === null) return null;
    return {
      ...queued,
      ...definedFields({
        coverImage: isPlainRecord(checked) ? checked["coverImage"] : undefined,
      }),
    };
  }

  override async process(
    data: unknown,
    jobId: string,
    progressReporter: ProgressReporter,
    signal?: AbortSignal,
  ): Promise<GenerationResult> {
    const envelope = generationJobDataSchema.safeParse(data);
    const job = envelope.success
      ? envelope.data
      : legacyGenerationDataSchema.parse(data);
    // Its requester's current access, never more than it was admitted at; a
    // revoked or rebound requester is refused before anything runs. A job
    // queued in the class handler's raw shape recorded none, and runs as
    // the package, as the class handler ran it.
    const call: QueuedJobCall =
      "legacyRawData" in job
        ? {
            ...packageSelfCall(this.context.jobAuthority),
            eventContext: {
              actor: { kind: "service", serviceId: this.target.pluginId },
            },
          }
        : await queuedJobCall(this.context.jobAuthority, job);
    const run: GenerationRun = {
      jobId,
      signal: signal ?? new AbortController().signal,
      input: job.input,
      authority: await runAuthority(this.context, call, this.target.ownsType),
      source: job.source,
      kept: [],
    };
    const result = await this.runs.run(run, () =>
      super.process(data, jobId, progressReporter),
    );
    // Report partial completion without marking the saved result as a stub.
    if (!result.success || run.kept.length === 0) return result;
    const action = this.supersedes(run.source) ? "mark as history" : "remove";
    return {
      ...result,
      success: false,
      error: `Saved ${this.entityType}/${result.entityId}, but could not ${action} what it was written from: ${run.kept.join("; ")}`,
    };
  }

  protected async generate(
    data: unknown,
    progressReporter: ProgressReporter,
  ): Promise<GeneratedContent> {
    const { signal, input, authority, source } = this.currentRun();
    const entityId = allocatedEntityId(data);
    // Written as its requester: a create of this type is held to its policy,
    // and an allocated entity is filled only while they may still see it, so
    // the write never lands at a visibility they may not write. A new entity
    // is written without one, which is public.
    const refused = authority.refusal(this.entityType, "create");
    if (refused) this.failEarly(refused);
    const allocated =
      entityId === undefined
        ? undefined
        : await this.context.entityService.getEntity({
            entityType: this.entityType,
            id: entityId,
            visibilityScope: authority.scope(this.entityType),
            // As stored: what it holds is placed by the header it states.
            source: true,
          });
    if (entityId !== undefined && !allocated) {
      this.failEarly(
        `Pre-allocated entity stub not found: ${this.entityType}/${entityId}`,
      );
    }
    const generationContext = {
      ...jobContext(
        this.context,
        parseWithSchema(this.declaration.input, input),
        progressReporter,
        signal,
        authority.entities,
      ),
      entityId,
      ai: this.generationAI(signal),
    } satisfies EntityGenerationContext<unknown>;
    const inputs = await this.generationInputs(generationContext.input);
    const result = await this.declaration.generate(
      withEntityRuntime(generationContext, inputs.runtime),
    );
    if (!result.success) this.failEarly(result.error);

    const link = result.linkInto;
    if (link) {
      const problem = await generationLinkProblem(
        this.context,
        link,
        authority,
      );
      if (problem) this.failEarly(problem);
    }
    const metadata: Record<string, unknown> = { ...result.metadata };
    const title =
      typeof metadata["title"] === "string" ? metadata["title"] : undefined;
    const placed = await this.placed(
      this.generatedDocument(result),
      allocated?.content,
      title,
      input,
      authority,
    );
    // A source can disappear or become less private while the model runs.
    // Keep its original restriction and honor any tighter one after placement.
    const fromSource = await this.sourceVisibility(source, inputs.visibility);
    const inherited =
      fromSource && morePrivate(allocated?.visibility, fromSource);
    const visibility =
      inputs.visibility && inherited
        ? morePrivate(result.visibility, inherited)
        : (result.visibility ?? inherited);
    const unwritable =
      visibility && authority.visibilityRefusal(this.entityType, visibility);
    if (unwritable) this.failEarly(unwritable);
    return {
      id: entityId ?? result.id ?? slugify(title ?? this.entityType),
      content: placed,
      metadata,
      ...definedFields({
        title,
        resultExtras: result.resultExtras && { ...result.resultExtras },
      }),
      ...((link ?? inputs.followUps) && {
        followUps: {
          ...inputs.followUps,
          ...definedFields({ linkInto: link }),
        },
      }),
      ...(visibility && { visibility }),
      // A generation that asks lands beside a record holding its id; one
      // filling an allocated entity keeps that entity.
      ...(entityId === undefined &&
        isDeduplicated(result) && { createOptions: { deduplicateId: true } }),
    };
  }

  /**
   * The document a generation's text is written as (`generatedDocumentSchema`);
   * a body's fields travel as the result's metadata. A result that states
   * neither form, or both, fails.
   */
  private generatedDocument(text: EntityGenerationText): string {
    const written = generatedDocumentSchema.safeParse(text);
    if (written.success) return written.data;
    this.failEarly(
      `${this.jobTypeName} returned its text as neither a body nor a document: a generation returns \`body\` (text it wrote) or \`document\` (a whole document it built), not both`,
    );
  }

  protected override async afterCreate(
    _data: unknown,
    entityId: string,
    _progressReporter: ProgressReporter,
    generated: GeneratedContent,
  ): Promise<void> {
    const followUps = generationFollowUpsSchema.parse(
      generated.followUps ?? {},
    );
    const { linkInto } = followUps;
    if (linkInto) {
      await writeGenerationLink(
        this.context,
        entityId,
        linkInto,
        this.currentRun().authority,
      );
    }
    await this.finishSources(entityId, followUps);
    await this.runStep({
      written: {
        entityId,
        jobId: this.currentRun().jobId,
        ...definedFields({ title: generated.title }),
      },
    });
    if (this.target.reportsToPipeline) {
      await this.context.messaging.command(generateReportSuccessContract, {
        entityType: this.entityType,
        entityId,
      });
    }
  }

  /** Only unfinished source changes are retried after the other hooks ran. */
  protected override async retryUnfinished(
    entityId: string,
    generated: GeneratedContent,
  ): Promise<void> {
    await this.finishSources(
      entityId,
      generationFollowUpsSchema.parse(generated.followUps ?? {}),
    );
  }

  private async finishSources(
    entityId: string,
    { originals, sourcesRead }: GenerationFollowUps,
  ): Promise<void> {
    const { source } = this.currentRun();
    if (this.supersedes(source))
      return this.markHistory(source, entityId, originals);
    await this.removeUsedUpSourcesOnce(entityId, sourcesRead);
  }

  /**
   * Remove the used-up sources unless this job already removed them all, and
   * mark that only when none is kept: a run of the job after that must not
   * remove a source written again under the same id.
   */
  private async removeUsedUpSourcesOnce(
    writtenId: string,
    sourcesRead: Readonly<Record<string, string>>,
  ): Promise<void> {
    if (!this.usedUpSource()) return;
    const service = this.context.entityService;
    const done = {
      namespace: "generation.sources-removed",
      key: this.currentRun().jobId,
    };
    if (await service.getEntityMutationReceipt(done)) return;
    await this.removeUsedUpSources(writtenId, sourcesRead);
    if (this.currentRun().kept.length > 0) return;
    await service.applyEntityMutationOnce({ receipt: done, operation: "none" });
  }

  protected override async onGenerationFailure(
    _data: unknown,
    error: string,
  ): Promise<void> {
    await this.runStep({ failed: error });
    if (this.target.reportsToPipeline) {
      await this.context.messaging.command(generateReportFailureContract, {
        entityType: this.entityType,
        error,
      });
    }
  }

  /**
   * The step a first-party generation carries after it runs, given the
   * input as its schema reads it and the package's messaging and jobs.
   */
  private async runStep(outcome: GenerationOutcome): Promise<void> {
    const step = afterGenerationOf(this.declaration);
    if (!step) return;
    const parsed = this.declaration.input.safeParse(
      this.runs.getStore()?.input,
    );
    await step({
      input: parsed.success ? parsed.data : undefined,
      outcome,
      messaging: this.context.messaging,
      jobs: this.context.jobs,
    });
  }

  private generationAI(signal: AbortSignal): EntityGenerationAI {
    return createGenerationAI(this.context, this.target.template, signal);
  }

  /**
   * The most private visibility among the entries a generation is written
   * from. Only their visibility is read, so a source its requester cannot
   * see still keeps the output private. A missing row adds no new restriction.
   */
  private async sourceVisibility(
    source: GenerationSource | undefined,
    original: ContentVisibility | undefined,
  ): Promise<ContentVisibility | undefined> {
    if (!source) return original;
    const entries = await Promise.all(
      source.ids.map((id) =>
        this.context.entityService.getEntity({
          entityType: source.entityType,
          id,
          visibilityScope: internalFullScope(
            "a generation is no more visible than its source; only the visibility is read",
          ),
        }),
      ),
    );
    return entries.reduce<ContentVisibility | undefined>(
      (held, entry) => (entry ? morePrivate(held, entry.visibility) : held),
      original,
    );
  }

  /**
   * What a generation wrote, placed in a grouping when its type must belong
   * somewhere and nothing placed it yet: the brain chooses the grouping and
   * the value. An open grouping offers the values it holds that the run can
   * see. A choice the groupings refuse fails the generation, so nothing is
   * saved unplaced.
   */
  private async placed(
    content: string,
    heldContent: string | undefined,
    title: string | undefined,
    input: unknown,
    authority: EntityRunAuthority,
  ): Promise<string> {
    const { entityService, entities, ai } = this.context;
    if (
      entityService.getEntityTypeConfig(this.entityType)
        .requiresGroupingMembership !== true
    ) {
      return content;
    }
    const direction = isPlainRecord(input) ? input["prompt"] : undefined;
    const placement = await placeInGrouping({
      entityType: this.entityType,
      content,
      heldContent,
      title,
      direction: typeof direction === "string" ? direction : undefined,
      groupings: entities.getGroupings(),
      valuesInUse: async (grouping) => {
        // Each type at the visibility the run reads it at, so a value only
        // a more private entry holds is never offered.
        const catalogs = await Promise.all(
          grouping.types.map((entityType) =>
            entityService.queryGroupingCatalog({
              grouping: grouping.key,
              entityTypes: [entityType],
              visibilityScope: authority.scope(entityType),
              limit: GROUPING_VALUES_OFFERED,
              offset: 0,
            }),
          ),
        );
        const counts = catalogs
          .flatMap(({ values }) => values)
          .reduce(
            (held, { value, count }) =>
              held.set(value, (held.get(value) ?? 0) + count),
            new Map<string, number>(),
          );
        return [...counts]
          .sort(([, a], [, b]) => b - a)
          .slice(0, GROUPING_VALUES_OFFERED)
          .map(([value]) => value);
      },
      choose: async (prompt) =>
        (await ai.generateObject(prompt, groupingChoiceSchema)).object,
    });
    if ("refuse" in placement) this.failEarly(placement.refuse);
    return placement.content;
  }

  /** The source of this run when this type's generation uses it up. */
  private usedUpSource(): GenerationSource | undefined {
    const { source } = this.currentRun();
    const usedUp =
      this.context.entityService.getEntityTypeConfig(this.entityType)
        .consumesSources ?? [];
    return source && usedUp.includes(source.entityType) ? source : undefined;
  }

  private supersedes(
    source: GenerationSource | undefined,
  ): source is GenerationSource {
    return (
      !!source &&
      this.context.entityService
        .getEntityTypeConfig(this.entityType)
        .supersedesSources?.includes(source.entityType) === true
    );
  }

  /** Keep the original address and links. Never name a private result in a wider source. */
  private async markHistory(
    source: GenerationSource,
    writtenId: string,
    originals: GenerationFollowUps["originals"],
  ): Promise<void> {
    const { authority, kept, jobId } = this.currentRun();
    const { entityService } = this.context;
    const written = await entityService.getEntity({
      entityType: this.entityType,
      id: writtenId,
      visibilityScope: authority.scope(this.entityType),
    });
    const refused = authority.refusal(source.entityType, "update");
    for (const id of source.ids) {
      const entry = `${source.entityType}/${id}`;
      try {
        // A replay must not mark a new note saved under the original id.
        const receipt = {
          namespace: "generation.source-superseded",
          key: JSON.stringify([jobId, entry]),
        };
        if (await entityService.getEntityMutationReceipt(receipt)) continue;
        if (refused || !written) {
          kept.push(`${entry} (${refused ?? "replacement unavailable"})`);
          continue;
        }
        const original = originals[id];
        const current = await entityService.getEntityWriteSnapshot({
          entityType: source.entityType,
          id,
          visibilityScope: authority.scope(source.entityType),
        });
        if (
          !original ||
          current?.revision !== original.revision ||
          Date.parse(current.entity.created) !== original.created ||
          current.entity.metadata["superseded"] === true
        ) {
          kept.push(`${entry} (missing or changed since it was read)`);
          continue;
        }
        const held = current.entity;
        const metadata = {
          ...held.metadata,
          superseded: true,
          ...(isVisibleWithinScope(written.visibility, held.visibility) &&
            (written.visibility === "public" || !held.groups?.length) && {
              supersededBy: `${this.entityType}/${writtenId}`,
            }),
        };
        await entityService.applyEntityMutationOnce({
          receipt,
          operation: "update",
          request: {
            entity: { ...held, metadata },
            options: {
              conditionalWrite: {
                expectedRevision: original.revision,
                expectedCreated: original.created,
              },
              carriesNoReadContent: true,
            },
          },
        });
      } catch (error) {
        kept.push(`${entry} (${getErrorMessage(error)})`);
      }
    }
  }

  /** The prompt and the history receipt must describe the same read. Only
   * caller-scoped reads may supply text; the receipt keeps no source text. */
  private async generationInputs(input: unknown): Promise<{
    runtime: EntityRuntimeBinding;
    visibility?: ContentVisibility | undefined;
    followUps?: Partial<GenerationFollowUps>;
  }> {
    const { source, authority } = this.currentRun();
    const runtime = this.target.runtime(authority);
    // Never let the prompt name an input the job would skip when checking
    // visibility, or let the job mark a note the prompt didn't ask for.
    const named = isPlainRecord(input) ? generationSource(input) : undefined;
    if (
      (this.supersedes(named) || this.supersedes(source)) &&
      (!named ||
        source?.entityType !== named.entityType ||
        source.ids.length !== named.ids.length ||
        named.ids.some((id, index) => source.ids[index] !== id))
    )
      this.failEarly("The source list does not match the generation request.");
    if (!source) return { runtime };
    const { entityType, ids } = source;
    const { entityService } = this.context;
    if (!this.supersedes(source)) {
      if (!this.usedUpSource()) return { runtime };
      const hashes = new Map<string, string>();
      await Promise.all(
        ids.map(async (id) => {
          const held = await entityService.getEntity({
            entityType,
            id,
            visibilityScope: internalFullScope(
              "check the content hash before removing a used-up generation source",
            ),
          });
          if (held) hashes.set(id, held.contentHash);
        }),
      );
      return {
        runtime,
        followUps: { sourcesRead: Object.fromEntries(hashes) },
      };
    }

    const refusal = authority.refusal(entityType, "update");
    if (refusal) this.failEarly(refusal);
    const visibilityScope = authority.scope(entityType);
    const entries = new Map<string, BaseEntity | null>();
    const originals = new Map<
      string,
      GenerationFollowUps["originals"][string]
    >();
    let visibility: ContentVisibility | undefined;
    await Promise.all(
      ids.map(async (id) => {
        const held = await entityService.getEntity({
          entityType,
          id,
          visibilityScope,
        });
        entries.set(id, held);
        if (!held) return;
        if (held.frozen)
          this.failEarly("A source is frozen. Make a copy to refine it.");
        visibility = morePrivate(visibility, held.visibility);
        originals.set(id, {
          revision: entityRevision(held),
          created: Date.parse(held.created),
        });
      }),
    );
    return {
      runtime: runtime.anyEntities
        ? {
            ...runtime,
            anyEntities: {
              ...runtime.anyEntities,
              sources: { entityType, entries },
            },
          }
        : runtime,
      visibility,
      followUps: { originals: Object.fromEntries(originals) },
    };
  }

  /**
   * Delete the sources this type's generation uses up, now that what it
   * wrote is saved: as the run, held to the source type's delete policy,
   * and only those it can see. One it may not or could not delete is kept
   * and recorded on the run with why, so the result names it; so is one
   * changed since the generation read it, whose edit would otherwise be
   * lost. One that is already gone is removed: a job killed after removing
   * it runs this again. Links to a removed source then point at what was
   * written.
   */
  private async removeUsedUpSources(
    writtenId: string,
    sourcesRead: Readonly<Record<string, string>>,
  ): Promise<void> {
    const { authority, kept } = this.currentRun();
    const source = this.usedUpSource();
    if (!source) return;
    const refused = authority.refusal(source.entityType, "delete");
    const outcomes = await Promise.all(
      source.ids.map(async (id): Promise<string | undefined> => {
        const entry = `${source.entityType}/${id}`;
        try {
          const held = await this.context.entityService.getEntity({
            entityType: source.entityType,
            id,
            visibilityScope: internalFullScope(
              "a used-up source that is already gone needs no removal; only its presence and visibility are read",
            ),
          });
          if (!held) return undefined;
          if (refused) return `${entry} (${refused})`;
          if (
            !isVisibleWithinScope(
              held.visibility,
              authority.scope(source.entityType),
            )
          ) {
            return `${entry} (not visible to its requester)`;
          }
          const changed = `${entry} (changed since it was read; kept so the edit is not lost)`;
          const readHash = sourcesRead[id];
          // Removed only while it still holds what was read, in one step.
          const removed =
            readHash !== undefined &&
            (await this.context.entityService.deleteEntity({
              entityType: source.entityType,
              id,
              options: { expectedContentHash: readHash },
            }));
          if (removed) return undefined;
          // Removed meanwhile by something else is removed all the same.
          const still = await this.context.entityService.getEntity({
            entityType: source.entityType,
            id,
            visibilityScope: internalFullScope(
              "a used-up source that is already gone needs no removal; only its presence is read",
            ),
          });
          if (!still) return undefined;
          this.logger.warn("Kept a used-up source changed since it was read", {
            jobType: this.jobTypeName,
            entityType: source.entityType,
            entityId: id,
            writtenId,
          });
          return changed;
        } catch (error) {
          return `${entry} (${getErrorMessage(error)})`;
        }
      }),
    );
    kept.push(...outcomes.filter((outcome) => outcome !== undefined));
    const removed = source.ids.filter(
      (_id, index) => outcomes[index] === undefined,
    );
    for (const id of removed)
      await this.redirectLinks(
        { entityType: source.entityType, id },
        { entityType: this.entityType, id: writtenId },
      );
  }

  /**
   * Point the links to a removed source at what was written from it, so
   * none is left pointing nowhere: `[[type/id]]`, `[[id]]`, with words
   * (`|label`) or to a heading (`#notes`), in every entry its requester may
   * see and update. Each is written in the one full form, `[[type/id…`. An
   * entry they may not update keeps its link, and one changed meanwhile is
   * left as it is.
   */
  private async redirectLinks(
    from: { entityType: string; id: string },
    to: { entityType: string; id: string },
  ): Promise<void> {
    if (from.entityType === to.entityType && from.id === to.id) return;
    const fromId = from.id;
    const { authority } = this.currentRun();
    const service = this.context.entityService;
    const link = new RegExp(
      `\\[\\[(?:${escapeRegExp(from.entityType)}/)?${escapeRegExp(fromId)}(?=[\\]|#])`,
      "g",
    );
    for (const entityType of service.getEntityTypes()) {
      if (authority.refusal(entityType, "update")) continue;
      const linking = await service.listEntities({
        entityType,
        options: {
          filter: {
            // Short or full, a link names the id; the pattern below picks
            // out the links themselves.
            contentContains: fromId,
            visibilityScope: authority.scope(entityType),
          },
        },
      });
      for (const entity of linking) {
        const content = entity.content.replace(
          link,
          `[[${to.entityType}/${to.id}`,
        );
        if (content === entity.content) continue;
        await service.updateEntity({
          entity: { ...entity, content },
          options: {
            expectedContentHash: entity.contentHash,
            carriesNoReadContent: true,
          },
        });
      }
    }
  }

  /** The generation `process` is running; the base handler calls back inside it. */
  private currentRun(): GenerationRun {
    const run = this.runs.getStore();
    if (!run) throw new Error(`${this.jobTypeName} ran outside its job`);
    return run;
  }
}
