import type { CommandDefinition } from "@brains/deploy-support/cli-kit";
import type { CommandResult } from "./lib/command-result";

/** A built-in `brain` command. */
export type BrainCommand = CommandDefinition<string, CommandResult>;
