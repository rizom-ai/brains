import {
  getBooleanFlag,
  getStringFlag,
  defineCommand,
} from "@brains/deploy-support/cli-kit";
import { runPilotAgeKeyBootstrap } from "./age-key-bootstrap";
import { runPilotCertBootstrap } from "./cert-bootstrap";
import {
  dryRunFlag,
  pushToFlag,
  usageFailure,
  type CommandResult,
  type OpsCommand,
} from "./ops-command";
import { encryptPilotSecrets } from "./secrets-encrypt";
import { pushPilotSecrets } from "./secrets-push";
import { runPilotSshKeyBootstrap } from "./ssh-key-bootstrap";

export const ageKeyBootstrap: OpsCommand = defineCommand({
  name: "age-key:bootstrap",
  usage: "<repo>",
  description: "Generate the pilot age key and optional GitHub secret",
  flags: { "push-to": pushToFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(ageKeyBootstrap);
    }

    const pushTo = getStringFlag(flags, "push-to");
    return runPilotAgeKeyBootstrap(repo, {
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(pushTo ? { pushTo } : {}),
      ...(dependencies.bootstrapRunCommand
        ? { runCommand: dependencies.bootstrapRunCommand }
        : {}),
    });
  },
});

export const sshKeyBootstrap: OpsCommand = defineCommand({
  name: "ssh-key:bootstrap",
  usage: "<repo>",
  description: "Bootstrap a deploy SSH key and optional GitHub secret",
  flags: { "push-to": pushToFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(sshKeyBootstrap);
    }

    const pushTo = getStringFlag(flags, "push-to");
    return runPilotSshKeyBootstrap(repo, {
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(pushTo ? { pushTo } : {}),
      ...(dependencies.bootstrapRunCommand
        ? { runCommand: dependencies.bootstrapRunCommand }
        : {}),
      ...(dependencies.sshKeygen ? { sshKeygen: dependencies.sshKeygen } : {}),
    });
  },
});

export const certBootstrap: OpsCommand = defineCommand({
  name: "cert:bootstrap",
  usage: "<repo>",
  description: "Issue Cloudflare Origin CA certificates for pilot users",
  flags: {
    handle: {
      type: "string",
      placeholder: "<handle>",
      description:
        "Write local files for one user only; cannot be combined with --push-to",
    },
    "push-to": pushToFlag,
  },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(certBootstrap);
    }

    const handle = getStringFlag(flags, "handle");
    if ("handle" in flags && !handle) return usageFailure(certBootstrap);
    const pushTo = getStringFlag(flags, "push-to");
    return runPilotCertBootstrap(repo, {
      ...(dependencies.env ? { env: dependencies.env } : {}),
      ...(dependencies.fetchImpl ? { fetchImpl: dependencies.fetchImpl } : {}),
      ...(dependencies.logger ? { logger: dependencies.logger } : {}),
      ...(handle ? { handle } : {}),
      ...(pushTo ? { pushTo } : {}),
      ...(dependencies.bootstrapRunCommand
        ? { runCommand: dependencies.bootstrapRunCommand }
        : {}),
    });
  },
});

export const secretsPush: OpsCommand = defineCommand({
  name: "secrets:push",
  usage: "<repo>",
  description: "Push env-backed local secrets to GitHub Secrets",
  flags: { "dry-run": dryRunFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(secretsPush);
    }

    const result = await pushPilotSecrets(repo, {
      env: dependencies.env,
      logger: dependencies.logger,
      dryRun: getBooleanFlag(flags, "dry-run"),
    });
    return {
      success: true,
      message: result.dryRun
        ? `Dry run: would push ${result.pushedKeys.length} secrets`
        : `Pushed ${result.pushedKeys.length} secrets`,
    };
  },
});

export const secretsEncrypt: OpsCommand = defineCommand({
  name: "secrets:encrypt",
  usage: "<repo> <handle>",
  description: "Encrypt pilot secrets for a user with age",
  flags: { "dry-run": dryRunFlag },
  run: async ({ args, flags }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    const handle = args[1];
    if (!repo || !handle) {
      return usageFailure(secretsEncrypt);
    }

    const result = await encryptPilotSecrets(repo, handle, {
      env: dependencies.env,
      logger: dependencies.logger,
      dryRun: getBooleanFlag(flags, "dry-run"),
    });
    return {
      success: true,
      message: result.dryRun
        ? `Dry run: would encrypt ${result.encryptedKeys.length} secrets for ${handle}`
        : `Encrypted ${result.encryptedKeys.length} secrets for ${handle}`,
    };
  },
});

export const secretsEnsureKeys: OpsCommand = defineCommand({
  name: "secrets:ensure-keys",
  usage: "<repo>",
  description:
    "Give every brain without one its own encryption key, in its encrypted secrets",
  run: async ({ args }, dependencies): Promise<CommandResult> => {
    const repo = args[0];
    if (!repo) {
      return usageFailure(secretsEnsureKeys);
    }

    const { ensureBrainEncryptionKeys } = await import("./secrets-ensure-keys");
    const updated = await ensureBrainEncryptionKeys(repo, {
      env: dependencies.env,
      logger: dependencies.logger,
    });
    return {
      success: true,
      message:
        updated.length > 0
          ? `Gave ${updated.length} brain(s) their encryption key: ${updated.join(", ")}`
          : "Every brain has its encryption key",
    };
  },
});
