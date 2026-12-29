import { getErrorMessage } from "@brains/utils/error";
import { staysHereRefusalIn } from "./entity-brains";

export const JobResult = {
  success<T extends Record<string, unknown>>(data: T): { success: true } & T {
    return { success: true, ...data };
  },

  failure(error: unknown): { success: false; error: string; refused?: true } {
    const refusal = staysHereRefusalIn(error);
    return refusal
      ? { success: false, error: refusal.publicMessage, refused: true }
      : { success: false, error: getErrorMessage(error) };
  },
};
