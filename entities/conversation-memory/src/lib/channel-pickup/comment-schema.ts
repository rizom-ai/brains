import { z } from "@brains/utils/zod";

/**
 * What a candidate turned out to be. The model is asked to judge everything
 * said about the entry, and only what is about one passage of it is kept:
 * asked for those alone, it returns the others anyway.
 */
export const commentCandidateKindSchema: z.ZodEnum<{
  passage: "passage";
  related: "related";
  "whole-entry": "whole-entry";
  other: "other";
}> = z.enum(["passage", "related", "whole-entry", "other"]);

type ChannelCommentExtractionSchema = z.ZodObject<{
  candidates: z.ZodArray<
    z.ZodObject<{
      messages: z.ZodArray<z.ZodNumber>;
      says: z.ZodString;
      kind: typeof commentCandidateKindSchema;
      quote: z.ZodString;
    }>
  >;
}>;

/** What the model returns: every field required, as models fill them all. */
export const channelCommentExtractionSchema: ChannelCommentExtractionSchema =
  z.object({
    candidates: z.array(
      z.object({
        /** The message that raises it, then the answers to it, in order. */
        messages: z.array(z.number().int()),
        /**
         * What the message says about words of the entry. Asked for before
         * the kind, so the model settles what is said before it judges:
         * left to judge first, it takes any mention of the entry for a
         * comment on it.
         */
        says: z.string(),
        kind: commentCandidateKindSchema,
        /** The words of the entry it is about, copied from the entry. */
        quote: z.string(),
      }),
    ),
  });

export type ChannelCommentExtraction = z.output<
  typeof channelCommentExtractionSchema
>;
