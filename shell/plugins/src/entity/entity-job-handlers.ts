import type { ImageAspectRatio } from "@brains/contracts";
import type { JobHandler } from "@brains/job-queue";
import { entityRevision } from "@brains/entity-service";
import { parseWithSchema } from "@brains/utils/parse-schema";
import { definedFields } from "@brains/utils/strip-undefined";
import {
  packageSelfCall,
  queuedJobCall,
  serviceJobDataSchema,
  type QueuedJobCall,
  type ServiceJobData,
} from "../service/job-authority";
import type { EntityPluginContext } from "./context";
import type {
  EntityGenerationLink,
  EntityJobDeclaration,
} from "./entity-definition-contract";
import { withEntityRuntime, type EntityRuntimeBinding } from "./entity-runtime";
import { sharedUploadScope } from "../service/upload-registry";
import type { AttachmentResolveRequest } from "../service/attachment-registry";
import { createGenerationAI, jobContext } from "./entity-job-context";
import {
  entityJobAssets,
  entityJobWriter,
  runAuthority,
  type EntityJobWrites,
  type EntityRunAuthority,
} from "./entity-run-authority";
import { linkTargetProblem, writeGenerationLink } from "./generation-links";

/**
 * Bind a declared job that does its own work. It reads as whoever started
 * it, as a service package's job does, and writes the declaring type's
 * records as them.
 */
export function entityJobHandler(
  declaration: EntityJobDeclaration,
  context: EntityPluginContext,
  ownsType: (entityType: string) => boolean,
  writes: EntityJobWrites,
  runtime: (authority: EntityRunAuthority) => EntityRuntimeBinding,
): JobHandler<string, ServiceJobData, unknown> {
  // Queued data names who started the job; data without it is invalid.
  const dataSchema = serviceJobDataSchema(declaration.input);
  return {
    ...(declaration.slots !== undefined && { slots: declaration.slots }),
    // The queue checks a job's data when it is queued and when it runs, and
    // keeps what this answers: the input as written, so it is parsed once.
    validateAndParse(data): ServiceJobData | null {
      const parsed = dataSchema.safeParse(data);
      return parsed.success ? parsed.data : null;
    },
    async process(job, _jobId, progress, signal): Promise<unknown> {
      // Its requester's current access, never more than it was admitted at;
      // a revoked or rebound requester is refused before the job reads.
      const call = await queuedJobCall(context.jobAuthority, job);
      const authority = await runAuthority(context, call, ownsType);
      const base = jobContext(
        context,
        parseWithSchema(declaration.input, job.input),
        progress,
        signal,
        authority.entities,
      );
      return declaration.handle(
        withEntityRuntime(
          {
            ...base,
            entities: Object.freeze({
              ...authority.entities,
              ...entityJobWriter(context, call, authority, ownsType, writes),
            }),
          },
          runtime(authority),
        ),
      );
    },
  };
}

/**
 * Bind a first-party job another package queues through its contract. Its
 * queued data is the contract's input as written, with no requester beside
 * it, so it runs as the package, as the entity plugin classes' job handlers
 * did: it writes its own type at every visibility past the policy, reads
 * other types at the package's grant, and links what it made into a target
 * past the target's action policy.
 */
export function contractJobHandler(
  declaration: EntityJobDeclaration,
  context: EntityPluginContext,
  ownsType: (entityType: string) => boolean,
  writes: EntityJobWrites,
  pluginId: string,
  template: (localName: string) => string,
  mentionedInChat: (id: string) => Promise<boolean>,
): JobHandler<string, unknown, unknown> {
  return {
    ...(declaration.slots !== undefined && { slots: declaration.slots }),
    validateAndParse(data): unknown {
      const parsed = declaration.input.safeParse(data);
      return parsed.success ? parsed.data : null;
    },
    async process(data, _jobId, progress, signal): Promise<unknown> {
      const call: QueuedJobCall = {
        ...packageSelfCall(context.jobAuthority),
        eventContext: { actor: { kind: "service", serviceId: pluginId } },
      };
      const authority = await runAuthority(context, call, ownsType);
      const uploads = context.uploads.scoped(sharedUploadScope);
      const base = jobContext(
        context,
        data,
        progress,
        signal,
        authority.entities,
      );
      return declaration.handle(
        withEntityRuntime(
          {
            ...base,
            entities: Object.freeze({
              ...authority.entities,
              ...entityJobWriter(context, call, authority, ownsType, writes),
            }),
          },
          {
            where: "a contract job",
            reader: authority.entities,
            packageReader: authority.entities,
            ownsType,
            searchWithDistances: (request) =>
              context.entityService.searchWithDistances(request),
            generateObject: (prompt, schema) =>
              context.ai.generateObject(prompt, schema),
            // Through the templates its type declares, as the entity plugin
            // classes' job handlers generated through their own.
            generate: createGenerationAI(context, template, signal).generate,
            anyEntities: {
              service: context.entityService,
              // Public, as the entity plugin classes' job handlers read
              // through the store's default scope; the typed reads and
              // writes reach the package's own types at every visibility.
              scope: () => "public",
            },
            job: {
              logger: context.logger,
              images: Object.freeze({
                canGenerate: (): boolean => context.ai.canGenerateImages(),
                generate: async (
                  prompt: string,
                  options?: {
                    readonly aspectRatio?: ImageAspectRatio | undefined;
                  },
                ): Promise<{
                  readonly dataUrl: string;
                  readonly costMicroUsd?: number | undefined;
                }> => {
                  const { dataUrl, costMicroUsd } =
                    await context.ai.generateImage(
                      prompt,
                      definedFields({ aspectRatio: options?.aspectRatio }),
                    );
                  return { dataUrl, ...definedFields({ costMicroUsd }) };
                },
                canEdit: (): boolean => context.ai.canEditImages(),
                edit: async (
                  image: {
                    readonly bytes: Uint8Array;
                    readonly mediaType: string;
                  },
                  prompt: string,
                  options?: {
                    readonly size?:
                      "1024x1024" | "1536x1024" | "1024x1536" | undefined;
                  },
                ): Promise<{
                  readonly dataUrl: string;
                  readonly costMicroUsd?: number | undefined;
                }> => {
                  const { dataUrl, costMicroUsd } = await context.ai.editImage(
                    { bytes: image.bytes, mediaType: image.mediaType },
                    prompt,
                    definedFields({ size: options?.size }),
                  );
                  return { dataUrl, ...definedFields({ costMicroUsd }) };
                },
                canDescribe: (): boolean => context.ai.canDescribeImages(),
                describe: (
                  image: {
                    readonly bytes: Uint8Array;
                    readonly mediaType: string;
                  },
                  instruction: string,
                ): Promise<string | undefined> =>
                  context.ai.describeImage(
                    { bytes: image.bytes, mediaType: image.mediaType },
                    instruction,
                  ),
              }),
              attachments: Object.freeze({
                resolve: (request: AttachmentResolveRequest) =>
                  context.attachments.resolve({ ...request }),
                key: (request: AttachmentResolveRequest) =>
                  context.attachments.key({ ...request }),
              }),
              uploads: Object.freeze({
                read: (uploadId: string) => uploads.read(uploadId),
                readRecord: (uploadId: string) => uploads.readRecord(uploadId),
              }),
              assets: entityJobAssets(
                context,
                call,
                authority,
                ownsType,
                writes,
              ),
              retireAsset: async (previous, replacement): Promise<void> => {
                const { type, config } = writes.declaring;
                if (
                  config?.binaryStorage !== "asset" ||
                  previous.entityType !== type ||
                  replacement.entityType !== type
                )
                  throw new Error(
                    "A contract job may only retire its own assets",
                  );
                if (await mentionedInChat(previous.id)) return;
                await context.entityService.deleteEntity({
                  entityType: type,
                  id: previous.id,
                  options: {
                    eventContext: call.eventContext,
                    expectedContentHash: previous.contentHash,
                    retireIfUnused: {
                      expectedRevision: entityRevision(previous),
                      replacementId: replacement.id,
                      replacementRevision: entityRevision(replacement),
                    },
                  },
                });
              },
              linkInto: async (
                entityId: string,
                link: EntityGenerationLink,
              ): Promise<void> => {
                const problem = await linkTargetProblem(
                  context,
                  link,
                  authority,
                );
                if (problem) throw new Error(problem);
                await writeGenerationLink(context, entityId, link, authority);
              },
            },
          },
        ),
      );
    },
  };
}
