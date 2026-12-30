/** @jsxImportSource react */
import { Button, useAction } from "@brains/app-ui-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactElement } from "react";
import type { UploadFileResult } from "./mutations";
import { invalidateAfterUpload } from "./queries";
import { useStudioNotice, type StudioNotice } from "./studio-notices";
import { StudioStatus } from "./studio-status";
import { errorMessage } from "./ui-utils";
import { unsavedForm } from "./use-unsaved-work";

/** A file that was uploaded while something else had the person's attention. */
interface AddedFile {
  name: string;
  id: string;
}

export interface MediaUpload {
  start: (file: File) => void;
  running: boolean;
  failure: string | undefined;
  /** The new file, when it was not opened by itself. */
  added: AddedFile | null;
  openAdded: () => void;
}

/**
 * Uploads a file to the page of its kind. It opens at once, so it can be
 * described while it is in mind, unless the person went on to something
 * else: then they are told, and stay where they are.
 */
export function useMediaUpload(input: {
  send: (file: File) => Promise<UploadFileResult>;
  /** The list on the page that shows it. */
  library: "image-library" | "document-library";
  /** What is open on the page. */
  opened: string | null;
  onOpen: (id: string) => void;
  /** The way to the file from another page. */
  linkTo: (id: string) => StudioNotice["link"];
}): MediaUpload {
  const { send, library, opened, onOpen, linkTo } = input;
  const queryClient = useQueryClient();
  const say = useStudioNotice();
  const { run, running, failure } = useAction();
  const [added, setAdded] = useState<AddedFile | null>(null);
  const now = useRef(opened);
  useEffect(() => {
    now.current = opened;
  }, [opened]);
  // Offered until it is open: "Keep editing" leaves the offer.
  if (added?.id === opened) setAdded(null);

  const start = (file: File): void => {
    const { name } = file;
    const before = now.current;
    setAdded(null);
    void run(
      async ({ current }) => {
        try {
          const { entityId: id } = await send(file);
          await Promise.all([
            invalidateAfterUpload(queryClient),
            queryClient.invalidateQueries({ queryKey: ["studio", library] }),
          ]);
          if (!current())
            say({ message: `${name} was uploaded.`, link: linkTo(id) });
          else if (now.current === before && !unsavedForm()) onOpen(id);
          else setAdded({ name, id });
          return undefined;
        } catch (error) {
          const why = errorMessage(error);
          if (!current())
            say({ message: `${name} could not be uploaded: ${why}` });
          return { failed: why };
        }
      },
      { failed: `${name} could not be uploaded.`, saying: "Uploading…" },
    );
  };

  return {
    start,
    running,
    failure,
    added,
    openAdded: (): void => {
      if (added) onOpen(added.id);
    },
  };
}

export function MediaUploadStatus(props: {
  upload: MediaUpload;
}): ReactElement {
  const { running, failure, added, openAdded } = props.upload;
  return (
    <span role="status" aria-live="polite">
      {running ? (
        <StudioStatus>Uploading…</StudioStatus>
      ) : failure ? (
        <StudioStatus tone="error">{failure}</StudioStatus>
      ) : (
        added && (
          <StudioStatus tone="good">
            {added.name} was uploaded.{" "}
            <Button type="button" variant="ghost" size="sm" onClick={openAdded}>
              Open it
            </Button>
          </StudioStatus>
        )
      )}
    </span>
  );
}
