import { capacityReportContract, type CapacityLimit } from "@brains/contracts";
import { WEBSERVER_IDLE_TIMEOUT_SECONDS } from "@brains/http-host";
import type { IJobQueueService } from "@brains/job-queue";
import { collectContract, type IMessageBus } from "@brains/messaging-service";

export interface CapacityReport {
  limits: CapacityLimit[];
  /** Plugins whose answer failed or fell outside the contract */
  unanswered: number;
}

export interface CapacityReportOptions {
  workerConcurrency: number;
  /** Slots brain.yaml sets per job type; others come from their plugin. */
  configuredSlots: Readonly<Record<string, number>>;
  edgeCacheSeconds?: number;
  jobQueue: Pick<IJobQueueService, "getSlottedTypes" | "getDiagnostics">;
  messageBus: Pick<IMessageBus, "collect" | "getHandlerCount">;
}

/**
 * Every limit the brain runs under, in one list: the shell's own (job slots,
 * the HTTP host) and each plugin's, collected over `capacityReportContract`.
 */
export function createCapacityReport(
  options: CapacityReportOptions,
): () => Promise<CapacityReport> {
  return async (): Promise<CapacityReport> => {
    const diagnostics = await options.jobQueue.getDiagnostics();
    const running = (type: string): number =>
      diagnostics.byType
        .filter((row) => row.type === type && row.status === "processing")
        .reduce((sum, row) => sum + row.count, 0);
    const jobs: CapacityLimit[] = [
      {
        area: "jobs",
        limit: "worker slots",
        value: options.workerConcurrency,
        unit: "jobs",
        used: diagnostics.totals.processing,
        setIn: "brain.yaml jobQueue.workerConcurrency",
      },
      ...options.jobQueue
        .getSlottedTypes()
        .map(({ type, slots }): CapacityLimit => ({
          area: "jobs",
          limit: `${type} slots`,
          value: slots,
          unit: "jobs",
          used: running(type),
          setIn:
            type in options.configuredSlots
              ? `brain.yaml jobQueue.slots.${type}`
              : `its plugin's default; brain.yaml jobQueue.slots.${type}`,
        })),
    ];
    const http: CapacityLimit[] = [
      {
        area: "http",
        limit: "idle connection timeout",
        value: WEBSERVER_IDLE_TIMEOUT_SECONDS,
        unit: "seconds",
        setIn: "built in",
      },
      ...(options.edgeCacheSeconds
        ? [
            {
              area: "http",
              limit: "edge cache time for site pages",
              value: options.edgeCacheSeconds,
              unit: "seconds",
              setIn: "brain.yaml http.edgeCacheSeconds",
            },
          ]
        : []),
    ];
    const collected = await collectContract(
      options.messageBus,
      capacityReportContract,
      {},
      "shell",
    );
    return collected.status === "answered"
      ? {
          limits: [...jobs, ...http, ...collected.answers.flat()],
          unanswered: collected.failures.length,
        }
      : { limits: [...jobs, ...http], unanswered: 0 };
  };
}
