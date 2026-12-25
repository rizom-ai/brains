import type { ValidationIssue } from "./api-types";

export class ApiError extends Error {
  readonly status: number;
  readonly issues: ValidationIssue[];
  readonly code: string | undefined;
  readonly acknowledgement: string | undefined;
  readonly retryAfterMs: number | undefined;
  /** The conflict that holds a save refused over a newer version. */
  readonly conflictId: string | undefined;

  constructor(
    status: number,
    message: string,
    issues: ValidationIssue[] = [],
    details: {
      code?: string | undefined;
      acknowledgement?: string | undefined;
      retryAfterMs?: number | undefined;
      conflictId?: string | undefined;
    } = {},
  ) {
    super(message);
    this.status = status;
    this.issues = issues;
    this.code = details.code;
    this.acknowledgement = details.acknowledgement;
    this.retryAfterMs = details.retryAfterMs;
    this.conflictId = details.conflictId;
  }
}

/**
 * The acknowledgement a save refused over additional readers asks to repeat,
 * once the person has reviewed who will see the edits. Any other failure has
 * none.
 */
export function audienceAcknowledgement(error: unknown): string | undefined {
  return error instanceof ApiError &&
    (error.code === "sharing-audience" || error.code === KEPT_HERE)
    ? error.acknowledgement
    : undefined;
}

/** What a save is asked, and then says, when it takes a public entry off the site. */
const KEPT_HERE = "kept-here";

/** The audience a save sends: the reviewed acknowledgement, else the one loaded. */
export function audienceField(
  acknowledgement: string | undefined,
  loaded: string | undefined,
): { audience?: string; keepHere?: true } {
  const keepHere = acknowledgement === KEPT_HERE;
  const audience = keepHere ? loaded : (acknowledgement ?? loaded);
  return {
    ...(audience && { audience }),
    ...(keepHere && { keepHere: true }),
  };
}

export function apiErrorPayload(payload: unknown): {
  acknowledgement?: string;
  error: string | undefined;
  issues: ValidationIssue[];
  code: string | undefined;
  conflictId: string | undefined;
} {
  if (typeof payload !== "object" || payload === null) {
    return {
      error: undefined,
      issues: [],
      code: undefined,
      conflictId: undefined,
    };
  }
  const error =
    "error" in payload && typeof payload.error === "string"
      ? payload.error
      : undefined;
  const issues =
    "issues" in payload && Array.isArray(payload.issues)
      ? payload.issues.filter(
          (issue): issue is ValidationIssue =>
            typeof issue === "object" &&
            issue !== null &&
            "message" in issue &&
            typeof issue.message === "string",
        )
      : [];
  return {
    error,
    issues,
    ...("acknowledgement" in payload &&
      typeof payload.acknowledgement === "string" && {
        acknowledgement: payload.acknowledgement,
      }),
    code:
      "code" in payload && typeof payload.code === "string"
        ? payload.code
        : undefined,
    conflictId:
      "conflictId" in payload && typeof payload.conflictId === "string"
        ? payload.conflictId
        : undefined,
  };
}
