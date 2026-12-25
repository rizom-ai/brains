import { authServiceOf } from "@brains/auth-service";
import { getErrorMessage } from "@brains/utils/error";
import type { BootedBrain } from "../lib/boot";
import type { CommandResult } from "../lib/command-result";
import { bootRegisterOnly } from "./operate";

/**
 * Give the operator of this machine a new first-passkey link, in place of one
 * that was mailed and never arrived. It is a command and not a tool, so
 * nobody who reaches the brain over the network or in chat can end the
 * mailed link.
 */
export async function newSetupLink(cwd: string): Promise<CommandResult> {
  let brain: BootedBrain | undefined;
  try {
    const booted = await bootRegisterOnly(cwd);
    if ("failure" in booted) return booted.failure;
    brain = booted.brain;

    const registry = brain.getShell().getAuthRegistry?.();
    if (!registry) {
      return {
        success: false,
        message: "This brain has no sign-in to set up.",
      };
    }
    const setup = await authServiceOf(registry).replaceSetupLink();
    if (!setup) {
      return {
        success: false,
        message:
          "Someone can sign in to this brain already, so it has no first setup link. Sign in, or see `brain help auth reset-passkeys` if nobody can.",
      };
    }
    return {
      success: true,
      message: [
        setup.setupUrl,
        "",
        `Whoever opens it first becomes the owner. It works once, until ${new Date(setup.expiresAt * 1000).toISOString()} or the next restart of the brain. The link sent or logged before no longer works.`,
      ].join("\n"),
    };
  } catch (error) {
    return {
      success: false,
      message: `Failed to make a new setup link: ${getErrorMessage(error)}`,
    };
  } finally {
    await brain?.stop?.();
  }
}
