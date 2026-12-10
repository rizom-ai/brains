/**
 * What a failed model call may say in a log: the error's name and, for a
 * provider error, its HTTP status and whether it is retryable. AI SDK errors
 * carry the request body (the whole prompt), the provider's response body and
 * the model's own text, any of which can hold a user's mail, notes or
 * conversation, so none of that is logged.
 */
export function describeModelFailure(error: unknown): {
  name: string;
  statusCode?: number;
  isRetryable?: boolean;
} {
  if (!(error instanceof Error)) return { name: typeof error };
  const statusCode: unknown = Reflect.get(error, "statusCode");
  const isRetryable: unknown = Reflect.get(error, "isRetryable");
  return {
    name: error.name,
    ...(typeof statusCode === "number" ? { statusCode } : {}),
    ...(typeof isRetryable === "boolean" ? { isRetryable } : {}),
  };
}
