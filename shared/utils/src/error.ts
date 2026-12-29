/** A failure already logged at its source. Propagate it without logging it again. */
export class ReportedError extends Error {}

/** One setting the brain refuses, named as its operator wrote it. */
export interface InvalidSetting {
  /** The key in brain.yaml, or the environment variable. */
  name: string;
  inBrainYaml: boolean;
  /** What is wrong with it. */
  message: string;
}

/** The brain's configuration does not validate. Its message has a line per setting. */
export class InvalidSettingsError extends Error {
  readonly settings: readonly InvalidSetting[];

  constructor(settings: readonly InvalidSetting[], options?: ErrorOptions) {
    super(
      [
        "Invalid settings:",
        ...settings.map(
          ({ name, inBrainYaml, message }) =>
            `  - ${name}${inBrainYaml ? "" : " (environment variable)"}: ${message}`,
        ),
      ].join("\n"),
      options,
    );
    this.name = "InvalidSettingsError";
    this.settings = settings;
  }
}

/**
 * Extract a human-readable error message from an unknown error value.
 * Handles Error objects, strings, and other types. When a fallback is
 * given, non-Error values yield the fallback instead of String(error).
 */
export function getErrorMessage(error: unknown, fallback?: string): string {
  if (error instanceof Error) return error.message;
  return fallback ?? String(error);
}

/**
 * Coerce an unknown thrown value to an Error instance, preserving the
 * original when it's already an Error so stack traces and subclasses
 * survive rethrow.
 */
export function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}
