import { z } from "@brains/utils/zod";
import type { AppInfo } from "./app-info";
import { backgroundWorkInfoSchema } from "./runtime-app-info";
import type {
  RuntimeHealthCheck,
  RuntimeProjectionCircuitSignal,
  RuntimeProjectionSignals,
  RuntimeReadiness,
  RuntimeResourceSignals,
} from "./runtime-health";

/**
 * A daemon's state as the health answers show it. The message and details a
 * daemon reports stay out for everyone: they carry URLs (the webserver names
 * its admin-only preview host) and raw error text.
 */
export interface OperatorDaemonHealth {
  name: string;
  pluginId: string;
  status: string;
  health?: { status: DaemonHealthStatus; lastCheck?: string };
}

type DaemonHealthStatus = NonNullable<
  AppInfo["daemons"][number]["health"]
>["status"];

/** The app half of `/health/operate` for an operator. */
export interface OperatorHealthInfo {
  version: string;
  uptime: number;
  daemons: OperatorDaemonHealth[];
}

/**
 * The app half of `/health/operate` for a caller without a session: what a
 * deploy checks from outside. `brains-ops verify-user` reads each daemon's
 * state, and the stress run records the version it measured.
 */
export const publicHealthInfoSchema: z.ZodObject<{
  version: z.ZodString;
  daemons: z.ZodArray<
    z.ZodObject<{
      name: z.ZodString;
      status: z.ZodString;
      health: z.ZodOptional<
        z.ZodObject<{
          status: z.ZodEnum<{
            healthy: "healthy";
            warning: "warning";
            error: "error";
            unknown: "unknown";
          }>;
        }>
      >;
    }>
  >;
}> = z.object({
  version: z.string(),
  daemons: z.array(
    z.object({
      name: z.string(),
      status: z.string(),
      health: z
        .object({ status: z.enum(["healthy", "warning", "error", "unknown"]) })
        .optional(),
    }),
  ),
});

export type PublicHealthInfo = z.output<typeof publicHealthInfoSchema>;

/**
 * `system_status` for a public caller. Daemons stay out of that tool at every
 * level, so its output stays compact and stable across calls. Entry counts,
 * entity and embedding totals, models, endpoints and interactions are operator
 * data and stay on authenticated surfaces.
 */
export const publicStatusInfoSchema: z.ZodObject<{
  version: z.ZodString;
  uptime: z.ZodNumber;
  backgroundWork: typeof backgroundWorkInfoSchema;
}> = z.object({
  version: z.string(),
  uptime: z.number(),
  backgroundWork: backgroundWorkInfoSchema,
});

export type PublicStatusInfo = z.output<typeof publicStatusInfoSchema>;

export function toOperatorHealthInfo(info: AppInfo): OperatorHealthInfo {
  return {
    version: info.version,
    uptime: info.uptime,
    daemons: info.daemons.map(({ name, pluginId, status, health }) => ({
      name,
      pluginId,
      status,
      ...(health && {
        health: {
          status: health.status,
          ...(health.lastCheck !== undefined && {
            lastCheck: health.lastCheck,
          }),
        },
      }),
    })),
  };
}

export function toPublicHealthInfo(info: OperatorHealthInfo): PublicHealthInfo {
  return {
    version: info.version,
    daemons: info.daemons.map(({ name, status, health }) => ({
      name,
      status,
      ...(health && { health: { status: health.status } }),
    })),
  };
}

/**
 * A readiness check as the health answers show it: its name and one of the
 * fixed statuses. The message and details stay out: they carry raw
 * error text (paths, SQL, stack fragments, upstream responses) and entity ids.
 */
export type HealthCheckStatus = Pick<RuntimeHealthCheck, "name" | "status">;

/** An open projection circuit without its reason, which names entities. */
export type OperatorProjectionCircuitSignal = Omit<
  RuntimeProjectionCircuitSignal,
  "reason"
>;

/**
 * `/health/ready` and `/health/operate` for an operator: status fields and
 * numeric signals. The full readiness stays in-process (`context.readiness()`)
 * and in the log.
 */
export type OperatorRuntimeReadiness = Omit<
  RuntimeReadiness,
  "checks" | "resources"
> & {
  checks: HealthCheckStatus[];
  resources: Omit<RuntimeResourceSignals, "projection"> & {
    projection: Omit<RuntimeProjectionSignals, "openCircuits"> & {
      openCircuits: OperatorProjectionCircuitSignal[];
    };
  };
};

export function toOperatorRuntimeReadiness(
  readiness: RuntimeReadiness,
): OperatorRuntimeReadiness {
  const { projection } = readiness.resources;
  return {
    status: readiness.status,
    operationalStatus: readiness.operationalStatus,
    checkedAt: readiness.checkedAt,
    checks: readiness.checks.map(({ name, status }) => ({ name, status })),
    resources: {
      ...readiness.resources,
      projection: {
        initialized: projection.initialized,
        trackedRoots: projection.trackedRoots,
        openCircuits: projection.openCircuits.map(
          ({ projectionId, openedAt, expiresAt }) => ({
            projectionId,
            openedAt,
            expiresAt,
          }),
        ),
      },
    },
  };
}

/** `/health/ready` for a caller without a session. */
export type PublicRuntimeReadiness = Pick<RuntimeReadiness, "status">;

export function toPublicRuntimeReadiness(
  readiness: RuntimeReadiness,
): PublicRuntimeReadiness {
  return { status: readiness.status };
}

/**
 * The readiness half of `/health/operate` for a caller without a session: the
 * verdict, and each check's name and status, which `brains-ops verify-user`
 * prints when a deploy fails or a check warns.
 */
export type PublicOperationalStatus = Pick<
  RuntimeReadiness,
  "status" | "operationalStatus"
> & { checks: HealthCheckStatus[] };

export function toPublicOperationalStatus(
  readiness: RuntimeReadiness,
): PublicOperationalStatus {
  return {
    status: readiness.status,
    operationalStatus: readiness.operationalStatus,
    checks: readiness.checks.map(({ name, status }) => ({ name, status })),
  };
}
