import {
  generateExecuteContract,
  generateReportFailureContract,
} from "@brains/contracts";
import type { ContentVisibility } from "@brains/entity-service";
import { getErrorMessage } from "@brains/utils/error";
import { definedFields } from "@brains/utils/strip-undefined";
import {
  admitPackageJob,
  packageReadScope,
  packageSelfCall,
} from "../service/job-authority";
import { generationSource } from "./declarative-jobs";
import type { AnyEntityDefinition } from "./entity-definition-contract";
import type { DeclaredEntityHost, Release } from "./declared-entity-host";

/** The generation the content pipeline schedules for a declared type. */

export function answerScheduledGeneration(host: DeclaredEntityHost): Release[] {
  const scheduled = host.definition.scheduledGeneration;
  if (!scheduled) return [];
  return [
    host
      .context()
      .messaging.answer(generateExecuteContract, async ({ entityType }) => {
        if (entityType === host.entityType) {
          await runScheduledGeneration(host, scheduled);
        }
      }),
  ];
}

/**
 * Answer the content pipeline's schedule for this type: list the material
 * the declaration names, pick from it, and queue this type's generation.
 * Nothing to write from is reported back rather than thrown.
 */
async function runScheduledGeneration(
  host: DeclaredEntityHost,
  scheduled: NonNullable<AnyEntityDefinition["scheduledGeneration"]>,
): Promise<void> {
  const context = host.context();
  const reportFailure = (error: string): Promise<void> =>
    context.messaging.command(generateReportFailureContract, {
      entityType: host.entityType,
      error,
    });
  try {
    // The package starts this run, so it reads as itself, at its own
    // grant: its own types at every visibility, others as the grant allows.
    const self = packageSelfCall(context.jobAuthority);
    const access = await self.access();
    const scope = (entityType: string): ContentVisibility =>
      packageReadScope(self, host.ownsType(entityType), access);
    const sources = await context.entityService.listEntities({
      entityType: scheduled.from.entityType,
      options: {
        limit: scheduled.from.limit,
        filter: {
          visibilityScope: scope(scheduled.from.entityType),
          ...(scheduled.from.status !== undefined && {
            metadata: { status: scheduled.from.status },
          }),
        },
      },
    });
    const data = await scheduledInput(
      host,
      scheduled,
      sources.map(({ id }) => id),
      scope(host.entityType),
    );
    if (!data) {
      await reportFailure(
        `No ${[scheduled.from.status, scheduled.from.entityType]
          .filter(Boolean)
          .join(" ")} available to write a ${host.entityType} from`,
      );
      return;
    }
    // Queued as the package, so the generation runs as the package too,
    // with the entries it is written from beside its input.
    const queued = {
      ...(await admitPackageJob(context.jobAuthority, undefined, data)),
      ...definedFields({ source: generationSource(data) }),
    };
    // A refused enqueue is retried until the queue admits it; the
    // schedule does not come again until its next cycle.
    await host.retries().run(
      () =>
        context.jobs.enqueue({
          type: `${host.entityType}:generation`,
          data: queued,
          toolContext: {
            interfaceType: "job",
            actor: { kind: "service", serviceId: host.id },
          },
        }),
      `queue a scheduled ${host.entityType} generation`,
      `generate:${host.entityType}`,
    );
  } catch (error) {
    await reportFailure(getErrorMessage(error));
  }
}

/** The generation input for a schedule, or null when nothing qualifies. */
async function scheduledInput(
  host: DeclaredEntityHost,
  scheduled: NonNullable<AnyEntityDefinition["scheduledGeneration"]>,
  sourceIds: readonly string[],
  visibilityScope: ContentVisibility,
): Promise<Record<string, unknown> | null> {
  if (sourceIds.length === 0) return null;
  const sourceEntityType = scheduled.from.entityType;
  if (scheduled.mode === "batch") {
    return { sourceEntityType, sourceEntityIds: [...sourceIds] };
  }
  // One at a time: a source this type was already written from — named
  // in its sourceEntityType/sourceEntityId metadata — is skipped.
  const { entityService } = host.context();
  const derived = await Promise.all(
    sourceIds.map((sourceEntityId) =>
      entityService.listEntities({
        entityType: host.entityType,
        options: {
          filter: {
            visibilityScope,
            metadata: { sourceEntityType, sourceEntityId },
          },
          limit: 1,
        },
      }),
    ),
  );
  const sourceEntityId = sourceIds.find(
    (_id, index) => derived[index]?.length === 0,
  );
  return sourceEntityId ? { sourceEntityType, sourceEntityId } : null;
}
