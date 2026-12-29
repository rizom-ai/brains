import { SdkError } from "@brains/contracts";
import type { JobHandler } from "@brains/job-queue";
import type { Logger } from "@brains/utils/logger";
import type { ProgressReporter } from "@brains/utils/progress";
import type { z } from "@brains/utils/zod";
import type { ServicePluginContext } from "./context";
import {
  firstPartyJobHandlerOf,
  type FirstPartyJobHandler,
} from "./first-party-service";
import {
  admitPackageJob,
  queuedJobCall,
  serviceJobDataSchema,
  type ServiceJobData,
} from "./job-authority";
import {
  bindServiceJobRuntimeType,
  unbindServiceJobRuntimeType,
} from "./job-definition-runtime";
import { serviceJobStatus } from "./job-status";
import type { ServiceCall, ServiceCalls } from "./service-calls";
import type {
  AnyServiceJobDefinition,
  ServiceJobBinding,
  ServiceJobReference,
  ServiceJobStatus,
  ServiceJobs,
} from "./service-definition-contract";
import {
  getServiceJobHandler,
  parseServiceDeadline,
} from "./service-definition-contract";

function runtimeJobHandler(
  binding: ServiceJobBinding,
  context: ServicePluginContext,
  withCall: <T>(call: ServiceCall, run: () => Promise<T>) => Promise<T>,
): JobHandler<string, ServiceJobData, unknown> {
  const definition = binding.definition;
  const handler = getServiceJobHandler(binding);
  // Queued data names who started the job; data without it is invalid.
  const dataSchema = serviceJobDataSchema(definition.input);
  return {
    ...(definition.deadline
      ? { executionTimeoutMs: parseServiceDeadline(definition.deadline) }
      : {}),
    validateAndParse(data): ServiceJobData | null {
      const parsed = dataSchema.safeParse(data);
      return parsed.success ? parsed.data : null;
    },
    async process(
      job: ServiceJobData,
      _jobId: string,
      progress: ProgressReporter,
      signal: AbortSignal,
    ): Promise<unknown> {
      // The job reads and writes with its requester's current access, never
      // more than it was admitted at; a revoked requester's job is refused here.
      // A job the package queued for itself runs as the package.
      const call: ServiceCall = await queuedJobCall(context.jobAuthority, job);
      const { input } = job;
      const output = await withCall(call, () =>
        handler({ input, signal, progress }),
      );
      const parsed = definition.output.safeParse(output);
      if (!parsed.success) {
        throw new SdkError("invalid_response", {
          message: `Job "${definition.name}" answered outside its output schema`,
          cause: parsed.error,
        });
      }
      // Stored as the handler answered; a status read parses it, once.
      return output;
    },
  };
}

/** The service whose jobs are registered and queued. */
export interface JobOwner {
  readonly id: string;
  readonly publicId: string;
  readonly calls: ServiceCalls;
  readonly logger: () => Logger;
  readonly context: () => ServicePluginContext;
}

/** The jobs a service package registers, and the `jobs` its slots queue them with. */
export class ServiceJobRegistry {
  private readonly registeredJobs = new Set<AnyServiceJobDefinition>();
  private readonly owner: JobOwner;

  public constructor(owner: JobOwner) {
    this.owner = owner;
  }

  /**
   * Register the definition's jobs, each run as its requester, then those
   * its class registered; a job name is registered once.
   */
  public register(
    context: ServicePluginContext,
    bindings: readonly ServiceJobBinding[],
    jobHandlers: () => readonly FirstPartyJobHandler[],
  ): void {
    const names = new Set<string>();
    for (const binding of bindings) {
      const job = binding.definition;
      if (names.has(job.name)) {
        throw new Error(
          `Service "${this.owner.publicId}" registers job "${job.name}" more than once`,
        );
      }
      names.add(job.name);
      this.registeredJobs.add(job);
      bindServiceJobRuntimeType(job, `${this.owner.id}:${job.name}`);
      context.jobs.registerHandler(
        job.name,
        runtimeJobHandler(binding, context, (call, run) =>
          this.owner.calls.run(call, run),
        ),
      );
    }
    // As its class registered them, each run as the package.
    const asWritten = jobHandlers();
    for (const job of asWritten) {
      if (names.has(job.type)) {
        throw new Error(
          `Service "${this.owner.publicId}" registers job "${job.type}" more than once`,
        );
      }
      names.add(job.type);
      context.jobs.registerHandler(
        job.type,
        firstPartyJobHandlerOf(job, {
          logger: this.owner.logger(),
          // As its class's handler ran: as the package.
          run: (process) =>
            this.owner.calls.run(this.owner.calls.packageCall(), process),
        }),
      );
    }
  }

  /** Unbind the registered jobs' runtime types, as the package shuts down. */
  public release(): void {
    for (const job of this.registeredJobs) {
      unbindServiceJobRuntimeType(job, `${this.owner.id}:${job.name}`);
    }
    this.registeredJobs.clear();
  }

  public jobs(): ServiceJobs {
    const context = this.owner.context();
    // Only this service's own job of that name; another job's result, even
    // one the definition's output schema happens to parse, is not the package's.
    const ownStatus = async <TDefinition extends AnyServiceJobDefinition>(
      definition: TDefinition,
      id: string,
    ): Promise<ServiceJobStatus<z.output<TDefinition["output"]>> | null> => {
      const job = await context.jobs.getStatus(id);
      return job?.type === `${this.owner.id}:${definition.name}`
        ? serviceJobStatus(definition, job)
        : null;
    };
    return {
      enqueue: async <TDefinition extends AnyServiceJobDefinition>(
        definition: TDefinition,
        input: z.input<TDefinition["input"]>,
      ): Promise<ServiceJobReference<TDefinition>> => {
        if (!this.registeredJobs.has(definition)) {
          throw new Error(
            `Service "${this.owner.publicId}" cannot enqueue unregistered job "${definition.name}"`,
          );
        }
        // Refused here, but queued as written: the worker parses it, once.
        definition.input.parse(input);
        const toolContext = this.owner.calls.toolContext.getStore();
        // A tool's or a route's caller starts the job; outside one, this
        // service, and queued by the package acting as itself, the job runs
        // as the package.
        const data = await admitPackageJob(
          context.jobAuthority,
          this.owner.calls.getStore()?.caller,
          input,
        );
        const maxRetries = definition.retry
          ? definition.retry.attempts - 1
          : undefined;
        const id = await context.jobs.enqueue({
          type: definition.name,
          data,
          ...(toolContext ? { toolContext } : {}),
          options: {
            source: this.owner.id,
            metadata: {
              operationType: "data_processing",
              pluginId: this.owner.id,
            },
            ...(maxRetries !== undefined ? { maxRetries } : {}),
          },
        });
        return Object.freeze({
          id,
          status: () => ownStatus(definition, id),
        });
      },
      status: ownStatus,
    };
  }
}
