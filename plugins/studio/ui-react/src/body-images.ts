import type { EditorState, TransactionSpec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { getErrorMessage } from "@brains/utils/error";

/** An image entry to put in the writing, and the words it shows. */
export interface BodyImage {
  id: string;
  alt: string;
}

/** Sent from the editor (the bar, the / menu) to open the image picker. */
export const PICK_IMAGE_EVENT = "studio:pick-image";

/** Opens the image picker for this editor. */
export function openImagePicker(view: EditorView): void {
  view.dom.dispatchEvent(new CustomEvent(PICK_IMAGE_EVENT, { bubbles: true }));
}

/** What the writing needs to add images: a library to choose from, and upload. */
export interface BodyImageSource {
  library: () => Promise<Array<BodyImage & { title: string }>>;
  upload: (file: File) => Promise<BodyImage>;
}

/** The Markdown the site and the vault both read: an image entry by its id. */
export function imageMarkdown(image: BodyImage): string {
  const words = image.alt.replace(/[[\]]/g, "").trim();
  return `![${words}](entity://image/${encodeURIComponent(image.id)})`;
}

/**
 * Images at the cursor, each on its own line: on an empty line they take
 * it; inside text they start after it. The cursor ends after the last.
 */
export function insertImages(
  state: EditorState,
  images: readonly BodyImage[],
  at: number = state.selection.main.head,
): TransactionSpec {
  const line = state.doc.lineAt(at);
  const blank = line.text.trim() === "";
  const from = blank ? line.from : at;
  const to = blank ? line.to : at;
  const body = images.map(imageMarkdown).join("\n\n");
  const insert = `${blank ? "" : "\n\n"}${body}\n\n`;
  return {
    changes: { from, to, insert },
    selection: { anchor: from + insert.length },
    scrollIntoView: true,
    userEvent: "input.image",
  };
}

/** The image files among what was pasted or dropped. */
export function imageFiles(files: Iterable<File>): File[] {
  return [...files].filter((file) => file.type.startsWith("image/"));
}

/** An uploaded image's words, from its file name. */
export function imageWordsFromFile(name: string): string {
  const stem = name
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return stem ? stem.charAt(0).toUpperCase() + stem.slice(1) : "Image";
}

/**
 * Pasting or dropping image files uploads each as an image entry and puts it
 * in the writing where it was pasted or dropped. Other content is left to
 * the editor.
 */
export function imagePasteAndDrop(
  upload: (file: File) => Promise<BodyImage>,
  onFailure: (message: string) => void,
): ReturnType<typeof EditorView.domEventHandlers> {
  const add = (view: EditorView, files: File[], at: number): void => {
    void Promise.allSettled(files.map(upload)).then((results) => {
      const added = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      results.forEach((result, index) => {
        if (result.status === "rejected")
          onFailure(
            `Could not add ${files[index]?.name ?? "an image"}: ${getErrorMessage(
              result.reason,
              "the upload failed",
            )}`,
          );
      });
      if (added.length === 0) return;
      view.dispatch(
        insertImages(view.state, added, Math.min(at, view.state.doc.length)),
      );
    });
  };
  return EditorView.domEventHandlers({
    paste: (event, view): boolean => {
      const files = imageFiles(event.clipboardData?.files ?? []);
      if (files.length === 0) return false;
      event.preventDefault();
      add(view, files, view.state.selection.main.head);
      return true;
    },
    drop: (event, view): boolean => {
      const files = imageFiles(event.dataTransfer?.files ?? []);
      if (files.length === 0) return false;
      event.preventDefault();
      const at =
        view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
        view.state.selection.main.head;
      add(view, files, at);
      return true;
    },
  });
}
