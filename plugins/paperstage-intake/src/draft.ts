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
  const KEPT_DRAFT_DAYS = 30;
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
