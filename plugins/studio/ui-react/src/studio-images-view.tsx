/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, type ReactElement } from "react";
import { STUDIO_THUMBNAIL_WIDTH } from "../../src/studio-thumbnail";
import { useStudioApi } from "./studio-api-context";
import { StudioEntityImage } from "./studio-entity-image";
import { StudioImageDetails } from "./studio-image-details";
import { imagesViewStyles as styles } from "./studio-images-view.styles";
import { editorContentStyles as sheet } from "./studio-editor-content.styles";
import { StudioPageHead } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";
import { libraryStyles } from "./studio-library.styles";
import { StudioStatus } from "./studio-status";
import { errorMessage } from "./ui-utils";
import { uploadImage } from "./mutations";
import { MediaUploadStatus, useMediaUpload } from "./studio-media-upload";
import { getStudioRouterBasePath } from "./studio-router";
import { studioImagesPath } from "../../src/studio-paths";

const PAGE = { offset: 0, limit: 96 };

/**
 * The brain's images as a grid. Opening one shows it with its title and alt
 * text, so an image nobody has described can be described here.
 */
export function StudioImagesView(props: {
  /** The open image; the host keeps it in the address. */
  imageId: string | null;
  onPick: (id: string | null) => void;
  /** The open image is gone. */
  onDeleted: () => void;
  /** Open an entry that uses an image, in place. */
  onOpen?: (entityType: string, id: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const { imageId: picked, onPick } = props;
  const library = useQuery({
    queryKey: ["studio", "image-library", PAGE.offset, PAGE.limit],
    queryFn: () => api.media.fetchImageLibrary(PAGE),
  });
  const queryClient = useQueryClient();
  const upload = useMediaUpload({
    send: (file) => uploadImage(api, file),
    library: "image-library",
    opened: picked,
    onOpen: onPick,
    linkTo: (id) => ({
      label: "Open it",
      path: studioImagesPath(getStudioRouterBasePath(), id),
    }),
  });
  const panel = useRef<HTMLElement>(null);
  // On a tablet the details sit under the grid; bring them into view.
  useEffect(() => {
    if (picked) panel.current?.scrollIntoView({ block: "nearest" });
  }, [picked]);
  const total = library.data?.total ?? 0;
  return (
    <main
      {...stylex.props(libraryStyles.listing, headStyles.inset, styles.page)}
      data-studio-images=""
    >
      <StudioPageHead
        model={{
          access: { kind: "permission", label: "Trusted" },
          title: "Images",
          metadata: library.data
            ? [`${total} ${total === 1 ? "image" : "images"}`]
            : [],
          totals: [],
        }}
      />
      <div {...stylex.props(styles.uploadRow)}>
        <label {...stylex.props(styles.upload)}>
          Upload image
          <input
            type="file"
            aria-label="Upload image"
            accept="image/png,image/jpeg,image/gif,image/webp"
            disabled={upload.running}
            {...stylex.props(styles.file)}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) upload.start(file);
            }}
          />
        </label>
        <MediaUploadStatus upload={upload} />
      </div>
      {library.error ? (
        <StudioStatus
          placement="section"
          tone="error"
          onRetry={() => void library.refetch()}
        >
          Could not load images. {errorMessage(library.error)}
        </StudioStatus>
      ) : library.isPending ? (
        <StudioStatus placement="section" tone="busy">
          Loading images…
        </StudioStatus>
      ) : !total && !upload.running ? (
        <StudioStatus placement="section">
          No images yet. Upload an image to get started.
        </StudioStatus>
      ) : null}
      <div {...stylex.props(styles.layout)}>
        <ul {...stylex.props(styles.grid)} aria-label="Images">
          {(library.data?.images ?? []).map((image) => {
            const undescribed =
              image.altSource === "fallback" || !image.alt.trim();
            return (
              <li key={image.id}>
                <button
                  type="button"
                  data-studio-image={image.id}
                  aria-pressed={picked === image.id}
                  {...stylex.props(
                    styles.card,
                    picked === image.id && styles.cardPicked,
                  )}
                  onClick={() => onPick(image.id)}
                >
                  <span {...stylex.props(styles.thumb)}>
                    <StudioEntityImage
                      imageId={image.id}
                      thumbnailWidth={STUDIO_THUMBNAIL_WIDTH}
                      alt={image.alt}
                      placeholder={<span {...stylex.props(styles.pending)} />}
                      {...stylex.props(styles.thumbImage)}
                    />
                  </span>
                  <span {...stylex.props(styles.title)}>
                    {image.title || image.id}
                    {undescribed && (
                      <span {...stylex.props(styles.missing)}>No alt text</span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {picked && (
          <aside
            ref={panel}
            data-studio-media-panel=""
            data-studio-sheet=""
            aria-label="Image details"
            {...stylex.props(styles.details)}
          >
            {/* The open image's name heads its details; on a phone they are a
                sheet over the grid, put away with Done. */}
            <header {...stylex.props(sheet.sheetHead, styles.panelHead)}>
              <h2 {...stylex.props(sheet.sheetTitle)}>
                {library.data?.images.find((image) => image.id === picked)
                  ?.title ?? "Image"}
              </h2>
              <button
                type="button"
                {...stylex.props(sheet.sheetDone)}
                onClick={() => onPick(null)}
              >
                Done
              </button>
            </header>
            <StudioImageDetails
              imageId={picked}
              {...(props.onOpen && { onOpen: props.onOpen })}
              onDeleted={() => {
                props.onDeleted();
                void queryClient.invalidateQueries({
                  queryKey: ["studio", "image-library"],
                });
              }}
            />
          </aside>
        )}
      </div>
    </main>
  );
}
