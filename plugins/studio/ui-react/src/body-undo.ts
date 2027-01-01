import { history, invertedEffects, redo, undo } from "@codemirror/commands";
import {
  StateEffect,
  Transaction,
  type Extension,
  type Text,
} from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

/**
 * Undo and redo of what you wrote, beside what others save meanwhile. Their
 * text comes in outside your history, found by comparing the two texts, so a
 * step of yours can end up on letters of theirs. A step is taken only while
 * the sentences it changes read as you left them.
 */

/** The writing before a step, and as the step left it. */
const around = StateEffect.define<{ before: Text; after: Text } | undefined>();

/** An undo or a redo. */
const isReplay = (transaction: Transaction): boolean =>
  transaction.isUserEvent("undo") || transaction.isUserEvent("redo");

const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
const sentences = (text: string): string[] =>
  [...segmenter.segment(text)]
    .map(({ segment }) => segment.trim())
    .filter((sentence) => sentence !== "");

/** The sentences of the lines from one place to another. */
const sentencesAt = (doc: Text, from: number, to: number): string[] =>
  sentences(doc.sliceString(doc.lineAt(from).from, doc.lineAt(to).to));

const holds = (doc: Text, sentence: string): boolean =>
  [...doc.iterLines()].some(
    (line) => line.includes(sentence) && sentences(line).includes(sentence),
  );

/** Whether a step takes out only what you left there, and gives back only
 * what was there before it. */
function isYours(step: Transaction): boolean {
  // The newest change of a step comes first, and the one it began with last.
  const changes = step.effects.flatMap((effect) =>
    effect.is(around) ? [effect.value] : [],
  );
  const left = changes.at(0)?.after;
  const given = changes.at(-1)?.before;
  if (!left || !given || step.changes.empty) return false;
  if (step.startState.doc.eq(left)) return true;
  const now = new Set<string>();
  const then = new Set<string>();
  step.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    sentencesAt(step.startState.doc, fromA, toA).forEach((s) => now.add(s));
    sentencesAt(step.newDoc, fromB, toB).forEach((s) => then.add(s));
  });
  return (
    [...now].every((s) => then.has(s) || holds(left, s)) &&
    [...then].every((s) => now.has(s) || holds(given, s))
  );
}

/** The step to take: this one, or the next one that is still yours. */
function nextOfYours(step: Transaction): readonly Transaction[] {
  if (isYours(step)) return [step];
  const undone = step.state.update({
    changes: step.changes.invert(step.startState.doc),
    annotations: Transaction.addToHistory.of(false),
    filter: false,
  });
  const further: Transaction[] = [];
  const command = step.isUserEvent("undo") ? undo : redo;
  command({
    state: undone.state,
    dispatch: (next) => further.push(...nextOfYours(next)),
  });
  return further.length > 0 ? [step, undone, ...further] : [];
}

export const bodyHistory: Extension = [
  history(),
  invertedEffects.of((transaction) =>
    transaction.docChanged
      ? [
          around.of(
            // A step that was passed over is not there to be taken again.
            isReplay(transaction) && !isYours(transaction)
              ? undefined
              : {
                  before: transaction.startState.doc,
                  after: transaction.newDoc,
                },
          ),
        ]
      : [],
  ),
];

/** Every change to the editor passes here, so an undo from a key and one from
 * a menu are held to the same rule. */
export function updateBody(
  transactions: readonly Transaction[],
  view: EditorView,
): void {
  const taken = transactions.flatMap((transaction) =>
    isReplay(transaction) ? nextOfYours(transaction) : [transaction],
  );
  if (taken.length > 0) view.update(taken);
}
