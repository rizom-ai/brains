/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import * as stylex from "@stylexjs/stylex";
import {
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactElement,
  type ReactNode,
} from "react";
import { Button, ConfirmDialog, Input, Textarea } from "@brains/app-ui-react";
import { ApiError, type ImageDetails } from "./api";
import { imagePanelMachine, type ImagePanel } from "./image-details-machine";
import { OtherBrains } from "./other-brains";
import { RecordSharing } from "./record-sharing";
import { useStudioApi } from "./studio-api-context";
import { StudioEntityImage } from "./studio-entity-image";
import { StudioStatus } from "./studio-status";
import { fieldStyles as f } from "./studio-fields.styles";
import { errorMessage } from "./ui-utils";
import { rememberField } from "./use-unsaved-work";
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
 * Changing the alt text makes it the owner's.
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
  // Each image has its own panel: an answer for one never reaches another.
  return <ImageDetailsPanel key={props.imageId} {...props} />;
}

function ImageDetailsPanel(
  props: ComponentProps<typeof StudioImageDetails>,
): ReactElement {
  const api = useStudioApi();
  const [panel, setPanel] = useState<ImagePanel>({ kind: "loading" });
  const details = "details" in panel ? panel.details : null;
  const status = panel.kind === "ready" ? panel.status : undefined;
  const review = panel.kind === "reviewing" ? panel : undefined;
  const saving = panel.kind === "saving";
  const deleting = panel.kind === "deleting";
  const move = (
    step: Parameters<typeof imagePanelMachine.next>[1],
    next: ImagePanel,
  ): void =>
    setPanel((current) => stepped(imagePanelMachine, current, step, next));
  const [title, setTitle] = useState("");
  const [alt, setAlt] = useState("");
  const [shared, setShared] = useState<boolean>();
  const unsaved =
    details !== null && (title !== details.title || alt !== details.alt);
  const onScreen = useRef(false);
  const remove = async (): Promise<void> => {
    if (!details) return;
    move("delete", { kind: "deleting", details });
    try {
      // The version shown: a newer one is refused, never deleted unseen.
      await api.deleteEntity("image", props.imageId, details.contentHash);
      move("rest", { kind: "ready", details });
      if (onScreen.current) props.onDeleted?.();
    } catch (error) {
      // Changed since it was shown: show the latest, so a second delete is
      // of the version the person now sees.
      const latest =
        error instanceof ApiError && error.status === 409
          ? await api.media.fetchImageDetails(details.id).catch(() => undefined)
          : undefined;
      if (latest) {
        setTitle(latest.title);
        setAlt(latest.alt);
      }
      move("rest", {
        kind: "ready",
        details: latest ?? details,
        status: { tone: "error", text: errorMessage(error) },
      });
    }
  };
  const inUse = (details?.usedIn?.length ?? 0) > 0;

  useEffect(() => {
    let current = true;
    onScreen.current = true;
    void api.media.fetchImageDetails(props.imageId).then(
      (loaded) => {
        if (!current) return;
        setTitle(loaded.title);
        setAlt(loaded.alt);
        move("load", { kind: "ready", details: loaded });
      },
      () => {
        if (current) move("missing", { kind: "unavailable" });
      },
    );
    return (): void => {
      current = false;
      onScreen.current = false;
    };
  }, [api, props.imageId]);

  const save = async (acknowledgement?: string): Promise<void> => {
    if (!details) return;
    move("save", { kind: "saving", details });
    const audience = acknowledgement ?? details.audience;
    try {
      const { version } = await api.media.saveImageDetails({
        id: details.id,
        title,
        alt,
        baseVersion: details.version,
        ...(audience && { audience }),
      });
      // Saved, whether or not it can be read back. Alt text saved as it was
      // is still whose it was, as the brain keeps it.
      const reloaded = await api.media
        .fetchImageDetails(details.id)
        .catch((): ImageDetails => ({
          ...details,
          title,
          alt,
          altSource:
            alt.trim() === details.alt.trim() ? details.altSource : "owner",
          version,
        }));
      setShared(undefined);
      move("rest", {
        kind: "ready",
        details: reloaded,
        status: { tone: "good", text: "Image details saved." },
      });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === "sharing-audience" &&
        error.acknowledgement
      )
        move("review", {
          kind: "reviewing",
          details,
          text: errorMessage(error),
          acknowledgement: error.acknowledgement,
        });
      else
        move("rest", {
          kind: "ready",
          details,
          status: { tone: "error", text: errorMessage(error) },
        });
    }
  };

  if (panel.kind === "unavailable")
    return (
      <StudioStatus tone="error">
        This image's title and alt text are not available here.
      </StudioStatus>
    );

  // Who may read it changed. The fields still hold what they were opened
  // with, so a save goes on from that version.
  const reload = (): void => {
    if (!details) return;
    void api.media.fetchImageDetails(details.id).then(
      (latest) => {
        setPanel((current) =>
          "details" in current
            ? {
                ...current,
                details: { ...latest, version: current.details.version },
              }
            : current,
        );
        setShared(undefined);
      },
      () => undefined,
    );
  };

  return (
    <div
      {...stylex.props(styles.details)}
      data-studio-image-details=""
      data-unsaved={unsaved ? "" : undefined}
      onFocusCapture={rememberField}
    >
      <StudioEntityImage
        imageId={props.imageId}
        alt={alt}
        {...stylex.props(styles.preview)}
      />
      <Tucked tucked={props.tucked === true}>
        <div {...stylex.props(styles.fields)}>
          {!details && (
            <StudioStatus tone="busy">Loading image details…</StudioStatus>
          )}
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
              dirty={saving || unsaved}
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
                dirty={saving || unsaved}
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
              onCancel={() =>
                move("rest", { kind: "ready", details: review.details })
              }
              onConfirm={() => void save(review.acknowledgement)}
            >
              {review.text}
            </ConfirmDialog>
          )}
          {saving ? (
            <StudioStatus tone="busy">Saving details…</StudioStatus>
          ) : status &&
            (status.tone === "error" ||
              (title === details?.title && alt === details.alt)) ? (
            <StudioStatus tone={status.tone}>{status.text}</StudioStatus>
          ) : null}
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
                  disabled={inUse || saving || deleting}
                  onClick={() =>
                    move("askDelete", { kind: "confirming-delete", details })
                  }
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
          {details && (panel.kind === "confirming-delete" || deleting) && (
            <ConfirmDialog
              title={`Delete ${title || "this image"}?`}
              titleId="delete-image"
              mark="×"
              cancelLabel="Keep it"
              confirmLabel="Delete"
              confirmVariant="danger"
              pending={deleting}
              onCancel={() => move("rest", { kind: "ready", details })}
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
