import { SdkError } from "@brains/contracts";
import {
  permissionToVisibilityScope,
  scopeEntityReads,
  type ReadOnlyEntityService,
} from "@brains/entity-service";
import { PermissionService, type UserPermissionLevel } from "@brains/templates";
import { isPlainRecord } from "@brains/utils/predicates";
import type { z } from "@brains/utils/zod";
import type { AnalyticsReportDefinition } from "./contracts/analytics";
import type { OperationCall, ReadOperation } from "./contracts/operation";

export interface RunAnalyticsReportRequest {
  type: string;
  params?: unknown;
  entityService: ReadOnlyEntityService;
  permission: UserPermissionLevel;
  /** Only the agent route supplies a caller. Direct MCP retains the individual read. */
  agentCaller?: OperationCall;
}

type ReportDescription = Omit<AnalyticsReportDefinition, "handler"> & {
  agentOnly?: boolean;
};

interface Report {
  description: ReportDescription;
  run(request: RunAnalyticsReportRequest): Promise<Record<string, unknown>>;
}

/** Adapt once at registration. Each provider owns exactly one input parse. */
function fromRead(type: string, operation: ReadOperation): Report {
  const { definition } = operation;
  return {
    description: {
      type,
      description: definition.description,
      params: definition.input,
      minVisibility: definition.permission,
      agentOnly: true,
    },
    async run({ params, agentCaller }): Promise<Record<string, unknown>> {
      if (!agentCaller) throw new SdkError("permission_denied");
      const result = await operation.run(params ?? {}, agentCaller);
      if (!isPlainRecord(result)) throw new SdkError("invalid_response");
      return result;
    },
  };
}

function fromReport<TParams extends z.ZodObject>(
  definition: AnalyticsReportDefinition<TParams>,
): Report {
  const { handler, ...description } = definition;
  return {
    description,
    async run(request): Promise<Record<string, unknown>> {
      const parsed = definition.params.safeParse(request.params ?? {});
      if (!parsed.success) {
        const issues = parsed.error.issues
          .map(
            (issue) => `${issue.path.join(".") || "params"}: ${issue.message}`,
          )
          .join("; ");
        throw new Error(`Invalid params for ${definition.type}: ${issues}`);
      }
      const visibilityScope = permissionToVisibilityScope(request.permission);
      // A visitor's report cannot count drafts, even through a plugin.
      const entityService =
        visibilityScope === "public"
          ? scopeEntityReads(request.entityService, {
              publishedOnly: true,
              visibilityScope,
            })
          : request.entityService;
      return handler(parsed.data, { entityService, visibilityScope });
    },
  };
}

function visible(
  report: ReportDescription,
  permission: UserPermissionLevel | undefined,
  agent: boolean,
): boolean {
  return (
    (agent || !report.agentOnly) &&
    (permission === undefined ||
      PermissionService.hasPermission(
        permission,
        report.minVisibility ?? "public",
      ))
  );
}

/** One permission-filtered catalogue and execution path for all reports. */
export class AnalyticsRegistry {
  private readonly reports = new Map<string, Report>();

  register<TParams extends z.ZodObject>(
    definition:
      | AnalyticsReportDefinition<TParams>
      | { type: string; operation: ReadOperation },
  ): void {
    const previous = this.reports.get(definition.type);
    if (
      previous &&
      (previous.description.agentOnly || "operation" in definition)
    ) {
      throw new Error(`Duplicate analytics report: ${definition.type}`);
    }
    this.reports.set(
      definition.type,
      "operation" in definition
        ? fromRead(definition.type, definition.operation)
        : fromReport(definition),
    );
  }

  unregister(type: string): void {
    this.reports.delete(type);
  }

  getDefinitions(
    permission?: UserPermissionLevel,
    agent = false,
  ): ReportDescription[] {
    return Array.from(
      this.reports.values(),
      (report) => report.description,
    ).filter((report) => visible(report, permission, agent));
  }

  async run(
    request: RunAnalyticsReportRequest,
  ): Promise<Record<string, unknown>> {
    const { type, permission, agentCaller } = request;
    if (
      agentCaller &&
      (agentCaller.userPermissionLevel ?? "public") !== permission
    ) {
      throw new SdkError("permission_denied");
    }
    const report = this.reports.get(type);
    if (!report || !visible(report.description, permission, !!agentCaller)) {
      const available = this.getDefinitions(permission, !!agentCaller).map(
        (item) => item.type,
      );
      throw new Error(
        `Unknown analytics report: ${type}. Available: ${available.join(", ")}`,
      );
    }
    return report.run(request);
  }
}

export type IAnalyticsRegistry = Pick<
  AnalyticsRegistry,
  "register" | "unregister" | "getDefinitions" | "run"
>;
