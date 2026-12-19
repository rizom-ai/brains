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

/** A single explicit, create-only save. The server reads the saved note;
 * nothing from its body travels in navigation state or the create request. */
export function NotePostDraft(props: {
  note: EntityDetail;
  title: string;
  audiences: string[];
  cancel: () => void;
  open: (id: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const client = useQueryClient();
  const titleId = useId();
  const [title, setTitle] = useState(props.title);
  const [visibility, setVisibility] = useState("");
  const [error, setError] = useState("");
  const [checkPosts, setCheckPosts] = useState(false);
  const [saved, setSaved] = useState("");
  const { note, cancel, open } = props;
  const source = note.frontmatter["visibility"];
  const save = useMutation({
    retry: false,
    mutationFn: async (slug: string) => {
      const result = await api.createEntity({
        entityType: "post",
        idPath: [slug],
        frontmatter: { title: title.trim(), visibility },
        fromNote: sourceNoteSchema.parse({
          id: note.id,
          contentHash: note.contentHash,
          visibility: source,
        }),
      });
      if (result.entityId !== slug) throw new Error("Draft not confirmed");
      return result;
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: studioKeys.workspaces() });
      void client.invalidateQueries({ queryKey: studioKeys.entities("post") });
      void client.invalidateQueries({ queryKey: studioKeys.navigation() });
    },
  });
  usePickerBack(true, () => {
    if (!save.isPending) cancel();
  });
  const confirm = (): void => {
    if (saved) return open(saved);
    if (save.isPending || checkPosts) return;
    const slug = truncateSlug(slugify(title), 80);
    if (!slug) return setError("Enter a title with letters or numbers.");
    if (!props.audiences.includes(visibility))
      return setError("Choose who can read the draft.");
    setError("");
    save.mutate(slug, {
      onSuccess: (result) => {
        if (result.sourceLinkFailed) setSaved(result.entityId);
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
              ? "A post already uses this name. Choose another title or open the existing post."
              : failure.message,
          );
          return;
        }
        setCheckPosts(true);
        setError(
          "Could not confirm the save. Check Posts before trying again.",
        );
      },
    });
  };
  return (
    <ConfirmDialog
      mark="✎"
      title="Create draft from note"
      titleId={titleId}
      cancelLabel={saved || checkPosts ? "Close" : "Cancel"}
      confirmLabel={
        checkPosts
          ? null
          : saved
            ? "Open draft"
            : save.isPending
              ? "Creating…"
              : "Create draft"
      }
      pending={save.isPending}
      onCancel={cancel}
      onConfirm={confirm}
    >
      {saved ? (
        <p role="status">
          Draft saved, but the link to the original note could not be saved.
        </p>
      ) : (
        <>
          <p>
            Copy the saved note into a new post. The note stays unchanged.
            Nothing is published.
          </p>
          <label {...stylex.props(s.direction)}>
            <span {...stylex.props(s.directionLabel)}>Post title</span>
            <Input
              xstyle={editorStyles.draftControl}
              value={title}
              disabled={save.isPending || checkPosts}
              onChange={(event) => setTitle(event.currentTarget.value)}
            />
          </label>
          <label {...stylex.props(s.direction)}>
            <span {...stylex.props(s.directionLabel)}>Draft audience</span>
            <NativeSelect
              xstyle={editorStyles.draftControl}
              value={visibility}
              disabled={save.isPending || checkPosts}
              onChange={(event) => setVisibility(event.currentTarget.value)}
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
            Source: {noteAudienceLabel(source)}.{" "}
            {visibility === "public"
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
