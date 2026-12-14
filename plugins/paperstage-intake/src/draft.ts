import { PASTE_MAX_LENGTH } from "./state";

/** How long the editor keeps an unsaved draft in the browser. */
export const KEPT_DRAFT_DAYS = 30;

/**
 * The editor's draft and its Make, as the editor's script runs them:
 *
 * - the outline is kept in this browser as it is written, one draft for a
 *   new talk and one for each talk being edited, and brought back on load
 *   while it is recent;
 * - it is unsaved while it has words and differs from what was made, opened
 *   or loaded to edit; only then does leaving ask first;
 * - Make goes once: a second press while the first is on its way does
 *   nothing;
 * - a first draft asked for on the start screen that could not be written
 *   goes back there, unless the visitor has typed since.
 */
export const DRAFT_LOGIC: string = String.raw`
  const KEPT_DRAFT = "paperstage-writing";
  const KEPT_DRAFT_DAYS = ${KEPT_DRAFT_DAYS};
  const keptDraftKey = (edit) => (edit ? KEPT_DRAFT + ":" + edit : KEPT_DRAFT);
  const unsaved = (value, baseline) => value.trim() !== "" && value !== baseline;
  const draftToKeep = (markdown, edit, now) => ({ markdown, at: now, ...(edit ? { edit } : {}) });
  const keptDraftFor = (saved, edit, now) => {
    if (!saved || typeof saved !== "object") return null;
    if (typeof saved.markdown !== "string" || saved.markdown.trim() === "") return null;
    if ((typeof saved.edit === "string" ? saved.edit : "") !== edit) return null;
    if (typeof saved.at !== "number" || now - saved.at > KEPT_DRAFT_DAYS * 86400000) return null;
    return saved.markdown;
  };
  const makeGuard = () => {
    let busy = false;
    return {
      start: () => (busy ? false : (busy = true)),
      done: () => {
        busy = false;
      },
      get busy() {
        return busy;
      },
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
