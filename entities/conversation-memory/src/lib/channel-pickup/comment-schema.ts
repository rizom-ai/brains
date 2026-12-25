import { z } from "@brains/utils/zod";

/**
 * What a candidate turned out to be. The model is asked to judge everything
 * said about the entry, and only what is about one passage of it is kept:
 * asked for those alone, it returns the others anyway.
 */
export const commentCandidateKindSchema: z.ZodEnum<{
  passage: "passage";
  "whole-entry": "whole-entry";
  other: "other";
}> = z.enum(["passage", "whole-entry", "other"]);

type ChannelCommentExtractionSchema = z.ZodObject<{
  candidates: z.ZodArray<
    z.ZodObject<{
      kind: typeof commentCandidateKindSchema;
      quote: z.ZodString;
      messages: z.ZodArray<z.ZodNumber>;
    }>
  >;
}>;

/** What the model returns: every field required, as models fill them all. */
export const channelCommentExtractionSchema: ChannelCommentExtractionSchema =
  z.object({
    candidates: z.array(
      z.object({
        kind: commentCandidateKindSchema,
        /** The words of the entry it is about, copied from the entry. */
        quote: z.string(),
        /** The message that raises it, then the answers to it, in order. */
        messages: z.array(z.number().int()),
      }),
    ),
  });

export type ChannelCommentExtraction = z.output<
  typeof channelCommentExtractionSchema
>;
