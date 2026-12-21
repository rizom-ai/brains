import {
  askContentFrontmatterSchema,
  askContentSchema,
  type AskContent,
} from "./ask-content";
import type { EntityContentForm } from "./entity-requests";
import { recordFields, type FrontmatterRecord } from "./style-guide";

function askContent(fields: unknown, body: string): AskContent {
  return askContentSchema.parse({
    ...askContentFrontmatterSchema.parse(fields),
    ...(body.trim() ? { introduction: body.trim() } : {}),
  });
}

/**
 * The Ask presentation a stored ask-content record holds, in the form its
 * reader holds it: an ordinary read's form is its type's read form, a
 * declared record's body; a read as stored is its document.
 */
export function askContentFromRecord(
  record: FrontmatterRecord,
  form: EntityContentForm,
): AskContent {
  const { fields, body } = recordFields(record, form);
  return askContent(fields, body);
}
