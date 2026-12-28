import { staysHereRefusalIn } from "@brains/contracts";
import { isEntityValidationError } from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";

export type WriteOutcome =
  | {
      status: 201 | 204;
      etag?: string | undefined;
      /** The conflict that keeps a save that lost to a newer version. */
      conflictId?: string | undefined;
      /** An empty file taken for a new name: there is no entity yet. */
      awaitsContent?: true;
    }
  | { status: 403 | 404 | 409 | 412 | 413 | 422; message: string };

export function noFolder(): WriteOutcome {
  return { status: 409, message: "The folder does not exist" };
}

export function tooLarge(): WriteOutcome {
  return { status: 413, message: "The file is larger than the drive accepts" };
}

export function taken(): WriteOutcome {
  return { status: 412, message: "An entry already exists at this path" };
}

/** Why a create failed: the id is taken, or the entity is invalid. */
export function createFailure(error: unknown): WriteOutcome {
  // The packed plugin and the runtime can carry separate class copies:
  // match the error's stable name, not its constructor.
  return error instanceof Error && error.name === "EntityWriteConflictError"
    ? taken()
    : invalidOrThrow(error);
}

export function forbidden(message: string): WriteOutcome {
  return { status: 403, message };
}

export function stale(): WriteOutcome {
  return { status: 412, message: "The file changed since it was opened" };
}

export function invalidOrThrow(error: unknown): WriteOutcome {
  // A public entry the file would take off the site, which a drive cannot ask.
  const refused = staysHereRefusalIn(error);
  if (refused) return { status: 422, message: refused.publicMessage };
  if (isEntityValidationError(error)) {
    return {
      status: 422,
      message: getErrorMessage(error, "The file cannot be saved"),
    };
  }
  throw error;
}
