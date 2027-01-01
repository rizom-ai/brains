import { z } from "@brains/utils/zod";
import { GIT_CONNECT_REFUSED_AT_SYNC } from "./git-connect-refusal";

const issueKindSchema: z.ZodEnum<{
  quarantined: "quarantined";
  import: "import";
  export: "export";
  placement: "placement";
  git: "git";
  source: "source";
  connection: "connection";
}> = z.enum([
  "quarantined",
  "import",
  "export",
  "placement",
  "git",
  "source",
  // The repository is configured and was not connected; stands until it is.
  "connection",
]);
export type DirectorySyncIssueKind = z.output<typeof issueKindSchema>;

/** The longest path an issue keeps, in characters. */
export const MAX_ISSUE_PATH_LENGTH = 300;

export const directorySyncIssueSchema: z.ZodObject<{
  id: z.ZodString;
  kind: typeof issueKindSchema;
  path: z.ZodOptional<z.ZodString>;
  message: z.ZodString;
  occurredAt: z.ZodString;
}> = z.object({
  id: z.string().min(1),
  kind: issueKindSchema,
  path: z.string().min(1).max(MAX_ISSUE_PATH_LENGTH).optional(),
  message: z.string().min(1).max(400),
  occurredAt: z.string().datetime(),
});
export type DirectorySyncIssue = z.output<typeof directorySyncIssueSchema>;

export function isImportIssue(issue: DirectorySyncIssue): boolean {
  return issue.kind === "import" || issue.kind === "quarantined";
}

/**
 * A sync that first reached the repository and refused to connect it is the
 * refusal a start makes, and stands as that one does.
 */
export function standingKind(issue: {
  kind: DirectorySyncIssueKind;
  message: string;
}): DirectorySyncIssueKind {
  return issue.message.includes(GIT_CONNECT_REFUSED_AT_SYNC)
    ? "connection"
    : issue.kind;
}

/** One line without credentials, short enough to keep and show. */
export function sanitizeMessage(message: string, maxLength = 400): string {
  return (
    message
      .replace(/([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+:[^\s/@]+@/gi, "$1[redacted]@")
      .replace(/(token|password|authorization)=([^\s&]+)/gi, "$1=[redacted]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, maxLength) || "Directory sync operation failed"
  );
}
