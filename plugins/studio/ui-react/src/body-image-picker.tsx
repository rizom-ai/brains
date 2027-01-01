/** @jsxImportSource react */
import { StudioActionStatus, StudioStatus } from "./studio-status";
import { getErrorMessage } from "@brains/utils/error";
import * as stylex from "@stylexjs/stylex";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  useAction,
} from "@brains/app-ui-react";
import {
  useEffect,
  useState,
  type ChangeEvent,
  type ReactElement,
} from "react";
import {
  imageFiles,
  type BodyImage,
  type BodyImageSource,
} from "./body-images";
import { pickerStyles as s } from "./body-image-picker.styles";
import { StudioEntityImage } from "./studio-entity-image";

const RECENT = 12;

/**
 * Adding an image to the writing: one of the brain's recent images, or a
 * new one uploaded from this device, or, on a phone, a photo taken now.
 */
export function BodyImagePicker(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: BodyImageSource;
  onChoose: (images: BodyImage[]) => void;
}): ReactElement {
  const { open, source } = props;
  const [recent, setRecent] = useState<Array<BodyImage & { title: string }>>();
  const loading = useAction();
  const uploading = useAction();
  const { run: load, forget } = loading;
  // Closing takes back what is still uploading: it goes nowhere.
  const { forget: takeBack } = uploading;
  useEffect(() => {
    if (!open) return;
    void load(
      async ({ current }) => {
        const images = await source.library();
        if (current()) setRecent(images.slice(0, RECENT));
      },
      { failed: "Could not load images. You can still upload." },
    );
    return (): void => {
      forget();
      takeBack();
    };
  }, [open, source, load, forget, takeBack]);

  const choose = (images: BodyImage[]): void => {
    props.onChoose(images);
    props.onOpenChange(false);
  };
  const uploadChosen = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = imageFiles(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0) return;
    const missed = (count: number): string =>
      `${count} of ${files.length} could not be uploaded.`;
    void uploading.run(
      async ({ current }) => {
        const results = await Promise.allSettled(files.map(source.upload));
        if (!current()) return undefined;
        const added = results.flatMap((result) =>
          result.status === "fulfilled" ? [result.value] : [],
        );
        if (added.length < files.length) {
          if (added.length > 0) props.onChoose(added);
          const [only, ...others] = results;
          return {
            failed:
              only?.status === "rejected" && others.length === 0
                ? getErrorMessage(only.reason, missed(1))
                : missed(files.length - added.length),
          };
        }
        choose(added);
        return undefined;
      },
      {
        failed: missed(files.length),
        saying:
          files.length === 1
            ? "Uploading image…"
            : `Uploading ${files.length} images…`,
      },
    );
  };
  const status = uploading.said ? uploading.state : loading.state;
  const told =
    status.kind === "running" ? uploading.running : status.kind !== "resting";

  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent aria-describedby={undefined} data-body-image-picker="">
        <DialogTitle>Add an image</DialogTitle>
        {recent === undefined ? (
          loading.running && (
            <StudioStatus tone="busy">Loading images…</StudioStatus>
          )
        ) : recent.length > 0 ? (
          <ul {...stylex.props(s.grid)} aria-label="Your recent images">
            {recent.map((image) => (
              <li key={image.id} {...stylex.props(s.cell)}>
                <button
                  type="button"
                  {...stylex.props(s.thumb)}
                  aria-label={image.title || image.alt || image.id}
                  onClick={() =>
                    choose([{ id: image.id, alt: image.alt || image.title }])
                  }
                >
                  <StudioEntityImage
                    imageId={image.id}
                    alt=""
                    thumbnailWidth={200}
                    {...stylex.props(s.thumbImage)}
                  />
                </button>
              </li>
            ))}
          </ul>
        ) : !told ? (
          <StudioStatus tone="info">
            No images yet. Upload an image to get started.
          </StudioStatus>
        ) : null}
        <div {...stylex.props(s.actions)}>
          <label {...stylex.props(s.action)}>
            <input
              type="file"
              accept="image/*"
              multiple
              {...stylex.props(s.file)}
              disabled={uploading.running}
              onChange={uploadChosen}
            />
            Upload from this device
          </label>
          <label {...stylex.props(s.action, s.phoneOnly)}>
            <input
              type="file"
              accept="image/*"
              capture="environment"
              {...stylex.props(s.file)}
              disabled={uploading.running}
              onChange={uploadChosen}
            />
            Take a photo
          </label>
        </div>
        <StudioActionStatus state={status} />
      </DialogContent>
    </Dialog>
  );
}
