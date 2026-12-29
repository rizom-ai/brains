import brainStyles from "./brain.css" with { type: "text" };
import interludes from "./interludes.css" with { type: "text" };
import type { StorySequence } from "./organism";

/** The chapters own their artwork. Ownership and the worksheet share
 * the final stage: the note you can take with you. */
export const brainOrganism: StorySequence = {
  stageCount: 8,
  css: () => brainStyles + interludes,
};
