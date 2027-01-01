/** @jsxImportSource react */
import {
  ConfirmDialog,
  Input,
  NativeSelect,
  useAction,
} from "@brains/app-ui-react";
import { slugify, truncateSlug } from "@brains/utils/string-utils";
import * as stylex from "@stylexjs/stylex";
import { useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactElement } from "react";
import { ApiError, type EntityDetail } from "./api";
import { studioKeys } from "./queries";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { noteAudienceLabel } from "./studio-home-model";
import { usePickerBack } from "./studio-picker-back";
import { refineStyles as s } from "./studio-refine.styles";

import { sourceNoteSchema } from "../../src/note-draft-contract";
import { editorStyles } from "./studio-editor.styles";

interface WritingProps {
  title: string;
  audiences: string[];
  cancel: () => void;
  open: (id: string) => void;
}

/** Why nothing was saved, or that nobody knows whether it was. */
interface NotSaved {
  why: string;
  uncertain: boolean;
}

function notSaved(failure: unknown, asNote: boolean): NotSaved {
  if (
    !(failure instanceof ApiError) ||
    failure.status < 400 ||
    failure.status >= 500
  )
    return {
      why: `Could not confirm the save. Check ${asNote ? "Notes" : "Posts"} before trying again.`,
      uncertain: true,
    };
  const taken =
    failure.status === 409 &&
    failure.issues.some((issue) => issue.path[0] === "segment");
  return {
    why: taken
      ? asNote
        ? "A note already uses this name. Choose another title or open the existing note."
        : "A post already uses this name. Choose another title or open the existing post."
      : failure.message,
    uncertain: false,
  };
}

export function NotePostDraft(
  props: WritingProps & { note: EntityDetail },
): ReactElement {
  return <WritingDialog {...props} />;
}

/** One explicit, create-only save. The server reads a saved source note.
 * For Chat, copy just the reply Markdown, never cards or attached files. */
export function WritingDialog(
  props: WritingProps &
    (
      | { note: EntityDetail; reply?: never }
      | { note?: never; reply: { entityType: "note" | "post"; body: string } }
    ),
): ReactElement {
  const api = useStudioApi();
  const client = useQueryClient();
  const titleId = useId();
  const [title, setTitle] = useState(props.title);
  const [visibility, setVisibility] = useState("");
  /** What is missing before anything is sent. */
  const [missing, setMissing] = useState("");
  const { state, running, failure, run, clear } = useAction<string, NotSaved>();
  const saved = state.kind === "done" ? state.said : "";
  const uncertain = failure?.uncertain === true;
  const error = missing || failure?.why;
  const { note, reply, cancel, open } = props;
  const entityType = reply?.entityType ?? "post";
  const asNote = entityType === "note";
  const source = note?.frontmatter["visibility"];
  const refresh = (): void => {
    void client.invalidateQueries({ queryKey: studioKeys.workspaces() });
    void client.invalidateQueries({
      queryKey: studioKeys.entities(entityType),
    });
    void client.invalidateQueries({ queryKey: studioKeys.navigation() });
    void client.invalidateQueries({ queryKey: ["studio", "home"] });
  };
  const save = async (
    slug: string,
  ): Promise<{ sourceLinkFailed?: boolean | undefined }> => {
    const result = await api.createEntity({
      entityType,
      idPath: [slug],
      frontmatter: {
        title: title.trim(),
        visibility,
        ...(reply && !asNote && { status: "draft", author: "", excerpt: "" }),
      },
      ...(note
        ? {
            fromNote: sourceNoteSchema.parse({
              id: note.id,
              contentHash: note.contentHash,
              visibility: source,
            }),
          }
        : { body: reply.body }),
    });
    if (result.entityId !== slug) throw new Error("Draft not confirmed");
    return result;
  };
  const edited = (): void => {
    setMissing("");
    clear();
  };
  usePickerBack(true, () => {
    if (!running) cancel();
  });
  const confirm = (): void => {
    if (saved) return open(saved);
    if (running || uncertain) return;
    const slug = truncateSlug(slugify(title), 80);
    if (!slug) return setMissing("Enter a title with letters or numbers.");
    if (!props.audiences.includes(visibility))
      return setMissing(
        asNote
          ? "Choose who can read the note."
          : "Choose who can read the draft.",
      );
    setMissing("");
    void run(
      async ({ current }) => {
        const { sourceLinkFailed } = await save(slug).finally(refresh);
        if (reply || sourceLinkFailed) return { done: slug };
        if (current()) open(slug);
        return undefined;
      },
      { failed: (cause) => notSaved(cause, asNote) },
    );
  };
  return (
    <ConfirmDialog
      mark="✎"
      title={
        note
          ? "Create draft from note"
          : asNote
            ? "Save reply as note"
            : "Create draft from reply"
      }
      titleId={titleId}
      cancelLabel={saved || uncertain ? "Close" : "Cancel"}
      confirmLabel={
        uncertain
          ? null
          : saved
            ? asNote
              ? "Open note"
              : "Open draft"
            : running
              ? "Creating…"
              : asNote
                ? "Save note"
                : "Create draft"
      }
      pending={running}
      onCancel={cancel}
      onConfirm={confirm}
    >
      {saved ? (
        <StudioStatus tone={reply ? "good" : "error"}>
          {reply
            ? asNote
              ? "Note saved."
              : "Draft saved. Nothing was published."
            : "Draft saved, but the link to the original note could not be saved."}
        </StudioStatus>
      ) : (
        <>
          <p>
            {note
              ? "Copy the saved note into a new post. The note stays unchanged. Nothing is published."
              : "Only the reply text is copied, without attachments or the rest of the conversation. Nothing is published."}
          </p>
          <label {...stylex.props(s.direction)}>
            <span {...stylex.props(s.directionLabel)}>
              {asNote ? "Note title" : "Post title"}
            </span>
            <Input
              xstyle={editorStyles.draftControl}
              value={title}
              disabled={running || uncertain}
              onChange={(event) => {
                setTitle(event.currentTarget.value);
                edited();
              }}
            />
          </label>
          <label {...stylex.props(s.direction)}>
            <span {...stylex.props(s.directionLabel)}>
              {asNote ? "Note audience" : "Draft audience"}
            </span>
            <NativeSelect
              xstyle={editorStyles.draftControl}
              value={visibility}
              disabled={running || uncertain}
              onChange={(event) => {
                setVisibility(event.currentTarget.value);
                edited();
              }}
            >
              <option value="" disabled>
                Choose an audience
              </option>
              {props.audiences.map((value) => (
                <option key={value} value={value}>
                  {noteAudienceLabel(value)}
                </option>
              ))}
            </NativeSelect>
          </label>
          <p {...stylex.props(editorStyles.audienceHint)}>
            {note && `Source: ${noteAudienceLabel(source)}. `}
            {reply
              ? visibility === "shared"
                ? "Eligible trusted Brains can also read shared entries."
                : visibility === "public"
                  ? "Anyone can read this in the Brain."
                  : visibility === "restricted"
                    ? "Only admins will be able to read this."
                    : "Choose who should be able to read this copy."
              : visibility === "public"
                ? "Anyone can read a public draft in the Brain."
                : visibility === "shared"
                  ? "Eligible trusted Brains can also read shared drafts."
                  : "Only public posts can be published."}
          </p>
          {error && <StudioStatus tone="error">{error}</StudioStatus>}
        </>
      )}
    </ConfirmDialog>
  );
}
