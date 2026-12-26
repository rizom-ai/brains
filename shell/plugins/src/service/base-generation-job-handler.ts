import {
  EntityWriteConflictError,
  internalFullScope,
  type ContentVisibility,
} from "@brains/entity-service";
import { BaseJobHandler } from "@brains/job-queue";
import type { JobDataSchema } from "@brains/job-queue";
import type {
  BaseEntity,
  EntityMutationReceipt,
  EntityMutationReceiptKey,
} from "@brains/entity-service";
import type { Logger } from "@brains/utils/logger";
import type { RetryScope } from "@brains/utils/retry-backoff";
import type { ProgressReporter } from "@brains/utils/progress";
import { isPlainRecord } from "@brains/utils/predicates";
import { getErrorMessage } from "@brains/utils/error";
import { writeOnCurrent } from "@brains/utils/write-on-current";
import {
  generateMarkdown,
  parseMarkdown,
  updateFrontmatterField,
} from "@brains/utils/markdown";
import { FRONTMATTER_BLOCK } from "@brains/utils/markdown-frontmatter";
import {
  PROGRESS_STEPS,
  imageGenerateJobContract,
  staysHereRefusalIn,
  type GenerationResult,
} from "@brains/contracts";
import type { EntityPluginContext } from "../entity/context";
import {
  generationPlaceholderSchema,
  isStillPlaceholder,
  placeholderOf,
  type GenerationPlaceholder,
} from "./generation-placeholder";

/**
 * Configuration for BaseGenerationJobHandler
 */
export interface GenerationJobHandlerConfig<TInput> {
  /** Zod schema for validating job input */
  schema: JobDataSchema<TInput>;
  /** Job type name for logging */
  jobTypeName: string;
  /** Entity type being generated (e.g., "post", "note", "deck") */
  entityType: string;
  /**
   * The owning plugin's retry scope (`this.retries`). A follow-up job the
   * queue refuses after the entity is created, such as its cover image, is
   * retried through it instead of failing the generation. Without it the
   * refusal fails the job.
   */
  retries?: RetryScope | undefined;
}

/**
 * Result of the generate step — the resolved content before entity creation.
 *
 * Subclasses return this from `generate()`. The base class handles
 * progress reporting, error wrapping, and entity creation.
 */
export interface GenericCoverImageRequest {
  generate?: boolean;
  prompt?: string;
}

interface NormalizedGenericCoverImageRequest {
  generate: true;
  prompt?: string;
}

function getPreallocatedEntityId(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null || !("entityId" in data)) {
    return undefined;
  }
  const entityId = data.entityId;
  return typeof entityId === "string" && entityId.trim().length > 0
    ? entityId.trim()
    : undefined;
}

/** The placeholder a job was given to fill, when its data notes it. */
function queuedPlaceholder(data: unknown): GenerationPlaceholder | undefined {
  if (!isPlainRecord(data)) return undefined;
  const parsed = generationPlaceholderSchema.safeParse(data["placeholder"]);
  return parsed.success ? parsed.data : undefined;
}

/**
 * The entity a job saved, created or filled, recorded in the write's own
 * transaction. The namespace is stored with each receipt and stays as it is.
 */
function savedReceipt(jobId: string): EntityMutationReceiptKey {
  return { namespace: "generation.create", key: jobId };
}

/** The done-marker a job's follow-ups record once they have all run. */
function followUpsReceipt(jobId: string): EntityMutationReceiptKey {
  return { namespace: "generation.follow-ups", key: jobId };
}

/** What a generation is finished from: the entity it saved, if it still exists. */
interface SavedGeneration {
  entityId: string;
  generated: GeneratedContent | undefined;
}

function normalizeGenericCoverImageRequest(
  data: unknown,
): NormalizedGenericCoverImageRequest | undefined {
  if (!isPlainRecord(data) || !("coverImage" in data)) {
    return undefined;
  }

  const coverImage = data["coverImage"];
  if (coverImage === undefined || coverImage === false) return undefined;
  if (coverImage === true) return { generate: true };
  if (!isPlainRecord(coverImage)) return undefined;

  if (coverImage["generate"] === false) return undefined;
  const promptValue = coverImage["prompt"];
  const prompt =
    typeof promptValue === "string" ? promptValue.trim() : undefined;
  return {
    generate: true,
    ...(prompt && { prompt }),
  };
}

export interface GeneratedContent {
  /** Entity ID (often derived from title) */
  id: string;
  /**
   * The generated document: its body, under a frontmatter block when the
   * generation states fields there. It is written as a whole document.
   */
  content: string;
  /** Entity metadata */
  metadata: Record<string, unknown>;
  /** Title for result reporting */
  title?: string;
  /** Extra fields merged into the success result (e.g., slug) */
  resultExtras?: Record<string, unknown>;
  /** Options passed to createEntity */
  createOptions?: { deduplicateId?: boolean };
  /**
   * What the post-creation hook needs that the entity does not hold. Plain
   * JSON, recorded with the save, so a rerun that finishes from the saved
   * entity is handed it again.
   */
  followUps?: Record<string, unknown>;
  /**
   * The visibility to write the entity at. Unset, a new entity is public and
   * a pre-allocated stub keeps its own.
   */
  visibility?: ContentVisibility;
}

function withoutUndefined(
  input: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(input).filter(([, value]) => value !== undefined),
  );
}

function withoutStubLifecycleFields(
  input: Record<string, unknown>,
): Record<string, unknown> {
  const result = { ...input };
  // Stub lifecycle fields are owned by the generation lifecycle, not by
  // durable user edits made while the stub is generating.
  delete result["status"];
  delete result["error"];
  return withoutUndefined(result);
}

/**
 * Abstract base class for content generation job handlers.
 *
 * Encapsulates the common flow shared by note, blog, deck, portfolio,
 * newsletter, and social-media generation handlers:
 *
 *   1. Report start
 *   2. Generate/resolve content (subclass)
 *   3. Create entity
 *   4. Post-creation hook (optional)
 *   5. Report done
 *
 * Subclasses implement `generate()` — the plugin-specific logic for
 * resolving content (AI generation, direct input, source entities, etc.).
 *
 * The base class owns:
 * - The try/catch + error result boilerplate
 * - Progress reporting at standard steps
 * - Entity creation via entityService
 * - Success/failure result construction
 *
 * @example
 * ```typescript
 * export class NoteGenerationHandler extends BaseGenerationJobHandler<NoteJobData> {
 *   constructor(logger: Logger, context: ServicePluginContext) {
 *     super(logger, context, {
 *       schema: noteJobSchema,
 *       jobTypeName: "note-generation",
 *       entityType: "note",
 *     });
 *   }
 *
 *   protected async generate(data: NoteJobData): Promise<GeneratedContent> {
 *     const generated = await this.context.ai.generate(
 *       { prompt: data.prompt, templateName: "note:generation" },
 *       z.object({ title: z.string(), body: z.string() }),
 *     );
 *     const title = data.title ?? generated.title;
 *     return {
 *       id: title,
 *       content: noteAdapter.createNoteContent(title, generated.body),
 *       metadata: { title },
 *       title,
 *     };
 *   }
 * }
 * ```
 */
export abstract class BaseGenerationJobHandler<
  TInput = unknown,
  TResult extends GenerationResult = GenerationResult,
> extends BaseJobHandler<string, TInput, TResult> {
  protected readonly context: EntityPluginContext;
  protected readonly entityType: string;
  private readonly retries: RetryScope | undefined;

  constructor(
    logger: Logger,
    context: EntityPluginContext,
    config: GenerationJobHandlerConfig<TInput>,
  ) {
    super(logger, {
      schema: config.schema,
      jobTypeName: config.jobTypeName,
    });
    this.context = context;
    this.entityType = config.entityType;
    this.retries = config.retries;
  }

  /**
   * Enqueue a follow-up job for an entity this generation created. The entity
   * exists by now, so a refusal (another process holding the job queue's
   * write lock) leaves the job pending in the plugin's retry scope, one retry
   * per `key`, and the generation succeeds.
   */
  protected async enqueueFollowUp(
    enqueue: () => Promise<string>,
    description: string,
    key: string,
  ): Promise<void> {
    if (!this.retries) {
      await enqueue();
      return;
    }
    await this.retries.run(enqueue, description, key);
  }

  /**
   * Generate or resolve content for entity creation.
   *
   * This is the only method subclasses must implement. It receives
   * the validated job data and a progress reporter, and returns
   * the content ready for entity creation.
   *
   * Progress reporting within generate() is optional — the base class
   * reports START before and SAVE/COMPLETE after.
   *
   * Throw via `this.failEarly(message)` for clean early returns.
   */
  protected abstract generate(
    data: TInput,
    progressReporter: ProgressReporter,
  ): Promise<GeneratedContent>;

  /**
   * Hook called after successful entity creation.
   * Override for post-creation actions (e.g., queue image generation,
   * send messaging events).
   */
  protected async afterCreate(
    _data: TInput,
    _entityId: string,
    _progressReporter: ProgressReporter,
    _generated: GeneratedContent,
  ): Promise<void> {
    // Default: no-op
  }

  /**
   * Hook called instead of `afterCreate` when a job whose hooks have all run
   * is run again. Override to try again what `afterCreate` reported as left
   * undone rather than threw.
   */
  protected async retryUnfinished(
    _entityId: string,
    _generated: GeneratedContent,
  ): Promise<void> {
    // Default: no-op
  }

  /**
   * Hook called when generation fails (either from failEarly or exceptions).
   * Override for failure notifications (e.g., messaging events).
   */
  protected async onGenerationFailure(
    _data: TInput,
    _error: string,
  ): Promise<void> {
    // Default: no-op
  }

  override validateAndParse(data: unknown): TInput | null {
    const parsed = super.validateAndParse(data);
    if (!parsed) return null;

    const coverImage = normalizeGenericCoverImageRequest(data);
    if (typeof parsed !== "object") {
      return parsed;
    }

    const entityId = getPreallocatedEntityId(data);
    if (!coverImage && !entityId) {
      return parsed;
    }

    Object.assign(parsed, {
      ...(coverImage && { coverImage }),
      ...(entityId && { entityId }),
    });
    return parsed;
  }

  async process(
    data: TInput,
    jobId: string,
    progressReporter: ProgressReporter,
  ): Promise<TResult> {
    let saved: SavedGeneration | undefined;
    try {
      await this.reportProgress(progressReporter, {
        progress: PROGRESS_STEPS.START,
        message: `Starting ${this.jobTypeName}`,
      });

      // A rerun of a job whose save committed (its attempt died, or a
      // follow-up failed and the queue retried it) finishes from that entity
      // instead of generating again.
      saved =
        (await this.savedByEarlierAttempt(jobId)) ??
        (await this.generateAndSave(data, jobId, progressReporter));
      const { entityId, generated } = saved;

      // Step 3: Post-creation hooks, once per job. A committed entity
      // deleted before the rerun has nothing left to follow up.
      if (generated) {
        await this.followUpOnce(
          data,
          jobId,
          entityId,
          progressReporter,
          generated,
        );
      }

      // Step 4: Done
      await this.reportProgress(progressReporter, {
        progress: PROGRESS_STEPS.COMPLETE,
        message: `${generated?.title ?? this.entityType} created successfully`,
      });

      return this.toResult({
        success: true,
        entityId,
        ...generated?.resultExtras,
      });
    } catch (error) {
      // A refusal is the job's answer, not a fault of it.
      const refusal = staysHereRefusalIn(error);
      if (!refusal && !(error instanceof GenerationFailure)) {
        this.logger.error(`${this.jobTypeName} job failed`, {
          error,
          jobId,
          data: this.summarizeDataForLog(data),
        });
      }

      // Once the text is saved, a failure is the step's after it: the job
      // reports it, and the entity stays as it was written.
      const entityId = saved?.entityId ?? (await this.savedEntityId(jobId));
      const reason = refusal?.publicMessage ?? getErrorMessage(error);
      const errorMessage =
        entityId === undefined
          ? reason
          : `Saved ${this.entityType}/${entityId}, but a step after it failed: ${reason}`;
      if (entityId === undefined) {
        await this.markPreallocatedStubFailed(data, errorMessage);
      }
      await this.onGenerationFailure(data, errorMessage);
      return this.toResult({
        success: false,
        ...(entityId !== undefined && { entityId }),
        error: errorMessage,
        ...(refusal && { refused: true }),
      });
    }
  }

  /**
   * The entity this job committed, for a save whose write landed and then
   * threw. Unknown when the store cannot say.
   */
  private async savedEntityId(jobId: string): Promise<string | undefined> {
    try {
      const receipt = await this.context.entityService.getEntityMutationReceipt(
        savedReceipt(jobId),
      );
      return receipt && receipt.operation !== "none"
        ? receipt.entityId
        : undefined;
    } catch (error) {
      // The job is failing already and reports that failure; a saved entity
      // is still safe, since only one still generating is labeled failed.
      this.logger.warn("Could not read what a failed generation saved", {
        error,
        jobId,
        entityType: this.entityType,
      });
      return undefined;
    }
  }

  /**
   * The entity an earlier attempt of this job saved, rebuilt as the
   * generation it was saved from.
   */
  private async savedByEarlierAttempt(
    jobId: string,
  ): Promise<SavedGeneration | undefined> {
    const receipt = await this.context.entityService.getEntityMutationReceipt(
      savedReceipt(jobId),
    );
    if (!receipt) return undefined;
    if (receipt.operation === "none") {
      throw new Error(`${this.jobTypeName} job ${jobId} recorded no entity`);
    }
    const entity = await this.context.entityService.getEntity({
      entityType: receipt.entityType,
      id: receipt.entityId,
      visibilityScope: internalFullScope(
        "a rerun generation job finishes from the entity it saved",
      ),
    });
    return {
      entityId: receipt.entityId,
      generated: entity
        ? savedGeneration(entity, receipt.followUps)
        : undefined,
    };
  }

  /** Step 1 and 2: generate the content, then save it once for this job. */
  private async generateAndSave(
    data: TInput,
    jobId: string,
    progressReporter: ProgressReporter,
  ): Promise<SavedGeneration> {
    const preallocatedEntityId = getPreallocatedEntityId(data);
    const placeholder =
      preallocatedEntityId === undefined
        ? undefined
        : await this.placeholderToFill(data, preallocatedEntityId);

    // Step 1: Generate content (subclass logic)
    const generated = await this.generate(data, progressReporter);
    const generatedForSave = preallocatedEntityId
      ? this.applyPreallocatedEntityId(preallocatedEntityId, generated)
      : generated;

    // Step 2: Create entity
    await this.reportProgress(progressReporter, {
      progress: PROGRESS_STEPS.SAVE,
      message: `Saving ${this.entityType} to database`,
    });

    const entityId = preallocatedEntityId
      ? await this.fillOnce(
          jobId,
          preallocatedEntityId,
          placeholder,
          generatedForSave,
        )
      : await this.createOnce(jobId, generatedForSave);
    return { entityId, generated: generatedForSave };
  }

  /**
   * Create the entity with this job's receipt in the same transaction, so a
   * rerun finds what it created rather than landing a duplicate beside it.
   */
  private async createOnce(
    jobId: string,
    generated: GeneratedContent,
  ): Promise<string> {
    const receipt = await this.context.entityService.applyEntityMutationOnce({
      receipt: savedReceipt(jobId),
      operation: "create",
      followUps: generated.followUps,
      request: {
        entity: {
          id: generated.id,
          entityType: this.entityType,
          content: generated.content,
          metadata: generated.metadata,
          ...(generated.visibility && { visibility: generated.visibility }),
        },
        // What a generation hands back is a whole document.
        options: { ...generated.createOptions, contentForm: "document" },
      },
    });
    return this.recordedEntityId(receipt, jobId);
  }

  private recordedEntityId(
    receipt: EntityMutationReceipt,
    jobId: string,
  ): string {
    if (receipt.operation === "none") {
      throw new Error(`${this.jobTypeName} job ${jobId} recorded no entity`);
    }
    return receipt.entityId;
  }

  /**
   * Run the post-creation hooks unless this job already ran them all, then
   * mark them done; a later run tries only what they left undone. A kill between a follow-up and the mark reruns them;
   * a follow-up job queued with a key of its own is skipped while pending.
   */
  private async followUpOnce(
    data: TInput,
    jobId: string,
    entityId: string,
    progressReporter: ProgressReporter,
    generated: GeneratedContent,
  ): Promise<void> {
    const done = followUpsReceipt(jobId);
    if (await this.context.entityService.getEntityMutationReceipt(done)) {
      await this.retryUnfinished(entityId, generated);
      return;
    }
    await this.afterCreate(data, entityId, progressReporter, generated);
    await this.enqueueGenericCoverImageIfRequested(
      data,
      jobId,
      entityId,
      progressReporter,
      generated,
    );
    await this.context.entityService.applyEntityMutationOnce({
      receipt: done,
      operation: "none",
    });
  }

  /**
   * Widen a common generation result to the subclass's TResult.
   *
   * Irreducible here: TResult is chosen by the subclass, and its extra members
   * arrive through `resultExtras`, a Record<string, unknown>. TypeScript cannot
   * prove that spreading an untyped bag onto the shared fields reconstructs a
   * generic TResult. Eliminating it means moving result construction into each
   * subclass, where TResult is concrete — a change to the handler contract
   * across eight packages, not a local fix.
   */
  private toResult(result: GenerationResult): TResult {
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see the note above: irreducible without moving result construction into all eight subclasses
    return result as TResult;
  }

  private applyPreallocatedEntityId(
    entityId: string,
    generated: GeneratedContent,
  ): GeneratedContent {
    const metadata = { ...generated.metadata };
    let content = generated.content;
    let resultExtras = generated.resultExtras;

    if (typeof metadata["slug"] === "string") {
      metadata["slug"] = entityId;
      content = updateFrontmatterField(content, "slug", entityId);
      resultExtras = { ...resultExtras, slug: entityId };
    }

    return {
      ...generated,
      id: entityId,
      content,
      metadata,
      ...(resultExtras && { resultExtras }),
    };
  }

  private readStub(entityId: string): Promise<BaseEntity | null> {
    return this.context.entityService.getEntity({
      entityType: this.entityType,
      id: entityId,
      visibilityScope: internalFullScope(
        "pre-allocated generation stub update",
      ),
      // As stored: the stub's fields, memberships included, are its header's.
      source: true,
    });
  }

  /**
   * The placeholder this job is to fill: as its data notes it, or, for a job
   * queued without the note, as the entry stands now. One a person has since
   * written or finished is refused before anything is generated.
   */
  private async placeholderToFill(
    data: TInput,
    entityId: string,
  ): Promise<GenerationPlaceholder | undefined> {
    const existing = await this.readStub(entityId);
    if (!existing) return undefined;
    const placeholder = queuedPlaceholder(data) ?? placeholderOf(existing);
    if (!isStillPlaceholder(existing, placeholder)) {
      this.refuseTakenOver(entityId);
    }
    return placeholder;
  }

  private refuseTakenOver(entityId: string): never {
    this.failEarly(
      `${this.entityType}/${entityId} was edited while it waited to be written, so its text was kept and nothing was written over it`,
    );
  }

  /**
   * Fill the placeholder with this job's receipt in the same transaction, so
   * a rerun finds it filled. Written only over the version the merge read:
   * fields changed meanwhile are merged again, and an entry that is no
   * longer the placeholder is left alone.
   */
  private async fillOnce(
    jobId: string,
    entityId: string,
    placeholder: GenerationPlaceholder | undefined,
    generated: GeneratedContent,
  ): Promise<string> {
    const outcome = await writeOnCurrent<BaseEntity>({
      read: () => this.readStub(entityId),
      change: (existing) =>
        placeholder && !isStillPlaceholder(existing, placeholder)
          ? undefined
          : {
              ...existing,
              ...this.mergeStubWithGenerated(existing, generated),
              ...(generated.visibility && { visibility: generated.visibility }),
            },
      write: async (entity, expectedContentHash) => {
        try {
          const receipt =
            await this.context.entityService.applyEntityMutationOnce({
              receipt: savedReceipt(jobId),
              operation: "update",
              followUps: generated.followUps,
              request: {
                entity,
                // The stub's fields and the generated ones, over the
                // generated body.
                options: { contentForm: "document", expectedContentHash },
              },
            });
          this.recordedEntityId(receipt, jobId);
          return {};
        } catch (error) {
          if (error instanceof EntityWriteConflictError) {
            return { skipReason: "content-conflict" };
          }
          throw error;
        }
      },
    });
    if (outcome === "gone") {
      throw new Error(
        `Pre-allocated entity stub not found: ${this.entityType}/${entityId}`,
      );
    }
    if (outcome === "dropped") this.refuseTakenOver(entityId);
    return entityId;
  }

  /** Whether a read of this type hands back its stored document. */
  private readsDocument(): boolean {
    const adapter = this.context.entities.getAdapter(this.entityType);
    return !(
      adapter?.metadataFromFrontmatter === true &&
      adapter.contentIsDocument !== true
    );
  }

  private mergeStubWithGenerated(
    existing: BaseEntity,
    generated: GeneratedContent,
  ): Pick<BaseEntity, "content" | "metadata"> {
    // The stub is read as stored, so its header states its fields, in the
    // order the filled record keeps; its lifecycle fields keep their place
    // but take the generated values alone.
    const existingFrontmatter = parseMarkdown(existing.content).frontmatter;
    const existingMetadata = withoutStubLifecycleFields(existing.metadata);
    const generatedMetadata = withoutUndefined(generated.metadata);
    const generatedParsed = parseMarkdown(generated.content);
    const generatedFrontmatter = withoutUndefined(generatedParsed.frontmatter);

    const mergedFrontmatter = withoutUndefined({
      ...existingFrontmatter,
      status: undefined,
      error: undefined,
      ...generatedMetadata,
      ...generatedFrontmatter,
    });
    const frontmatterSchema =
      this.context.entities.getEffectiveFrontmatterSchema(this.entityType);
    // Validate only — do NOT serialize the parsed result. A default z.object
    // strips unknown keys, which would drop the preserved attachment fields
    // (coverImageId, documents, future user-attached fields) that this merge
    // exists to keep. Serialize the un-parsed mergedFrontmatter below.
    frontmatterSchema?.parse(mergedFrontmatter);

    return {
      content: generateMarkdown(mergedFrontmatter, generatedParsed.content),
      metadata: {
        ...existingMetadata,
        ...generatedMetadata,
      },
    };
  }

  /**
   * The queue failed the job for good, possibly without process() settling
   * (its process died mid-attempt). A stub still generating would otherwise
   * stay generating forever; one already written is left alone.
   */
  async onTerminalError(error: Error, data: TInput): Promise<void> {
    await this.markPreallocatedStubFailed(data, error.message);
  }

  /** Label a placeholder failed while it is still generating, and no other entry. */
  private async markPreallocatedStubFailed(
    data: TInput,
    error: string,
  ): Promise<void> {
    const entityId = getPreallocatedEntityId(data);
    if (!entityId) return;

    try {
      await writeOnCurrent<BaseEntity>({
        read: () =>
          this.context.entityService.getEntity({
            entityType: this.entityType,
            id: entityId,
            visibilityScope: internalFullScope("mark generation stub failed"),
          }),
        change: (existing) =>
          existing.metadata["status"] === "generating"
            ? this.asFailed(existing, error)
            : undefined,
        write: (entity, expectedContentHash) =>
          this.context.entityService.updateEntity({
            entity,
            options: {
              expectedContentHash,
              generationFailure: true,
              carriesNoReadContent: true,
            },
          }),
      });
    } catch (failure) {
      this.logger.warn("Failed to mark generation stub as failed", {
        error: failure,
        entityId,
        entityType: this.entityType,
      });
    }
  }

  private asFailed(existing: BaseEntity, error: string): BaseEntity {
    return {
      ...existing,
      // A read that carries its document has the failure written there;
      // a declared type's read is its body, and its metadata carries it,
      // so the stored header keeps its order.
      content:
        this.readsDocument() && FRONTMATTER_BLOCK.test(existing.content)
          ? updateFrontmatterField(
              updateFrontmatterField(existing.content, "status", "failed"),
              "error",
              error,
            )
          : existing.content,
      metadata: { ...existing.metadata, status: "failed", error },
    };
  }

  private async enqueueGenericCoverImageIfRequested(
    data: TInput,
    jobId: string,
    entityId: string,
    progressReporter: ProgressReporter,
    generated: GeneratedContent,
  ): Promise<void> {
    const coverImage = normalizeGenericCoverImageRequest(data);
    if (!coverImage) return;

    await this.reportProgress(progressReporter, {
      progress: 90,
      message: "Queueing cover image generation",
    });

    const title = generated.title ?? entityId;
    await this.enqueueFollowUp(
      () =>
        this.context.jobs.enqueue(
          imageGenerateJobContract,
          {
            prompt:
              coverImage.prompt ?? `Editorial cover image for: ${title}. `,
            title: `${title} Cover`,
            aspectRatio: "16:9",
            targetEntityType: this.entityType,
            targetEntityId: entityId,
            entityTitle: title,
            entityContent: generated.content,
          },
          {
            toolContext: {
              interfaceType: "job",
              actor: { kind: "service", serviceId: "generation-job-handler" },
            },
            // A rerun of this job queues no second cover while one waits.
            options: {
              source: "generation-job-handler",
              metadata: { operationType: "data_processing" },
              deduplication: "skip",
              deduplicationKey: `${jobId}:cover-image`,
            },
          },
        ),
      `queue the cover image for ${this.entityType}:${entityId}`,
      `cover-image:${this.entityType}:${entityId}`,
    );
  }

  /**
   * Signal an early failure from within `generate()`.
   * Produces a clean `{ success: false, error }` result without logging an error.
   */
  protected failEarly(message: string): never {
    throw new GenerationFailure(message);
  }
}

/**
 * A committed entity read back as the generation that saved it: its title
 * and slug, where its metadata carries them, are what the result reported.
 */
function savedGeneration(
  entity: BaseEntity,
  followUps: Record<string, unknown> | undefined,
): GeneratedContent {
  const title = entity.metadata["title"];
  const slug = entity.metadata["slug"];
  const resultExtras = withoutUndefined({
    title: typeof title === "string" ? title : undefined,
    slug: typeof slug === "string" ? slug : undefined,
  });
  return {
    id: entity.id,
    content: entity.content,
    metadata: entity.metadata,
    ...(followUps && { followUps }),
    ...(typeof title === "string" && { title }),
    ...(Object.keys(resultExtras).length > 0 && { resultExtras }),
  };
}

/**
 * Internal error type for clean early failures (not logged as errors).
 */
class GenerationFailure extends Error {
  constructor(message: string) {
    super(message);
    this.name = "GenerationFailure";
  }
}
