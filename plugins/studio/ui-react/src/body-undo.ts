import { history, invertedEffects, redo, undo } from "@codemirror/commands";
import {
  StateEffect,
  Transaction,
  type ChangeDesc,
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
interface Edit {
  before: Text;
  after: Text;
  changes: ChangeDesc;
}

const around = StateEffect.define<Edit | undefined>();

/** An undo or a redo. */
const isReplay = (transaction: Transaction): boolean =>
  transaction.isUserEvent("undo") || transaction.isUserEvent("redo");

const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
const sentences = (text: string): string[] =>
  [...segmenter.segment(text)]
    .map(({ segment }) => segment.trim())
    .filter((sentence) => sentence !== "");

/**
 * Count what an edit adds and removes on the lines it touches. Unchanged
 * sentences on the same line cancel out, including repeated copies.
 */
function countSentences(edit: Edit, counts: Map<string, number>): void {
  const count = (doc: Text, weight: number) => {
    let seen = 0;
    return (from: number, to: number): void => {
      const end = doc.lineAt(to).number;
      for (let n = Math.max(seen + 1, doc.lineAt(from).number); n <= end; n++) {
        for (const sentence of sentences(doc.line(n).text))
          counts.set(sentence, (counts.get(sentence) ?? 0) + weight);
      }
      seen = end;
    };
  };
  const remove = count(edit.before, -1);
  const add = count(edit.after, 1);
  edit.changes.iterChangedRanges((fromA, toA, fromB, toB) => {
    remove(fromA, toA);
    add(fromB, toB);
  });
}

/** A replay must undo the original sentence changes, even when the same
 * words appear in another paragraph. */
function isYours(step: Transaction): boolean {
  // CodeMirror stores the newest change first, including grouped keystrokes.
  const edits = step.effects.flatMap((effect) =>
    effect.is(around) ? [effect.value] : [],
  );
  const last = edits.at(0);
  const first = edits.at(-1);
  if (!last || !first || step.changes.empty) return false;
  if (step.startState.doc.eq(last.after)) return true;

  let changes = first.changes;
  for (let i = edits.length - 2; i >= 0; i--) {
    const next = edits[i];
    if (changes.newLength !== next?.changes.length) return false;
    changes = changes.composeDesc(next.changes);
  }

  const counts = new Map<string, number>();
  countSentences({ before: first.before, after: last.after, changes }, counts);
  countSentences(
    { before: step.startState.doc, after: step.newDoc, changes: step.changes },
    counts,
  );
  return [...counts.values()].every((total) => total === 0);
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
                  changes: transaction.changes.desc,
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
