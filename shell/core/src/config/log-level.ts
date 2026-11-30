import { z } from "@brains/utils/zod";

export const logLevelSchema: z.ZodEnum<{
  debug: "debug";
  info: "info";
  warn: "warn";
  error: "error";
}> = z.enum(["debug", "info", "warn", "error"]);
