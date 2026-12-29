import type { FetchLike } from "@brains/utils/fetch-like";
import {
  renderUsage,
  type CommandDefinition,
  type CommandInfo,
  type FlagDefinition,
} from "@brains/deploy-support/cli-kit";
import type { LoadPilotRegistryOptions } from "./load-registry";
import type { FleetBumpDependencies } from "./fleet-bump";
import type { LookupHost } from "./observed-status";
import { type RunCommand as OpsRunCommand } from "@brains/deploy-support/run-subprocess";
import type { SshKeygen } from "./ssh-key-bootstrap";
import type { PilotOffboardDriver } from "./user-offboard";
import type { OffboardBackupStore } from "./offboard-backup";
import type { UserRunner } from "./user-runner";
import type {
  cleanupDirectorySyncStress,
  runDeployedDirectorySyncStress,
  verifyDirectorySyncStressAccess,
} from "./directory-sync-stress-system";
import type {
  cleanupHealthWatchdogSmoke,
  runHealthWatchdogSmoke,
} from "./health-watchdog-smoke";
import type { retireLegacyProjectionJob } from "./legacy-projection-job-recovery";

export interface CommandResult {
  success: boolean;
  message?: string;
}

export interface CommandDependencies extends LoadPilotRegistryOptions {
  runner?: UserRunner;
  readSetupEmail?: () => Promise<string>;
  env?: NodeJS.ProcessEnv | undefined;
  logger?: ((message: string) => void) | undefined;
  fetchImpl?: FetchLike | undefined;
  lookupHost?: LookupHost | undefined;
  verificationRetryAttempts?: number | undefined;
  verificationRetryDelayMs?: number | undefined;
  sleep?: ((delayMs: number) => Promise<void>) | undefined;
  bootstrapRunCommand?: OpsRunCommand | undefined;
  imageLockRunCommand?: OpsRunCommand | undefined;
  fleetBump?: Partial<FleetBumpDependencies> | undefined;
  sshKeygen?: SshKeygen | undefined;
  directorySyncStressRunner?: typeof runDeployedDirectorySyncStress | undefined;
  directorySyncStressAccessRunner?:
    typeof verifyDirectorySyncStressAccess | undefined;
  directorySyncStressCleanupRunner?:
    typeof cleanupDirectorySyncStress | undefined;
  healthWatchdogSmokeRunner?: typeof runHealthWatchdogSmoke | undefined;
  healthWatchdogSmokeCleanupRunner?:
    typeof cleanupHealthWatchdogSmoke | undefined;
  legacyProjectionJobRecoveryRunner?:
    typeof retireLegacyProjectionJob | undefined;
  pilotOffboardDriver?: PilotOffboardDriver | undefined;
  offboardBackups?: OffboardBackupStore | undefined;
}

export type OpsCommand = CommandDefinition<CommandDependencies, CommandResult>;

export const CLI_NAME = "brains-ops";

export const pushToFlag: FlagDefinition = {
  type: "string",
  placeholder: "<target>",
  description: "Push target (`gh` or `github`)",
};

export const dryRunFlag: FlagDefinition = {
  type: "boolean",
  description: "Show what would happen without writing anything",
};

export function usageFailure(command: CommandInfo): CommandResult {
  return { success: false, message: renderUsage(CLI_NAME, command) };
}
