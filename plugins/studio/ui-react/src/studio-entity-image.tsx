/** @jsxImportSource react */
import {
  useEffect,
  useState,
  type ComponentProps,
  type ReactElement,
} from "react";
import type { StudioApi } from "./api";
import { useStudioApi } from "./studio-api-context";

/** Resolve only preview images, through the same scoped client as the editor. */
export function StudioEntityImage({
  imageId,
  alt,
  thumbnailWidth,
  placeholder,
  ...props
}: Omit<ComponentProps<"img">, "src"> & {
  imageId: string;
  /** Ask for the server's thumbnail at this width instead of the whole image. */
  thumbnailWidth?: number;
  /** Shown while loading or when unavailable, instead of a status in words. */
  placeholder?: ReactElement;
}): ReactElement {
  const api = useStudioApi();
  const [loaded, setLoaded] = useState<{
    api: StudioApi;
    imageId: string;
    source: string | null;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    // The preview owns its object URL and releases it when no longer shown.
    let objectUrl: string | undefined;
    void api.media
      .fetchImagePreview(imageId, controller.signal, thumbnailWidth)
      .then(
        (blob): void => {
          if (controller.signal.aborted) return;
          if (blob.type.startsWith("image/")) {
            objectUrl = URL.createObjectURL(blob);
          }
          setLoaded({ api, imageId, source: objectUrl ?? null });
        },
        (): void => {
          // Missing, forbidden and failed reads are unavailable, never a fallback
          // to a different client or a previously authorized image.
          if (!controller.signal.aborted)
            setLoaded({ api, imageId, source: null });
        },
      );
    return (): void => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, imageId, thumbnailWidth]);
  const current =
    loaded?.api === api && loaded.imageId === imageId ? loaded : undefined;
  if (current?.source)
    return <img {...props} alt={alt ?? ""} src={current.source} />;
  if (placeholder) return placeholder;
  const status = current ? "Image unavailable" : "Loading image";
  return (
    <span role="img" aria-label={alt ? `${alt}: ${status}` : status}>
      {alt ? `${alt} — ${status}` : status}
    </span>
  );
}
