import { ownWordsMachine } from "./own-words-machine";
import { PASTE_MAX_LENGTH } from "./state";

/** Where this browser keeps a new talk's draft; a talk being edited has its key after it. */
export const KEPT_DRAFT = "paperstage-writing";

/** How long the editor keeps an unsaved draft in the browser. */
export const KEPT_DRAFT_DAYS = 30;

/**
 * The editor's draft, as the editor's script runs it:
 *
 * - the outline is kept in this browser as it is written, one draft for a
 *   new talk and one for each talk being edited, and brought back on load
 *   while it is recent, with whose words it holds and the visitor's own that
 *   something took the place of;
 * - sent to be made, it stays kept with the token it went with, until the
 *   made talk's page forgets it: a post can end without an answer;
 * - it is unsaved while it has words and differs from what was made, opened
 *   or loaded to edit; only then does leaving ask first;
 * - a first draft asked for on the start screen that could not be written
 *   goes back there, unless the visitor has typed since.
 */
export const DRAFT_LOGIC: string = String.raw`
  const KEPT_DRAFT = "${KEPT_DRAFT}";
  const KEPT_DRAFT_DAYS = ${KEPT_DRAFT_DAYS};
  const keptDraftKey = (edit) => (edit ? KEPT_DRAFT + ":" + edit : KEPT_DRAFT);
  const unsaved = (value, baseline) => value.trim() !== "" && value !== baseline;
  const OUTLINE_WORDS = ${JSON.stringify(ownWordsMachine.states)};
  const draftToKeep = (markdown, edit, now, words) => ({ markdown, at: now, ...(edit ? { edit } : {}), ...words });
  const keptDraftFor = (saved, edit, now) => {
    if (!saved || typeof saved !== "object") return null;
    if (typeof saved.markdown !== "string" || saved.markdown.trim() === "") return null;
    if ((typeof saved.edit === "string" ? saved.edit : "") !== edit) return null;
    if (typeof saved.at !== "number" || now - saved.at > KEPT_DRAFT_DAYS * 86400000) return null;
    return {
      markdown: saved.markdown,
      whose: OUTLINE_WORDS.includes(saved.whose) ? saved.whose : "own",
      mine: Array.isArray(saved.mine) ? saved.mine.filter((own) => typeof own === "string") : [],
      sent: typeof saved.sent === "string" ? saved.sent : "",
    };
  };
  const writeFailTo = (fromStarter, typed) => (fromStarter && !typed ? "starter" : "drawer");
`;

/**
 * An outline's length, as the editor's script reads it: counted near the
 * limit a paperstage holds, and past it said by how much, so Make is held
 * back here rather than refused by the server. A long outline plays after
 * a longer pause in typing.
 */
export const LENGTH_LOGIC: string = String.raw`
  const LENGTH_MAX = ${PASTE_MAX_LENGTH};
  const LENGTH_NEAR = Math.round(LENGTH_MAX * 0.9);
  const counted = (n) => n.toLocaleString("en-US");
  const lengthSay = (length) =>
    length > LENGTH_MAX
      ? { over: true, say: counted(length) + " of " + counted(LENGTH_MAX) + " characters: shorten it by " + counted(length - LENGTH_MAX) + " to make it" }
      : length >= LENGTH_NEAR
        ? { over: false, say: counted(length) + " of " + counted(LENGTH_MAX) + " characters" }
        : { over: false, say: "" };
  const playDelay = (length) => Math.min(1500, Math.max(250, Math.round(length / 50)));
`;
