export { initPilotRepo, type InitPilotRepoResult } from "./init";
export {
  loadPilotRegistry,
  type LoadPilotRegistryOptions,
} from "./load-registry";
export {
  runtimeImageTag,
  sitePackagesFor,
  requiredImages,
  resolveImageBuilds,
  runResolveMissingImages,
  type ImageRequirementSource,
  type RequiredImage,
  type ResolveImageBuildsOptions,
  type RunResolveMissingImagesOptions,
} from "./images";
export {
  derivePilotAliases,
  derivePreviewDomain,
  type PreviewDomainOptions,
} from "./preview-domain";
export { writeUsersTable } from "./render-users-table";
export { onboardUser } from "./onboard-user";
export { addPilotUser } from "./user-add";
export {
  assertPilotUsersRemoved,
  createPilotOffboardDriver,
  offboardPilotUsers,
  type OffboardPilotUserPlan,
  type OffboardPilotUsersOptions,
  type OffboardPilotUsersResult,
  type PilotOffboardDnsRecord,
  type PilotOffboardDriver,
  type PilotOffboardInspection,
  type PilotOffboardServer,
  type PilotOffboardTarget,
} from "./user-offboard";
export { reconcileCohort } from "./reconcile-cohort";
export { reconcileAll } from "./reconcile-all";
export { parseArgs, type ParsedArgs } from "./parse-args";
export {
  bootstrapPilotAgeKey,
  extractAgeIdentity,
  runPilotAgeKeyBootstrap,
} from "./age-key-bootstrap";
export {
  bootstrapPilotSshKey,
  runPilotSshKeyBootstrap,
} from "./ssh-key-bootstrap";
export {
  bootstrapPilotOriginCertificate,
  runPilotCertBootstrap,
} from "./cert-bootstrap";
export { encryptPilotSecrets } from "./secrets-encrypt";
export { pushPilotSecrets } from "./secrets-push";
export { verifyPilotUser } from "./verify-user";
export {
  assertDirectorySyncStressTarget,
  directorySyncStressPlanSchema,
  directorySyncStressProfileSchema,
  directorySyncStressReportSchema,
  resolveDirectorySyncStressPlan,
  runDirectorySyncStressPlan,
  sampleStressHealth,
  stressMetricsFailure,
  type DirectorySyncStressDriver,
  type DirectorySyncStressPhase,
  type DirectorySyncStressPlan,
  type DirectorySyncStressProfile,
  type DirectorySyncStressReport,
} from "./directory-sync-stress";
export {
  cleanupDirectorySyncStress,
  runDeployedDirectorySyncStress,
  verifyDirectorySyncStressAccess,
  type CleanupDirectorySyncStressOptions,
  type CleanupDirectorySyncStressResult,
  type DeployedDirectorySyncStressOptions,
  type DeployedDirectorySyncStressResult,
  type VerifyDirectorySyncStressAccessOptions,
  type VerifyDirectorySyncStressAccessResult,
} from "./directory-sync-stress-system";
export {
  assertHealthWatchdogSmokeTarget,
  cleanupHealthWatchdogSmoke,
  renderHealthWatchdogSmokeRemoteScript,
  runHealthWatchdogSmoke,
  type CleanupHealthWatchdogSmokeOptions,
  type CleanupHealthWatchdogSmokeResult,
  type HealthWatchdogSmokeOptions,
  type HealthWatchdogSmokeResult,
  type HealthWatchdogSmokeTarget,
} from "./health-watchdog-smoke";
export { runCommand } from "./run-command";
export type { CommandResult } from "./ops-command";
export {
  pilotSchema,
  cohortSchema,
  canonicalBundleIdSchema,
  CAPABILITY_BUNDLE_CONTRACT,
  type PilotConfig,
  type CohortConfig,
} from "./schema";
