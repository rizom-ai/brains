import { existsSync, mkdirSync } from "fs";
import { join, resolve } from "path";
import {
  defineCommand,
  getBooleanFlag,
  getStringFlag,
  type FlagDefinitions,
} from "@brains/deploy-support/cli-kit";
import {
  KEY_PROVIDER_IDS,
  keyEnvVar,
  PROVIDERS,
  type KeyProviderId,
} from "@brains/ai-service/providers";
import type { BrainCommand } from "./brain-command";
import type { ScaffoldOptions } from "./commands/init";
import type { CommandResult } from "./lib/command-result";
import { CANONICAL_CHAT_MODEL } from "./model/canonical-model";

export const initCommand: BrainCommand = defineCommand({
  name: "init",
  usage: "<dir>",
  description: "Scaffold a new brain instance",
  flags: {
    recipe: {
      type: "string",
      placeholder: "<name>",
      description:
        "Scaffold recipe: headless, personal, professional, team (default: personal)",
    },
    domain: {
      type: "string",
      placeholder: "<domain>",
      description: "Production domain (required to deploy; omit for local use)",
    },
    "content-repo": {
      type: "string",
      placeholder: "<repo>",
      description: "Content repo (e.g. github:user/brain-data)",
    },
    backend: {
      type: "string",
      placeholder: "<name>",
      description:
        "Secret backend (default: none — env vars resolved by varlock)",
    },
    ...providerKeyFlagDefinitions(),
    model: {
      type: "string",
      placeholder: "<model>",
      description: `Chat model written to brain.yaml (default: ${CANONICAL_CHAT_MODEL})`,
    },
    "image-model": {
      type: "string",
      placeholder: "<model>",
      description: "Image model written to brain.yaml (default: gpt-image-2)",
    },
    deploy: {
      type: "boolean",
      description: "Include Kamal deploy files (config/deploy.yml, CI, hooks)",
    },
    regen: {
      type: "boolean",
      description:
        "Regenerate deploy scaffolding from current scaffold sources",
    },
    "no-interactive": {
      type: "boolean",
      description: "Skip interactive prompts (use flag values as-is)",
    },
  },
  run: async ({ args, flags }, cwd): Promise<CommandResult> => {
    const target = args[0];
    if (!target) {
      return {
        success: false,
        message:
          "Usage: brain init <directory> [--recipe personal] [--backend none] [--deploy] [--regen]",
      };
    }

    const model = getStringFlag(flags, "model");
    const imageModel = getStringFlag(flags, "image-model");
    const apiKeys = Object.fromEntries(
      KEY_PROVIDER_IDS.flatMap((provider) => {
        const key = getStringFlag(flags, providerKeyFlag(provider));
        return key ? [[keyEnvVar(provider), key]] : [];
      }),
    );
    const dir = resolve(cwd, target);

    // Build the initial options from flags. These act as defaults / pre-filled
    // values when prompting, and as the complete config when running
    // non-interactively.
    const { BRAIN_RECIPE_NAMES, isBrainRecipeName } =
      await import("./lib/brain-recipes");
    const rawRecipe = getStringFlag(flags, "recipe") ?? "personal";
    if (!isBrainRecipeName(rawRecipe)) {
      return {
        success: false,
        message: `Unknown recipe "${rawRecipe}". Available: ${BRAIN_RECIPE_NAMES.join(", ")}`,
      };
    }

    const initialOptions: ScaffoldOptions = {
      recipe: rawRecipe,
      domain: getStringFlag(flags, "domain"),
      contentRepo: getStringFlag(flags, "content-repo"),
      backend: getStringFlag(flags, "backend"),
      deploy: getBooleanFlag(flags, "deploy"),
      regen: getBooleanFlag(flags, "regen"),
      apiKeys: Object.keys(apiKeys).length > 0 ? apiKeys : undefined,
      model,
      imageModel,
    };

    // Prompt for missing values when running interactively. Tests and CI
    // pass --no-interactive (or run in a non-TTY environment) to skip prompts.
    const { promptInitOptions, isInteractive } =
      await import("./lib/init-prompts");
    const interactive =
      !getBooleanFlag(flags, "no-interactive") && isInteractive();

    const finalOptions = interactive
      ? await promptInitOptions(initialOptions, dir)
      : initialOptions;

    if (finalOptions.deploy) {
      const { deployRefusal } = await import("./commands/init");
      const refusal = deployRefusal(dir, finalOptions.recipe);
      if (refusal) return { success: false, message: refusal };
    }

    // The keys, from flags or from the questions, must cover the models the
    // brain runs, or init would write a brain that cannot start.
    if (finalOptions.apiKeys) {
      const { checkModelKeys } = await import("./lib/preflight");
      const keyCheck = checkModelKeys(finalOptions.apiKeys, {
        model: finalOptions.model ?? CANONICAL_CHAT_MODEL,
        imageModel: finalOptions.imageModel,
      });
      for (const warning of keyCheck.warnings) console.warn(warning);
      if (!keyCheck.ok) {
        return { success: false, message: keyCheck.message ?? "" };
      }
    }

    const firstRun = !existsSync(join(dir, "brain.yaml"));
    const keptEnv = existsSync(join(dir, ".env"));
    mkdirSync(dir, { recursive: true });
    const { scaffold } = await import("./commands/init");
    const { keptDeployFiles } = scaffold(dir, finalOptions);

    return {
      success: true,
      message: [
        `Brain instance ready in ${dir}`,
        ...(keptEnv && finalOptions.apiKeys
          ? [
              "Kept your existing .env. Add any new provider keys there before starting.",
            ]
          : []),
        ...keptDeployFiles.map(
          (file) =>
            `Kept ${file}: it differs from this version's file and may hold your edits. brain init ${target} --deploy --regen replaces it.`,
        ),
        ...(firstRun ? firstRunSteps(dir, finalOptions, keptEnv) : []),
      ].join("\n"),
    };
  },
});

function firstRunSteps(
  dir: string,
  options: ScaffoldOptions,
  keptEnv: boolean,
): string[] {
  const headless = options.recipe === "headless";
  return [
    "",
    ...(!keptEnv && !options.apiKeys
      ? [
          "Create .env in the new directory with permissions 600 and add your model keys (OPENAI_API_KEY for the defaults).",
        ]
      : []),
    ...(options.contentRepo
      ? ["Set GIT_SYNC_TOKEN in .env for Git sync."]
      : []),
    `cd '${dir.replaceAll("'", "'\\''")}'`,
    "bun install",
    ...(headless
      ? [
          "",
          "Set your MCP client to run brain start over stdio in this directory.",
        ]
      : [
          "bunx brain start",
          "",
          "Open the one-time /setup link from the terminal or your email and register a passkey.",
          "In Studio, check the audience before saving your first note. See README.md for a practice question.",
        ]),
  ];
}

function providerKeyFlag(provider: KeyProviderId): string {
  return `${provider}-api-key`;
}

/** One `--<provider>-api-key` init flag per key provider. */
function providerKeyFlagDefinitions(): FlagDefinitions {
  return Object.fromEntries(
    KEY_PROVIDER_IDS.map((provider) => [
      providerKeyFlag(provider),
      {
        type: "string",
        placeholder: "<key>",
        description: `${PROVIDERS[provider].label} key written to .env as ${keyEnvVar(provider)} (skips the prompt)`,
      },
    ]),
  );
}
