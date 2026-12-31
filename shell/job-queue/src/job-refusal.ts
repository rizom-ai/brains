import {
  clipPublicMessage,
  SdkError,
  staysHereRefusalIn,
} from "@brains/contracts";

/**
 * Why a job wrote nothing, where another attempt would find the same: the
 * queue does not try it again, and says so in these words.
 */
export class JobRefusal extends SdkError {
  constructor(reason: string) {
    super("invalid_input", { publicMessage: clipPublicMessage(reason) });
    this.name = "JobRefusal";
  }
}

/** The refusal an error is, or was raised for. */
export function jobRefusalIn(error: Error): JobRefusal | undefined {
  if (error instanceof JobRefusal) return error;
  const staysHere = staysHereRefusalIn(error);
  return staysHere && new JobRefusal(staysHere.publicMessage);
}
