import type { EntityMarkdownCodec, z } from "@brains/sdk/entities";
import {
  STAGE_NAME,
  firstHeading,
  paperstageStatusSchema,
  plainLabel,
  type paperstageSetMetadataSchema,
} from "@brains/paperstage-format";

type SetMetadataInput = z.input<typeof paperstageSetMetadataSchema>;

/**
 * A set's document: its frontmatter is its metadata, and its body names its
 * pieces. A title it does not state is its first heading's; a stage it names
 * that is no stage's name is read past.
 */
export const paperstageSetMarkdown: EntityMarkdownCodec<
  typeof paperstageSetMetadataSchema
> = {
  decode: ({ content, frontmatter }) => {
    const stated = frontmatter["title"];
    const title =
      typeof stated === "string" && stated.trim()
        ? stated.trim()
        : plainLabel(firstHeading(content) ?? "");
    const status = paperstageStatusSchema.safeParse(frontmatter["status"]);
    const named = frontmatter["stages"];
    const stages = Array.isArray(named)
      ? named.filter(
          (stage): stage is string =>
            typeof stage === "string" && STAGE_NAME.test(stage),
        )
      : [];
    const metadata: SetMetadataInput = {
      title: title || "Untitled set",
      stages,
      ...(status.success && { status: status.data }),
    };
    return { content, metadata };
  },
  encode: ({ content, metadata }) => ({
    content,
    frontmatter: {
      title: metadata.title,
      status: metadata.status,
      stages: metadata.stages,
    },
  }),
};
