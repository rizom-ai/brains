import {
  JobResult,
  PROGRESS_STEPS,
  SdkError,
  defineJobContract,
} from "@brains/contracts";
import type {
  EntityDefinition,
  EntityJobDeclaration,
  EntityJobHandleContext,
  EntityOf,
} from "@brains/sdk/entities";
import {
  contractJob,
  entityRuntime,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import {
  writeOnCurrent,
  type WriteOnCurrentOutcome,
} from "@brains/utils/write-on-current";
import { z } from "@brains/utils/zod";
import { holdsNoText, ownDescription } from "../lib/capture-lines";
import { linkMachine } from "../lib/link-machine";
import { UrlFetcher } from "../lib/url-fetcher";
import { UrlUtils } from "../lib/url-utils";
import {
  linkStatusSchema,
  type LinkMetadata,
  type LinkSource,
  type LinkStatus,
  type linkMetadataSchema,
} from "../schemas/link";
import {
  linkExtractionSchema,
  type LinkExtractionResult,
} from "../templates/extraction-template";

type LinkDefinition = EntityDefinition<"link", typeof linkMetadataSchema>;

const linkCaptureMetadataSchema: z.ZodObject<{
  interfaceId: z.ZodOptional<z.ZodString>;
  userId: z.ZodOptional<z.ZodString>;
  channelId: z.ZodOptional<z.ZodString>;
  channelName: z.ZodOptional<z.ZodString>;
  timestamp: z.ZodOptional<z.ZodString>;
}> = z.object({
  interfaceId: z.string().optional(),
  userId: z.string().optional(),
  channelId: z.string().optional(),
  channelName: z.string().optional(),
  timestamp: z.string().optional(),
});

export type LinkCaptureMetadata = z.output<typeof linkCaptureMetadataSchema>;

/**
 * A capture: the URL, and where the request for it came from. Its link is
 * the URL's own; naming it shows that this job is still to fill it.
 */
export const linkCaptureJobSchema: z.ZodObject<{
  entityId: z.ZodOptional<z.ZodString>;
  url: z.ZodURL;
  metadata: z.ZodOptional<typeof linkCaptureMetadataSchema>;
}> = z.object({
  entityId: z.string().optional(),
  url: z.url(),
  metadata: linkCaptureMetadataSchema.optional(),
});

export type LinkCaptureJobData = z.output<typeof linkCaptureJobSchema>;

/** What a capture answers. */
export const linkCaptureResultSchema: z.ZodObject<{
  success: z.ZodBoolean;
  entityId: z.ZodOptional<z.ZodString>;
  title: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  status: z.ZodOptional<typeof linkStatusSchema>;
  error: z.ZodOptional<z.ZodString>;
}> = z.object({
  success: z.boolean(),
  entityId: z.string().optional(),
  title: z.string().optional(),
  url: z.string().optional(),
  status: linkStatusSchema.optional(),
  error: z.string().optional(),
});

export type LinkCaptureResult = z.output<typeof linkCaptureResultSchema>;

/** The capture a create from a URL queues. */
export const linkCaptureJobContract: ReturnType<
  typeof defineJobContract<typeof linkCaptureJobSchema>
> = defineJobContract({ type: "link:capture", input: linkCaptureJobSchema });

/**
 * The link plugin class ran the same capture under its generation job
 * name; jobs queued under it still run.
 */
export const linkGenerationJobContract: ReturnType<
  typeof defineJobContract<typeof linkCaptureJobSchema>
> = defineJobContract({
  type: "link:generation",
  input: linkCaptureJobSchema,
});

/** Where a capture came from: the channel, else the interface. */
export function linkSource(
  metadata: LinkCaptureMetadata | undefined,
): LinkSource {
  const channelId = metadata?.channelId;
  if (channelId) {
    return {
      ref: `matrix:${channelId}`,
      label: metadata.channelName ?? channelId,
    };
  }
  const interfaceId = metadata?.interfaceId ?? "cli";
  return { ref: `${interfaceId}:local`, label: interfaceId.toUpperCase() };
}

/** Fetch a page through Jina Reader, with the package's key when it has one. */
export function linkFetcher(jinaApiKey: string | undefined): UrlFetcher {
  return new UrlFetcher(jinaApiKey ? { jinaApiKey } : undefined);
}

type LinkRecord = EntityOf<LinkDefinition>;

/** What a capture found, and the step it takes the link by. */
interface LinkFinding {
  readonly step: "capture" | "fail";
  readonly content: string;
  readonly metadata: Omit<LinkMetadata, "status">;
}

/** Write a change to a link over the version it was made from alone. */
function changeLink(
  link: LinkDefinition,
  context: EntityJobHandleContext<LinkCaptureJobData>,
  entityId: string,
  change: (current: LinkRecord) => LinkRecord | undefined,
): Promise<WriteOnCurrentOutcome> {
  return writeOnCurrent<LinkRecord>({
    read: () => context.entities.get(link, entityId),
    change,
    write: async (changed) => {
      try {
        await context.entities.update(link, changed, {
          content: changed.content,
          metadata: changed.metadata,
        });
        return {};
      } catch (error) {
        if (error instanceof SdkError && error.code === "conflict") {
          return { skipReason: "content-conflict" };
        }
        throw error;
      }
    },
  });
}

/** The status a capture's step gives a link; none once it holds text of somebody's. */
function capturedStatus(
  link: LinkRecord,
  step: LinkFinding["step"],
): LinkStatus | undefined {
  return holdsNoText(link)
    ? linkMachine.next(link.metadata.status, step)
    : undefined;
}

/**
 * A link asked for again, when that changes it: one whose capture failed
 * waits for it once more, and one somebody wrote in is their draft.
 */
function askedAgain(link: LinkRecord): LinkRecord | undefined {
  const { processingError: _, ...metadata } = link.metadata;
  if (metadata.status !== "pending" && metadata.status !== "failed")
    return undefined;
  const nobodys = holdsNoText(link);
  const status = linkMachine.next(metadata.status, nobodys ? "retry" : "write");
  return (
    status && {
      ...link,
      content: nobodys ? "" : link.content,
      metadata: {
        ...metadata,
        status,
        description: ownDescription(metadata.description),
      },
    }
  );
}

/** What an extraction did not find, after why where it says so. */
function whyIncomplete(extraction: LinkExtractionResult): string {
  const missing = (["title", "description", "summary"] as const).filter(
    (field) => !extraction[field],
  );
  const listed = [missing.slice(0, -1).join(", "), ...missing.slice(-1)]
    .filter(Boolean)
    .join(" or ");
  return (
    [extraction.error.trim(), listed && `The page gave no ${listed}.`]
      .filter(Boolean)
      .join(" ") || "The page could not be read."
  );
}

/**
 * Write what a capture found, and answer the link as it now is. One that was
 * there when the capture started is written only while it still waits for
 * it: one its owner wrote or published meanwhile stays theirs.
 */
async function saveLink(
  link: LinkDefinition,
  context: EntityJobHandleContext<LinkCaptureJobData>,
  entityId: string,
  wasThere: boolean,
  found: LinkFinding,
): Promise<{ readonly saved: boolean; readonly metadata: LinkMetadata }> {
  const { content } = found;
  if (!wasThere) {
    const metadata = {
      ...found.metadata,
      status: linkMachine.take("pending", found.step),
    };
    await context.entities.create(link, { id: entityId, content, metadata });
    return { saved: true, metadata };
  }
  const outcome = await changeLink(link, context, entityId, (current) => {
    const status = capturedStatus(current, found.step);
    return (
      status && {
        ...current,
        content,
        metadata: { ...found.metadata, status },
      }
    );
  });
  const stored = await context.entities.get(link, entityId);
  if (!stored) throw new Error("The link was deleted while it was captured");
  return { saved: outcome === "written", metadata: stored.metadata };
}

/** Mark a link still waiting for its capture failed, with why, and empty. */
async function failLink(
  link: LinkDefinition,
  context: EntityJobHandleContext<LinkCaptureJobData>,
  reason: string,
): Promise<void> {
  const entityId = UrlUtils.generateEntityId(context.input.url);
  await changeLink(link, context, entityId, (current) => {
    const status = capturedStatus(current, "fail");
    return (
      status && {
        ...current,
        content: "",
        metadata: {
          ...current.metadata,
          status,
          description: ownDescription(current.metadata.description),
          processingError: reason,
        },
      }
    );
  });
}

async function capture(
  link: LinkDefinition,
  context: EntityJobHandleContext<LinkCaptureJobData>,
  fetcher: UrlFetcher,
): Promise<LinkCaptureResult> {
  const { input, progress } = context;
  const { url, metadata } = input;
  const runtime = entityRuntime(context);
  await progress.report({
    progress: PROGRESS_STEPS.START,
    total: 100,
    message: "Starting link capture",
  });
  const entityId = UrlUtils.generateEntityId(url);

  await progress.report({
    progress: PROGRESS_STEPS.INIT,
    total: 100,
    message: "Checking for existing link",
  });
  await changeLink(link, context, entityId, askedAgain);
  const existing = await context.entities.get(link, entityId);
  const waits = existing?.metadata.status === "pending";
  if (existing && !waits) {
    runtime.logger.info("Link already captured, returning existing", {
      url,
      entityId,
    });
    return {
      success: true,
      entityId: existing.id,
      title: existing.metadata.title,
      url,
      status: existing.metadata.status,
    };
  }
  if (existing) {
    runtime.logger.info("Pending link exists, completing extraction", {
      url,
      entityId,
    });
  }

  const source = linkSource(metadata);
  const capturedAt = new Date().toISOString();
  // What a link that cannot be captured goes on saying of itself.
  const known = {
    title: existing?.metadata.title ?? new URL(url).hostname,
    description: ownDescription(existing?.metadata.description),
  };

  await progress.report({
    progress: PROGRESS_STEPS.FETCH,
    total: 100,
    message: "Fetching webpage content",
  });
  const fetched = await fetcher.fetch(url);
  if (
    !fetched.success &&
    (fetched.errorType === "url_not_found" ||
      fetched.errorType === "url_unreachable")
  ) {
    runtime.logger.warn("Link URL not accessible", {
      url,
      errorType: fetched.errorType,
      error: fetched.error,
    });
    const { saved, metadata: kept } = await saveLink(
      link,
      context,
      entityId,
      waits,
      {
        step: "fail",
        content: "",
        metadata: {
          ...known,
          url,
          capturedAt,
          source,
          processingError: fetched.error,
        },
      },
    );
    return {
      success: !saved,
      entityId,
      title: kept.title,
      url,
      status: kept.status,
      ...(saved && { error: `Could not capture link: ${fetched.error}` }),
    };
  }

  await progress.report({
    progress: PROGRESS_STEPS.PROCESS,
    total: 100,
    message: "Extracting content with AI",
  });
  const extraction = await runtime.generate(
    {
      template: "extraction",
      prompt: fetched.success
        ? `Extract structured information from this webpage content:\n\n${fetched.content}`
        : `The URL ${url} could not be fetched. Return success: false with error: "${fetched.error}"`,
      data: { url, hasContent: fetched.success },
      representedIdentity: "none",
    },
    linkExtractionSchema,
  );
  runtime.logger.debug("AI extraction result", { result: extraction });

  await progress.report({
    progress: PROGRESS_STEPS.EXTRACT,
    total: 100,
    message: "Processing extraction results",
  });

  // Incomplete extraction: marked failed, with what it found and what not.
  // Its text stays empty, for somebody to write or a further try to fill.
  if (
    !extraction.success ||
    !extraction.title ||
    !extraction.description ||
    !extraction.summary
  ) {
    runtime.logger.info("Incomplete extraction, saving as failed", { url });
    await progress.report({
      progress: PROGRESS_STEPS.SAVE,
      total: 100,
      message: "Saving what was found",
    });
    const { metadata: kept } = await saveLink(link, context, entityId, waits, {
      step: "fail",
      content: "",
      metadata: {
        title: extraction.title || known.title,
        url,
        description:
          extraction.description || extraction.summary || known.description,
        capturedAt,
        source,
        processingError: whyIncomplete(extraction),
      },
    });
    await progress.report({
      progress: PROGRESS_STEPS.COMPLETE,
      total: 100,
      message: "Link capture incomplete",
    });
    return {
      success: true,
      entityId,
      title: kept.title,
      url,
      status: kept.status,
    };
  }

  await progress.report({
    progress: PROGRESS_STEPS.SAVE,
    total: 100,
    message: `Saving link: "${extraction.title}"`,
  });
  const { metadata: kept } = await saveLink(link, context, entityId, waits, {
    step: "capture",
    content: extraction.summary,
    metadata: {
      title: extraction.title,
      url,
      description: extraction.description,
      capturedAt,
      source,
    },
  });
  await progress.report({
    progress: PROGRESS_STEPS.COMPLETE,
    total: 100,
    message: `Link captured: "${kept.title}"`,
  });
  return {
    success: true,
    entityId,
    title: kept.title,
    url,
    status: kept.status,
  };
}

/**
 * The link's capture under one of the names it is queued by: the page
 * fetched, its title, description and summary extracted, and the link
 * saved as a draft, or marked failed with what was found when the page is
 * out of reach or the extraction is incomplete; a link already captured
 * is answered as it is. Written as the package, as the link plugin class
 * saved it.
 */
export function linkCaptureJob(
  link: () => LinkDefinition,
  contract: typeof linkCaptureJobContract,
  jinaApiKey: string | undefined,
): EntityJobDeclaration<typeof linkCaptureJobSchema> {
  const fetcher = linkFetcher(jinaApiKey);
  return contractJob(contract, {
    handle: async (context): Promise<LinkCaptureResult> => {
      try {
        return await capture(link(), context, fetcher);
      } catch (error) {
        const { logger } = entityRuntime(context);
        logger.error("Link capture job failed", {
          error,
          data: context.input,
        });
        await failLink(link(), context, getErrorMessage(error)).catch(
          (cause: unknown) => {
            logger.warn("Could not mark the link failed", { error: cause });
          },
        );
        return JobResult.failure(error);
      }
    },
  });
}
