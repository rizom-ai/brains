import type {
  EntityCreateContext,
  EntityCreateRoute,
} from "@brains/sdk/entities";
import {
  checkEntityText,
  entityRuntime,
  entityTextRefusal,
  readEntityText,
} from "@brains/sdk/internal/entity-runtime";
import { slugify } from "@brains/utils/string-utils";
import {
  pamphletFrontmatterSchema,
  pamphletTextFieldsSchema,
  type pamphletMetadataSchema,
} from "./schemas";

function readPamphletText(
  context: EntityCreateContext,
): ReturnType<typeof readEntityText<typeof pamphletTextFieldsSchema>> {
  return readEntityText(context.input, {
    noun: "pamphlet",
    fieldsSchema: pamphletTextFieldsSchema,
    isComplete: (frontmatter) =>
      pamphletFrontmatterSchema.safeParse(frontmatter).success,
  });
}

/**
 * system_create for a pamphlet from text: the writer's own, or a post's or
 * note's (source.kind entity), kept as written and titled by the caller or
 * its leading # heading, then fitted to its pages by its own generation.
 * The pamphlet is a copy: editing it to fit never touches its source. A complete pamphlet document goes
 * on to the ordinary create.
 */
export const pamphletFromText: EntityCreateRoute<
  typeof pamphletMetadataSchema
> = {
  check: async (context) =>
    checkEntityText(readPamphletText(context), ({ title }) => ({ title })),
  resolve: async (context) => {
    const read = readPamphletText(context);
    if (read.kind === "not-text")
      return entityRuntime(context).ordinaryCreate();
    if (read.kind !== "text") return { refuse: entityTextRefusal(read) };
    const { title, body, fields } = read.text;
    const slug = slugify(title);
    // The text is the placeholder, so a fitting that fails keeps it.
    return {
      create: {
        id: slug,
        content: body,
        metadata: { title, slug, ...fields, status: "generating" },
      },
      delegate: {
        job: "generation",
        input: { title, content: body, ...fields },
      },
    };
  },
};
