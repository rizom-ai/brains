/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { Button, ConfirmDialog, Input, Textarea } from "@brains/app-ui-react";
import { ApiError, type ImageDetails } from "./api";
import { OtherBrains } from "./other-brains";
import { RecordSharing } from "./record-sharing";
import { useStudioApi } from "./studio-api-context";
import { StudioEntityImage } from "./studio-entity-image";
import { StudioStatus } from "./studio-status";
import { fieldStyles as f } from "./studio-fields.styles";
import { errorMessage } from "./ui-utils";
import { imageDetailsStyles as styles } from "./studio-image-details.styles";
import { studioEntityPath } from "../../src/studio-paths";
import { getStudioRouterBasePath } from "./studio-router";
import { isPlainLinkClick } from "./link-click";

const SOURCE_NOTE: Record<ImageDetails["altSource"], string> = {
  fallback:
    "No alt text yet. The brain writes one when it describes the image, or write your own.",
  generated: "Written by the brain's vision model. Edit it to make it yours.",
  owner: "Written by you. The brain will not replace it.",
};

/**
 * An image a field refers to, opened with its preview, title and alt text.
 * Saving makes the alt text the owner's.
 */
export function StudioImageDetails(props: {
  imageId: string;
  /** Open an entry that uses the image in place; links work without it. */
  onOpen?: (entityType: string, id: string) => void;
  /** Offered where the image is managed for itself (Images): delete it, once
   * no entry uses it, and be told when it is gone. */
  onDeleted?: (() => void) | undefined;
  /** Inside an entry's fields: the image's own title and alt text fold
   * away under the preview, so they never read as the entry's. */
  tucked?: boolean | undefined;
}): ReactElement {
  const api = useStudioApi();
  const [details, setDetails] = useState<ImageDetails | null>(null);
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [status, setStatus] = useState<
    { tone: "good" | "error"; text: string } | undefined
  >();
  const [saving, setSaving] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // A save its readers would see waits for this acknowledgement.
  const [review, setReview] = useState<
    { text: string; acknowledgement: string } | undefined
  >();
  const [shared, setShared] = useState<boolean>();
  const [deleting, setDeleting] = useState(false);
  const remove = async (): Promise<void> => {
    if (!details) return;
    setDeleting(true);
    setStatus(undefined);
    try {
      // The version shown: a newer one is refused, never deleted unseen.
      await api.deleteEntity("image", props.imageId, details.contentHash);
      setConfirmDelete(false);
      props.onDeleted?.();
    } catch (error) {
      setConfirmDelete(false);
      setStatus({ tone: "error", text: errorMessage(error) });
      // Changed since it was shown: show the latest, so a second delete is
      // of the version the person now sees.
      if (error instanceof ApiError && error.status === 409)
        await api.media.fetchImageDetails(details.id).then(
          (latest) => {
            setDetails(latest);
            setTitle(latest.title);
            setAlt(latest.alt);
          },
          () => undefined,
        );
    } finally {
      setDeleting(false);
    }
  };
  const inUse = (details?.usedIn?.length ?? 0) > 0;

  useEffect(() => {
    let current = true;
    setDetails(null);
    setUnavailable(false);
    setStatus(undefined);
    setReview(undefined);
    setShared(undefined);
    void api.media.fetchImageDetails(props.imageId).then(
      (loaded) => {
        if (!current) return;
        setDetails(loaded);
        setTitle(loaded.title);
        setAlt(loaded.alt);
      },
      () => {
        // An image not yet stored, or not readable here, has nothing to edit.
        if (current) setUnavailable(true);
      },
    );
    return (): void => {
      current = false;
    };
  }, [api, props.imageId]);

  const save = async (acknowledgement?: string): Promise<void> => {
    if (!details) return;
    setSaving(true);
    setStatus(undefined);
    setReview(undefined);
    const audience = acknowledgement ?? details.audience;
    try {
      await api.media.saveImageDetails({
        id: details.id,
        title,
        alt,
        baseContentHash: details.contentHash,
        ...(audience && { audience }),
      });
      const reloaded = await api.media.fetchImageDetails(details.id);
      setDetails(reloaded);
      setShared(undefined);
      setStatus({ tone: "good", text: "Image details saved." });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === "sharing-audience" &&
        error.acknowledgement
      )
        setReview({
          text: errorMessage(error),
          acknowledgement: error.acknowledgement,
        });
      else setStatus({ tone: "error", text: errorMessage(error) });
    } finally {
      setSaving(false);
    }
  };

  if (unavailable)
    return (
      <p {...stylex.props(styles.source)}>
        This image's title and alt text are not available here.
      </p>
    );

  // Who may read it changed, which is a newer version of it.
  const reload = (): void => {
    if (!details) return;
    void api.media.fetchImageDetails(details.id).then(
      (latest) => {
        setDetails(latest);
        setShared(undefined);
      },
      () => undefined,
    );
  };

  return (
    <div {...stylex.props(styles.details)} data-studio-image-details="">
      <StudioEntityImage
        imageId={props.imageId}
        alt={alt}
        {...stylex.props(styles.preview)}
      />
      <Tucked tucked={props.tucked === true}>
        <div {...stylex.props(styles.fields)}>
          {(details?.audienceUnknown === true ||
            (shared ?? Boolean(details?.audience))) && (
            <StudioStatus>
              {details?.audienceUnknown
                ? "Could not verify who else can see this image."
                : "Shared with additional readers · They can see the image and its title."}
            </StudioStatus>
          )}
          {details && (
            <OtherBrains
              key={`brains:${details.id}:${details.contentHash}`}
              entity={{ ...details, entityType: "image" }}
              dirty={saving || title !== details.title || alt !== details.alt}
              onCleared={reload}
            />
          )}
          <label {...stylex.props(styles.label)}>
            <span {...stylex.props(f.label)}>Title</span>
            <Input
              xstyle={f.control}
              type="text"
              value={title}
              disabled={!details || saving}
              onChange={(event) => setTitle(event.currentTarget.value)}
            />
          </label>
          <label {...stylex.props(styles.label)}>
            <span {...stylex.props(f.label)}>Alt text</span>
            <Textarea
              xstyle={f.control}
              rows={2}
              value={alt}
              disabled={!details || saving}
              onChange={(event) => setAlt(event.currentTarget.value)}
            />
          </label>
          {details && (
            <p {...stylex.props(styles.source)}>
              {SOURCE_NOTE[details.altSource]}
            </p>
          )}
          <div {...stylex.props(styles.actions)}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!details || saving}
              onClick={() => void save()}
            >
              Save image details
            </Button>
            {details?.canShare && (
              <RecordSharing
                key={`${details.id}:${details.contentHash}`}
                entity={{
                  ...details,
                  entityType: "image",
                  frontmatter: { visibility: details.visibility },
                  displayTitle: details.title || "Image",
                }}
                dirty={saving || title !== details.title || alt !== details.alt}
                onChange={setShared}
                onWritten={reload}
              />
            )}
          </div>
          {review && (
            <ConfirmDialog
              title="Review access before saving"
              titleId="image-sharing-confirm"
              mark="!"
              cancelLabel="Keep editing"
              confirmLabel="Save anyway"
              confirmVariant="danger"
              pending={saving}
              onCancel={() => setReview(undefined)}
              onConfirm={() => void save(review.acknowledgement)}
            >
              {review.text}
            </ConfirmDialog>
          )}
          <div role="status" aria-live="polite">
            {status && (
              <StudioStatus tone={status.tone}>{status.text}</StudioStatus>
            )}
          </div>
          {details?.usedIn && (
            <section data-studio-image-uses="" {...stylex.props(styles.uses)}>
              <h3 {...stylex.props(f.label)}>Used in</h3>
              {details.usedIn.length === 0 ? (
                <p {...stylex.props(styles.source)}>
                  Not used in any entry yet.
                </p>
              ) : (
                <ul {...stylex.props(styles.useList)}>
                  {details.usedIn.map((use) => (
                    <li key={`${use.entityType}/${use.id}`}>
                      <a
                        href={studioEntityPath(
                          getStudioRouterBasePath(),
                          use.entityType,
                          use.id,
                        )}
                        onClick={(event) => {
                          if (!props.onOpen || !isPlainLinkClick(event)) return;
                          event.preventDefault();
                          props.onOpen(use.entityType, use.id);
                        }}
                        {...stylex.props(styles.useLink)}
                      >
                        {use.title}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}
          {props.onDeleted && details && (
            <div {...stylex.props(styles.uses)}>
              <div>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={inUse || deleting}
                  onClick={() => setConfirmDelete(true)}
                >
                  Delete image
                </Button>
              </div>
              {inUse && (
                <p {...stylex.props(styles.source)}>
                  Remove it from these entries before deleting it.
                </p>
              )}
            </div>
          )}
          {confirmDelete && (
            <ConfirmDialog
              title={`Delete ${title || "this image"}?`}
              titleId="delete-image"
              mark="×"
              cancelLabel="Keep it"
              confirmLabel="Delete"
              confirmVariant="danger"
              pending={deleting}
              onCancel={() => setConfirmDelete(false)}
              onConfirm={() => void remove()}
            >
              <p>The image is removed from the brain. No entry uses it.</p>
            </ConfirmDialog>
          )}
        </div>
      </Tucked>
    </div>
  );
}

/** The image's own fields, folded under a disclosure when tucked. */
function Tucked(props: { tucked: boolean; children: ReactNode }): ReactElement {
  if (!props.tucked) return <>{props.children}</>;
  return (
    <details {...stylex.props(styles.tucked)}>
      <summary {...stylex.props(f.label)}>Image title and alt text</summary>
      {props.children}
    </details>
  );
}
