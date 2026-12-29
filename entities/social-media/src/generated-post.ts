import { z } from "@brains/utils/zod";

/** Shape the social generation templates produce; ai.generate parses through it. */
export const generatedPostSchema: z.ZodObject<{
  title: z.ZodString;
  content: z.ZodString;
}> = z.object({
  title: z.string(),
  content: z.string(),
});
