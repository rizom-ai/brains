import type { DeployScriptName } from "@brains/deploy-support";

/** The build packages exactly the scripts that a single-brain deployment needs. */
export const scaffoldDeployScripts: readonly DeployScriptName[] = [
  "create-predeploy-backup.ts",
  "predeploy-backup-capture.ts",
  "predeploy-backup-remote-steps.ts",
  "predeploy-backup-report.ts",
  "prepare-brain-volume.ts",
  "move-brain-volume.ts",
  "place-restored-brain.ts",
  "cloudflare-api.ts",
  "deploy-log.ts",
  "hetzner-api.ts",
  "install-health-watchdog.ts",
  "install-nightly-backup.ts",
  "keep-brain-config.ts",
  "origin-firewall.ts",
  "provision-server.ts",
  "verify-host.ts",
  "verify-origin.ts",
  "pull-local-models.ts",
  "reload-homeserver.ts",
  "restore-homeserver.ts",
  "update-dns.ts",
  "write-kamal-secrets.ts",
  "write-ssh-key.ts",
];
