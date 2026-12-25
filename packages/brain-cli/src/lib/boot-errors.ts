import { join } from "node:path";
import { getErrorMessage, InvalidSettingsError } from "@brains/utils/error";
import { formatZodIssueLines } from "@brains/utils/zod-issues";
import { z } from "@brains/utils/zod";
import pkg from "../../package.json" with { type: "json" };

/**
 * Classify the errors that end a boot of the brain in `cwd` into
 * user-friendly messages.
 */
export function formatBootError(error: unknown, cwd: string): string {
  // Before the classes below, which look for words a setting may contain.
  if (error instanceof InvalidSettingsError) {
    return error.settings.some((setting) => setting.inBrainYaml)
      ? `${error.message}\n\nFile: ${join(cwd, "brain.yaml")}`
      : error.message;
  }
  if (error instanceof z.ZodError) {
    return `Boot failed:\n${formatZodIssueLines(error)}`;
  }

  const msg = getErrorMessage(error);

  // Database lock — another instance running
  if (msg.includes("SQLITE_BUSY") || msg.includes("database is locked")) {
    return `Another brain is running in this directory.\nStop it first, then try again.`;
  }

  // Database errors
  if (msg.includes("SQLITE") || msg.includes("database")) {
    return [
      `Database error: ${msg}`,
      "",
      "The data directory was left untouched.",
      "- Check that it is writable and that its disk has free space.",
      "- Make a copy of the data directory before trying anything else.",
      `- If the error persists, report it at ${pkg.bugs}`,
    ].join("\n");
  }

  // Missing API key (shouldn't reach here due to preflight, but just in case)
  if (msg.includes("API_KEY") || msg.includes("api key")) {
    return `API key error: ${msg}\n\nSet the provider key it names in your .env file.`;
  }

  // Plugin config errors
  if (msg.includes("Plugin") || msg.includes("plugin") || msg.includes("Zod")) {
    return `Plugin configuration error: ${msg}\n\nCheck your brain.yaml plugin overrides.`;
  }

  // Network / port errors
  if (msg.includes("EADDRINUSE")) {
    return `Port already in use. Another brain may be running.\nStop it first or configure a different port in brain.yaml.`;
  }

  if (msg.includes("EACCES")) {
    return `Permission denied: ${msg}\n\nCheck file/directory permissions.`;
  }

  // Git sync errors
  if (msg.includes("git") || msg.includes("GIT_SYNC_TOKEN")) {
    return `Git sync error: ${msg}\n\nCheck the repository URL in brain.yaml. For Git sync, set GIT_SYNC_TOKEN in .env to a token with read and write access to the content repository.`;
  }

  // Generic
  return `Boot failed: ${msg}`;
}
