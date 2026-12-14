import { z } from "@brains/utils/zod";

/**
 * A tool's input schema as a check alone: the same shape, read from its JSON
 * schema, so no transform, refinement or default of the tool's runs. A route
 * checks a call with it and passes the call on as sent; the tool parses its
 * own input, so each transform runs once.
 */
export function inputCheckOf(schema: z.ZodType): z.ZodType {
  return z.fromJSONSchema(
    z.toJSONSchema(schema, { io: "input", unrepresentable: "any" }),
  );
}
