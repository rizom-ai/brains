import { stableJson } from "@brains/utils/hash";
import { isRecord } from "@brains/utils/is-record";

type Details = Readonly<Record<string, unknown>>;

/** Who may read a document is one statement, whichever of its fields changed. */
const AUDIENCE = ["visibility", "groups"];

/** What a details file states; undefined for text that is no JSON object. */
function readDetails(text: string): Details | undefined {
  try {
    const parsed: unknown = JSON.parse(text);
    return isRecord(parsed) ? parsed : undefined;
  } catch {
    // Whoever pushed it broke the file: it states nothing to merge.
    return undefined;
  }
}

/**
 * The details file of a document both sides changed. Its fields stand on
 * lines that touch, so git calls any two edits one conflict; they are merged
 * by field instead. A field only the remote changed is taken, and one both
 * changed keeps the brain's value. `complete` unless a remote value was left
 * out.
 */
export function mergeDocumentDetails(sides: {
  base: string | undefined;
  brain: string;
  remote: string;
}): { text: string; complete: boolean } {
  const brain = readDetails(sides.brain);
  const remote = readDetails(sides.remote);
  if (!brain || !remote) return { text: sides.brain, complete: false };
  const base = readDetails(sides.base ?? "{}") ?? {};

  const statements = [
    AUDIENCE,
    ...[...new Set([...Object.keys(brain), ...Object.keys(remote)])]
      .filter((field) => !AUDIENCE.includes(field))
      .map((field) => [field]),
  ].map((fields) => {
    const said = (details: Details): string =>
      stableJson(fields.map((field) => details[field] ?? null));
    return {
      fields,
      brainChanged: said(brain) !== said(base),
      remoteChanged: said(remote) !== said(base),
      differs: said(brain) !== said(remote),
    };
  });
  const taken = new Set(
    statements.flatMap(({ fields, brainChanged, remoteChanged }) =>
      remoteChanged && !brainChanged ? fields : [],
    ),
  );
  const complete = !statements.some(
    ({ brainChanged, remoteChanged, differs }) =>
      brainChanged && remoteChanged && differs,
  );
  if (taken.size === 0) return { text: sides.brain, complete };

  // The brain's order, and what the remote added after it.
  const merged = [
    ...new Set([...Object.keys(brain), ...Object.keys(remote)]),
  ].flatMap((field) => {
    const value = (taken.has(field) ? remote : brain)[field];
    return value === undefined ? [] : [[field, value] as const];
  });
  return {
    text: `${JSON.stringify(Object.fromEntries(merged), null, 2)}\n`,
    complete,
  };
}
