/** @jsxImportSource react */
import { ConfirmDialog, Input, NativeSelect } from "@brains/app-ui-react";
import { slugify, truncateSlug } from "@brains/utils/string-utils";
import * as stylex from "@stylexjs/stylex";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState, type ReactElement } from "react";
import { ApiError, type EntityDetail } from "./api";
import { studioKeys } from "./queries";
import { useStudioApi } from "./studio-api-context";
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
  const [error, setError] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [saved, setSaved] = useState("");
  const { note, reply, cancel, open } = props;
  const entityType = reply?.entityType ?? "post";
  const asNote = entityType === "note";
  const source = note?.frontmatter["visibility"];
  const save = useMutation({
    retry: false,
    mutationFn: async (slug: string) => {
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
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: studioKeys.workspaces() });
      void client.invalidateQueries({
        queryKey: studioKeys.entities(entityType),
      });
      void client.invalidateQueries({ queryKey: studioKeys.navigation() });
      void client.invalidateQueries({ queryKey: ["studio", "home"] });
    },
  });
  usePickerBack(true, () => {
    if (!save.isPending) cancel();
  });
  const confirm = (): void => {
    if (saved) return open(saved);
    if (save.isPending || uncertain) return;
    const slug = truncateSlug(slugify(title), 80);
    if (!slug) return setError("Enter a title with letters or numbers.");
    if (!props.audiences.includes(visibility))
      return setError(
        asNote
          ? "Choose who can read the note."
          : "Choose who can read the draft.",
      );
    setError("");
    save.mutate(slug, {
      onSuccess: (result) => {
        if (reply || result.sourceLinkFailed) setSaved(result.entityId);
        else open(result.entityId);
      },
      onError: (failure) => {
        if (
          failure instanceof ApiError &&
          failure.status >= 400 &&
          failure.status < 500
        ) {
          setError(
            failure.status === 409 &&
              failure.issues.some((issue) => issue.path[0] === "segment")
              ? asNote
                ? "A note already uses this name. Choose another title or open the existing note."
                : "A post already uses this name. Choose another title or open the existing post."
              : failure.message,
          );
          return;
        }
        setUncertain(true);
        setError(
          `Could not confirm the save. Check ${asNote ? "Notes" : "Posts"} before trying again.`,
        );
      },
    });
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
            : save.isPending
              ? "Creating…"
              : asNote
                ? "Save note"
                : "Create draft"
      }
      pending={save.isPending}
      onCancel={cancel}
      onConfirm={confirm}
    >
      {saved ? (
        <p role="status">
          {reply
            ? asNote
              ? "Note saved."
              : "Draft saved. Nothing was published."
            : "Draft saved, but the link to the original note could not be saved."}
        </p>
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
              disabled={save.isPending || uncertain}
              onChange={(event) => {
                setTitle(event.currentTarget.value);
                setError("");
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
              disabled={save.isPending || uncertain}
              onChange={(event) => {
                setVisibility(event.currentTarget.value);
                setError("");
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
          {error && (
            <p role="alert" {...stylex.props(s.siteWarning)}>
              {error}
            </p>
          )}
        </>
      )}
    </ConfirmDialog>
  );
}
