import type {
  EditorState,
  Extension,
  TransactionSpec,
} from "@codemirror/state";
import { EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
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

/** Images at a place, each on its own line: on an empty line they take it;
 * inside text they start after it. */
function imageChange(
  state: EditorState,
  images: readonly BodyImage[],
  at: number,
): { from: number; to: number; insert: string } {
  const line = state.doc.lineAt(at);
  const blank = line.text.trim() === "";
  const from = blank ? line.from : at;
  const to = blank ? line.to : at;
  const body = images.map(imageMarkdown).join("\n\n");
  return { from, to, insert: `${blank ? "" : "\n\n"}${body}\n\n` };
}

/** Images at the cursor, which ends after the last. */
export function insertImages(
  state: EditorState,
  images: readonly BodyImage[],
  at: number = state.selection.main.head,
): TransactionSpec {
  const changes = imageChange(state, images, at);
  return {
    changes,
    selection: { anchor: changes.from + changes.insert.length },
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

/** What the writing says of the image files pasted or dropped in it. */
export interface BodyImageUploadHost {
  upload: (file: File) => Promise<BodyImage>;
  started: (id: string, count: number) => void;
  /** All of it is in the writing, or `failure` says what is not. */
  settled: (id: string, failure: string | null) => void;
  /** The writing was gone before these files were uploaded. */
  left: (files: { name: string; image: BodyImage | null }[]) => void;
}

/** The places uploads were pasted at, moving with the text around them. */
class ImagePlaces {
  public gone = false;
  private places: ReadonlyMap<string, number> = new Map();

  public hold(id: string, at: number): void {
    this.places = new Map([...this.places, [id, at]]);
  }

  public take(id: string): number | undefined {
    const at = this.places.get(id);
    this.places = new Map([...this.places].filter(([held]) => held !== id));
    return at;
  }

  public update(update: ViewUpdate): void {
    if (!update.docChanged) return;
    this.places = new Map(
      [...this.places].map(([id, at]) => [id, update.changes.mapPos(at, -1)]),
    );
  }

  public destroy(): void {
    this.gone = true;
  }
}

/** Images at a place in the writing: the cursor goes along only from there. */
function imagesAt(
  state: EditorState,
  images: readonly BodyImage[],
  at: number,
): TransactionSpec {
  const { main } = state.selection;
  return main.empty && main.head === at
    ? insertImages(state, images, at)
    : { changes: imageChange(state, images, at), userEvent: "input.image" };
}

/**
 * Pasting or dropping image files uploads each as an image entry and puts it
 * in the writing where it was pasted or dropped, wherever the text around it
 * has moved to since. Other content is left to the editor.
 */
export function imagePasteAndDrop(host: BodyImageUploadHost): Extension {
  const places = ViewPlugin.define(() => new ImagePlaces());
  const add = async (
    view: EditorView,
    files: File[],
    at: number,
  ): Promise<void> => {
    const held = view.plugin(places);
    if (!held || view.state.readOnly) return;
    const id = crypto.randomUUID();
    held.hold(id, at);
    host.started(id, files.length);
    const results = await Promise.allSettled(files.map(host.upload));
    if (held.gone) {
      host.left(
        results.map((result, index) => ({
          name: files[index]?.name ?? "an image",
          image: result.status === "fulfilled" ? result.value : null,
        })),
      );
      return;
    }
    const added = results.flatMap((result) =>
      result.status === "fulfilled" ? [result.value] : [],
    );
    const missed = results.flatMap((result, index) =>
      result.status === "rejected"
        ? [
            `${files[index]?.name ?? "an image"}: ${getErrorMessage(
              result.reason,
              "the upload failed",
            )}`,
          ]
        : [],
    );
    const place = held.take(id);
    if (added.length > 0 && place !== undefined)
      view.dispatch(imagesAt(view.state, added, place));
    host.settled(
      id,
      missed.length > 0 ? `Could not add ${missed.join("; ")}` : null,
    );
  };
  return [
    places,
    EditorView.domEventHandlers({
      paste: (event, view): boolean => {
        const files = imageFiles(event.clipboardData?.files ?? []);
        if (files.length === 0) return false;
        event.preventDefault();
        void add(view, files, view.state.selection.main.head);
        return true;
      },
      drop: (event, view): boolean => {
        const files = imageFiles(event.dataTransfer?.files ?? []);
        if (files.length === 0) return false;
        event.preventDefault();
        const at =
          view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
          view.state.selection.main.head;
        void add(view, files, at);
        return true;
      },
    }),
  ];
}
