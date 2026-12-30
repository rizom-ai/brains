import { machineSource } from "@brains/utils/state-machine";
import { ownWordsMachine } from "./own-words-machine";

/**
 * The visitor's own words, as the editor's script keeps them: whose words
 * the outline holds, and each outline of the visitor's own that something
 * took the place of, the newest last. Putting one back keeps the visitor's
 * own that stand there too, behind the others, so putting back again and
 * again comes past every one of them.
 */
export const OWN_WORDS_LOGIC: string = `
  const OWN_WORDS = ${machineSource(ownWordsMachine)};
  const ownWords = () => {
    let whose = "empty";
    let kept = [];
    const step = (name) => {
      whose = OWN_WORDS.next(whose, name) ?? whose;
    };
    return {
      get whose() {
        return whose;
      },
      get kept() {
        return kept;
      },
      can: (name) => OWN_WORDS.can(whose, name),
      step,
      typed: (outline) => step(outline.trim() === "" ? "clear" : "type"),
      // Before the outline is replaced: the visitor's own are kept.
      keep: (outline) => {
        if (whose === "own" && outline.trim() !== "" && !kept.includes(outline)) kept = [...kept, outline];
      },
      // The newest kept, to put in the place of what stands.
      takeBack: (outline) => {
        const own = kept.at(-1);
        const rest = kept.slice(0, -1);
        if (own !== undefined) kept = whose === "own" && outline.trim() !== "" && outline !== own ? [outline, ...rest] : rest;
        return own;
      },
      // As a draft kept in this browser had them, before those kept here.
      restore: (draft) => {
        kept = [...draft.mine.filter((own) => !kept.includes(own)), ...kept];
        whose = draft.whose;
      },
    };
  };
`;
