import type { Tool } from "@brains/mcp-service";
import type { SystemServices } from "./types";
import { jobStatusInputSchema } from "./schemas";
import { z } from "@brains/utils/zod";
import { createSystemTool } from "./tool-helpers";

export function createJobTools(services: SystemServices): Tool[] {
  const { jobs } = services;

  return [
    createSystemTool(
      "job_status",
      "Inspect runtime job status for ready checks only when the prior operation created a job, or for status disputes. Pass jobId for an individual job or batchId for a batch, not both. Without an ID, call this tool with no arguments to list active jobs and batches; do not ask the user for an ID first. Do not argue from the transcript alone.",
      jobStatusInputSchema,
      async (input, context) => {
        if (input.jobId) {
          if (input.batchId)
            return {
              success: false,
              code: "invalid_input",
              error: "Pass either jobId or batchId, not both.",
            };
          const job = await jobs.getStatus(input.jobId);
          if (!job)
            return {
              success: false,
              code: "not_found",
              error: `No job found with ID: ${input.jobId}`,
            };
          // A handle allows polling, not reading another operation's payload or result.
          return { success: true, data: { jobId: job.id, status: job.status } };
        }
        // A failed job's error is raw runtime text (paths, driver messages);
        // a public caller sees the failure counts without it.
        const showErrors = services.permissionService.hasPermission(
          context.userPermissionLevel ?? "public",
          "trusted",
        );
        if (input.batchId) {
          const batch = await jobs.getBatchStatus(input.batchId);
          if (!batch) {
            return {
              success: false,
              error: `No batch found with ID: ${input.batchId}`,
            };
          }
          const pct =
            batch.totalOperations > 0
              ? Math.round(
                  (batch.completedOperations / batch.totalOperations) * 100,
                )
              : 0;
          return {
            success: true,
            data: {
              batchId: input.batchId,
              status: batch.status,
              progress: {
                total: batch.totalOperations,
                completed: batch.completedOperations,
                failed: batch.failedOperations,
                percentComplete: pct,
              },
              currentOperation: batch.currentOperation,
              ...(showErrors && { errors: batch.errors }),
            },
          };
        }

        const activeJobs = await jobs.getActiveJobs(input.jobTypes);
        const activeBatches = await jobs.getActiveBatches();
        return {
          success: true,
          data: {
            summary: {
              activeJobs: activeJobs.length,
              activeBatches: activeBatches.length,
            },
            jobs: activeJobs.map((j) => ({
              id: j.id,
              type: j.type,
              status: j.status,
              priority: j.priority,
              retryCount: j.retryCount,
              createdAt: new Date(j.createdAt).toISOString(),
              startedAt: j.startedAt
                ? new Date(j.startedAt).toISOString()
                : null,
            })),
            batches: activeBatches.map((b) => ({
              batchId: b.batchId,
              status: b.status.status,
              totalOperations: b.status.totalOperations,
              completedOperations: b.status.completedOperations,
              failedOperations: b.status.failedOperations,
              currentOperation: b.status.currentOperation,
              pluginId: b.metadata.metadata.pluginId,
              ...(showErrors && { errors: b.status.errors }),
            })),
          },
        };
      },
      {
        visibility: "public",
        sideEffects: "none",
        changesByItself: true,
        outputSchema: z.union([
          z.object({ jobId: z.string(), status: z.string() }),
          z.looseObject({
            batchId: z.string(),
            status: z.string(),
            progress: z.object({
              total: z.number(),
              completed: z.number(),
              failed: z.number(),
              percentComplete: z.number(),
            }),
          }),
          z.object({
            summary: z.object({
              activeJobs: z.number(),
              activeBatches: z.number(),
            }),
            jobs: z.array(
              z.looseObject({ id: z.string(), status: z.string() }),
            ),
            batches: z.array(
              z.looseObject({ batchId: z.string(), status: z.string() }),
            ),
          }),
        ]),
      },
    ),
  ];
}
