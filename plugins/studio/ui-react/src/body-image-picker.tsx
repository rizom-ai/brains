/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { Dialog, DialogContent, DialogTitle } from "@brains/app-ui-react";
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
  const [status, setStatus] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let current = true;
    setStatus(null);
    source.library().then(
      (images) => {
        if (current) setRecent(images.slice(0, RECENT));
      },
      () => {
        if (current) {
          setRecent([]);
          setStatus("Your images could not be loaded. You can still upload.");
        }
      },
    );
    return (): void => {
      current = false;
    };
  }, [open, source]);

  const choose = (images: BodyImage[]): void => {
    props.onChoose(images);
    props.onOpenChange(false);
  };
  const uploadChosen = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = imageFiles(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    if (files.length === 0) return;
    setStatus(
      files.length === 1
        ? "Adding the image…"
        : `Adding ${files.length} images…`,
    );
    void Promise.allSettled(files.map(source.upload)).then((results) => {
      const added = results.flatMap((result) =>
        result.status === "fulfilled" ? [result.value] : [],
      );
      if (added.length === files.length) choose(added);
      else {
        if (added.length > 0) props.onChoose(added);
        setStatus(
          `${files.length - added.length} of ${files.length} could not be uploaded.`,
        );
      }
    });
  };

  return (
    <Dialog open={open} onOpenChange={props.onOpenChange}>
      <DialogContent aria-describedby={undefined} data-body-image-picker="">
        <DialogTitle>Add an image</DialogTitle>
        {recent === undefined ? (
          <p {...stylex.props(s.note)}>Loading your images…</p>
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
        ) : (
          <p {...stylex.props(s.note)}>No images yet: upload the first.</p>
        )}
        <div {...stylex.props(s.actions)}>
          <label {...stylex.props(s.action)}>
            <input
              type="file"
              accept="image/*"
              multiple
              {...stylex.props(s.file)}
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
              onChange={uploadChosen}
            />
            Take a photo
          </label>
        </div>
        {status && (
          <p {...stylex.props(s.note)} role="status">
            {status}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
