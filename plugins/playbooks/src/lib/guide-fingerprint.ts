import { digestJson } from "@brains/utils/hash";
import { parseMarkdown } from "@brains/utils/markdown";
import { playbookFrontmatterSchema } from "../entity";

/**
 * What a guide says, whatever its layout: storing and syncing one adds the
 * fields its type defaults and reflows its header. Who may see it is the
 * brain's own choice, not part of what it says. None for a guide the
 * playbook type cannot read.
 */
export function guideFingerprint(markdown: string): string | undefined {
  const document = readDocument(markdown);
  const fields = playbookFrontmatterSchema.safeParse(document?.frontmatter);
  if (!document || !fields.success) return undefined;
  const { visibility: _visibility, ...stated } = document.frontmatter;
  return digestJson({
    // Every stated field counts, also one the type does not know.
    fields: { ...stated, ...fields.data },
    body: document.content,
  });
}

function readDocument(
  markdown: string,
): ReturnType<typeof parseMarkdown> | undefined {
  try {
    return parseMarkdown(markdown);
  } catch {
    // A header that is no longer YAML: someone's own.
    return undefined;
  }
}
