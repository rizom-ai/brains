/**
 * Bodies that open with a `---` block, each one text a writer may well put
 * at the top of a body. Content read in the body form is text, whatever it
 * opens with, so a reader that takes one of these for a document's header
 * cuts it, reads it as fields, or throws.
 */
export const BODY_OPENING_BLOCKS: Readonly<Record<string, string>> = {
  "a block of fields": "---\nkey: value\n---\n\nText under an example.",
  "a block naming a title and a status":
    "---\ntitle: Example\nstatus: draft\n---\n\nText under an example.",
  "a rule, with a later rule and no YAML between":
    "---\n\nKey: value\nthen a line of prose\n\n---\n\nThe end.",
  "a block labeled js": "---js\nfoo\n---\n\nText under a code label.",
  "an empty block": "---\n---\n\nText under two rules.",
};

/** The bodies as `[name, body]` pairs, for `describe.each` and `it.each`. */
export const BODY_OPENING_BLOCK_CASES: readonly [string, string][] =
  Object.entries(BODY_OPENING_BLOCKS);
