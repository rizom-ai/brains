/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactElement } from "react";
import { Button, Input, Textarea } from "@brains/app-ui-react";
import { audienceAcknowledgement, audienceField } from "./api";
import {
  AudienceReviewDialog,
  RecordSharing,
  useSharingState,
} from "./record-sharing";
import { OtherBrains } from "./other-brains";
import { formatByteSize } from "@brains/utils/string-utils";
import type { DocumentDetails, DocumentLibraryEntry, StudioApi } from "./api";
import {
  draftOver,
  draftUnsaved,
  draftWritten,
  type DocumentDraft,
  type DocumentField,
} from "./document-draft";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { fieldStyles as f } from "./studio-fields.styles";
import { errorMessage, formatDay } from "./ui-utils";
import { rememberField } from "./use-unsaved-work";
import { imageDetailsStyles as shared } from "./studio-image-details.styles";
import { documentsStyles as styles } from "./studio-documents-view.styles";
import { studioEntityPath } from "../../src/studio-paths";
import { getStudioRouterBasePath } from "./studio-router";
import { isPlainLinkClick } from "./link-click";

/** How long a document is, in the unit its format has: pages, or sections. */
function documentLength(document: DocumentLibraryEntry): string | undefined {
  if (document.pageCount !== undefined)
    return `${document.pageCount} ${document.pageCount === 1 ? "page" : "pages"}`;
  if (document.sectionCount !== undefined)
    return `${document.sectionCount} ${document.sectionCount === 1 ? "section" : "sections"}`;
  return undefined;
}

/** A document's format and the facts its file recorded: "PDF · 12 pages · 2.4 MB". */
export function documentFactsLine(document: DocumentLibraryEntry): string {
  const length = documentLength(document);
  return [
    document.format,
    ...(length === undefined ? [] : [length]),
    ...(document.sizeBytes === undefined
      ? []
      : [formatByteSize(document.sizeBytes)]),
  ].join(" · ");
}

/**
 * A document's file in the browser's own viewer. The file is read through the
 * scoped client; one that cannot be shown says so, and the download remains.
 */
function DocumentPreview(props: { documentId: string }): ReactElement {
  const api = useStudioApi();
  const [loaded, setLoaded] = useState<{
    api: StudioApi;
    documentId: string;
    source: string | null;
  }>();
  useEffect(() => {
    const controller = new AbortController();
    // The preview owns its object URL and releases it when no longer shown.
    let objectUrl: string | undefined;
    void api.media.fetchDocumentFile(props.documentId, controller.signal).then(
      (blob): void => {
        if (controller.signal.aborted) return;
        if (blob.type === "application/pdf")
          objectUrl = URL.createObjectURL(blob);
        setLoaded({
          api,
          documentId: props.documentId,
          source: objectUrl ?? null,
        });
      },
      (): void => {
        if (!controller.signal.aborted)
          setLoaded({ api, documentId: props.documentId, source: null });
      },
    );
    return (): void => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [api, props.documentId]);
  const current =
    loaded?.api === api && loaded.documentId === props.documentId
      ? loaded
      : undefined;
  if (!current)
    return <StudioStatus tone="busy">Loading document…</StudioStatus>;
  if (!current.source)
    return (
      <StudioStatus tone="error">
        This document cannot be shown here. Download it to read it.
      </StudioStatus>
    );
  return (
    <iframe
      data-studio-document-preview=""
      title="Document"
      // The viewer opens on the page, without its thumbnail pane.
      src={`${current.source}#navpanes=0`}
      {...stylex.props(styles.preview)}
    />
  );
}

/**
 * A book's table of contents, where a browser has no viewer for its file:
 * what is in it, in reading order, nested as the book nests it.
 */
export function DocumentContents(props: {
  contents: NonNullable<DocumentDetails["contents"]>;
}): ReactElement {
  return (
    <section
      data-studio-document-contents=""
      {...stylex.props(styles.contents)}
    >
      <h3 {...stylex.props(f.label)}>Contents</h3>
      {props.contents.length === 0 ? (
        <p {...stylex.props(shared.source)}>
          This book lists no table of contents. Download it to read it.
        </p>
      ) : (
        <ol {...stylex.props(styles.contentsList)}>
          {props.contents.map((entry, index) => (
            <li
              // A book may repeat a title; its place in the order is its key.
              key={index}
              data-depth={entry.depth}
              {...stylex.props(
                styles.contentsEntry,
                entry.depth > 0 && styles.contentsNested,
              )}
              style={{
                paddingInlineStart: `${Math.min(entry.depth, 4) * 16}px`,
              }}
            >
              {entry.title}
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function EntryLink(props: {
  entry: { entityType: string; id: string; title: string };
  onOpen?: ((entityType: string, id: string) => void) | undefined;
}): ReactElement {
  const { entry, onOpen } = props;
  return (
    <a
      href={studioEntityPath(
        getStudioRouterBasePath(),
        entry.entityType,
        entry.id,
      )}
      onClick={(event) => {
        if (!onOpen || !isPlainLinkClick(event)) return;
        event.preventDefault();
        onOpen(entry.entityType, entry.id);
      }}
      {...stylex.props(shared.useLink)}
    >
      {entry.title}
    </a>
  );
}

/** How far the document's text was read, for search and Chat. */
function readingLabel(
  reading: NonNullable<DocumentDetails["reading"]>,
): string {
  switch (reading.status) {
    case "read":
      return reading.read < reading.total
        ? `Read ${reading.read} of ${reading.total} ${reading.unit}s`
        : "Read in full";
    case "no-text":
      return "No text to read";
    case "failed":
      return "Could not be read";
    case "waiting":
      return "Not read yet";
  }
}

/** Who wrote the description, and whether the brain will write one. */
function descriptionNote(details: DocumentDetails): string | undefined {
  if (details.descriptionSource === "owner")
    return "Written by you. The brain will not replace it.";
  if (details.descriptionSource === "generated")
    return "Written by the brain from the document's text. Edit it to make it yours.";
  return details.reading?.status === "read" ||
    details.reading?.status === "waiting"
    ? "Not described yet: the brain writes one once it has read the text."
    : undefined;
}

function facts(details: DocumentDetails): Array<[string, string]> {
  const length = documentLength(details);
  return [
    ["Format", details.format],
    ...(length === undefined
      ? []
      : [["Length", length] satisfies [string, string]]),
    ...(details.sizeBytes === undefined
      ? []
      : [
          ["Size", formatByteSize(details.sizeBytes)] satisfies [
            string,
            string,
          ],
        ]),
    ["File", details.filename],
    ...(details.reading
      ? [["Text", readingLabel(details.reading)] satisfies [string, string]]
      : []),
    ["Updated", formatDay(details.updated)],
    ...(details.madeBy
      ? [["Added by", details.madeBy] satisfies [string, string]]
      : []),
    ...(details.changedBy
      ? [["Last changed by", details.changedBy] satisfies [string, string]]
      : []),
  ];
}

/** Said under a field that was changed elsewhere while it was written in. */
function NewerWords(props: {
  field: string;
  newer: string | undefined;
  onUse: (newer: string) => void;
}): ReactElement {
  const { field, newer, onUse } = props;
  return (
    <div role="status">
      {newer !== undefined && (
        <StudioStatus>
          The {field} was changed elsewhere to “{newer}”. Yours is kept; saving
          replaces it.{" "}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onUse(newer)}
          >
            Use the newer one
          </Button>
        </StudioStatus>
      )}
    </div>
  );
}

/**
 * A document opened: its file to read, a title to give it, the facts of the
 * file, the entries that attach it and the entry it was made from.
 */
export function StudioDocumentDetails(props: {
  documentId: string;
  /** Open a related entry in place; links work without it. */
  onOpen?: (entityType: string, id: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const queryClient = useQueryClient();
  const queryKey = ["studio", "document-details", props.documentId];
  const details = useQuery({
    queryKey,
    queryFn: () => api.media.fetchDocumentDetails(props.documentId),
    retry: false,
  });
  // What is being written stays over every version read meanwhile.
  const [held, setHeld] = useState<DocumentDraft | null>(null);
  const draft =
    details.data && details.data !== held?.read
      ? draftOver(held, details.data)
      : held;
  if (draft !== held) setHeld(draft);
  const title = draft?.title ?? "";
  const description = draft?.description ?? "";
  const unsaved = draft !== null && draftUnsaved(draft);
  const write = (words: Partial<Record<DocumentField, string>>): void =>
    setHeld((now) => now && draftWritten(now, words));
  const sharing = useSharingState(details.data, details.data?.audience);
  const save = useMutation({
    mutationFn: ({
      loaded,
      acknowledgement,
    }: {
      loaded: DocumentDetails;
      acknowledgement?: string;
    }) => {
      return api.media.saveDocumentDetails({
        id: loaded.id,
        title,
        description,
        baseVersion: loaded.version,
        ...audienceField(acknowledgement, loaded.audience),
      });
    },
    onSuccess: ({ version }, { loaded }) => {
      // Saved, whether or not it can be read back.
      queryClient.setQueryData<DocumentDetails>(queryKey, {
        ...loaded,
        version,
        title,
        description,
        ...(description !== (loaded.description ?? "") && {
          descriptionSource: "owner",
        }),
      });
      return Promise.all([
        queryClient.invalidateQueries({ queryKey }),
        queryClient.invalidateQueries({
          queryKey: ["studio", "document-library"],
        }),
      ]);
    },
  });

  // A later read that failed leaves the document that was opened.
  if (details.error && !details.data)
    return (
      <StudioStatus tone="error" onRetry={() => void details.refetch()}>
        This document is not available here.
      </StudioStatus>
    );
  const loaded = details.data;
  const additional = sharing.additional;
  const review = audienceAcknowledgement(save.error);

  return (
    <div
      {...stylex.props(shared.details)}
      data-studio-document-details=""
      data-unsaved={unsaved ? "" : undefined}
      onFocusCapture={rememberField}
    >
      {!loaded ? (
        <StudioStatus tone="busy">Loading document…</StudioStatus>
      ) : loaded.contents ? (
        <DocumentContents contents={loaded.contents} />
      ) : (
        <DocumentPreview documentId={props.documentId} />
      )}
      <div {...stylex.props(shared.fields)}>
        {(loaded?.audienceUnknown === true || additional) && (
          <StudioStatus>
            {loaded?.audienceUnknown
              ? "Could not verify who else can read this document."
              : "Shared with additional readers · They can see the title and download the file."}
          </StudioStatus>
        )}
        {loaded && (
          <OtherBrains
            key={`brains:${loaded.id}:${loaded.contentHash}`}
            entity={{ ...loaded, entityType: "document" }}
            dirty={save.isPending || unsaved}
            onCleared={() => void queryClient.invalidateQueries({ queryKey })}
          />
        )}
        <label {...stylex.props(shared.label)}>
          <span {...stylex.props(f.label)}>Title</span>
          <Input
            xstyle={f.control}
            type="text"
            value={title}
            placeholder={loaded?.filename}
            disabled={!loaded || save.isPending}
            onChange={(event) => write({ title: event.currentTarget.value })}
          />
        </label>
        <NewerWords
          field="title"
          newer={draft?.newer.title}
          onUse={(newer) => write({ title: newer })}
        />
        <label {...stylex.props(shared.label)}>
          <span {...stylex.props(f.label)}>Description</span>
          <Textarea
            xstyle={f.control}
            rows={2}
            value={description}
            disabled={!loaded || save.isPending}
            onChange={(event) =>
              write({ description: event.currentTarget.value })
            }
          />
        </label>
        <NewerWords
          field="description"
          newer={draft?.newer.description}
          onUse={(newer) => write({ description: newer })}
        />
        {loaded && descriptionNote(loaded) && (
          <p {...stylex.props(shared.source)}>{descriptionNote(loaded)}</p>
        )}
        <div {...stylex.props(styles.actions)}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!loaded || save.isPending}
            onClick={() => loaded && save.mutate({ loaded })}
          >
            Save details
          </Button>
          {loaded?.canShare && (
            <RecordSharing
              key={`${loaded.id}:${loaded.contentHash}`}
              entity={{
                ...loaded,
                entityType: "document",
                frontmatter: { visibility: loaded.visibility },
                displayTitle: loaded.title || loaded.filename,
              }}
              dirty={save.isPending || unsaved}
              onChange={sharing.setAdditional}
              onWritten={() => void queryClient.invalidateQueries({ queryKey })}
            />
          )}
          <a
            href={api.media.documentDownloadPath(props.documentId)}
            download={loaded?.filename ?? ""}
            {...stylex.props(styles.download)}
          >
            Download
          </a>
        </div>
        {review && save.variables && (
          <AudienceReviewDialog
            titleId="document-sharing-confirm"
            confirmLabel="Save details"
            onCancel={() => save.reset()}
            onConfirm={() =>
              save.mutate({
                loaded: save.variables.loaded,
                acknowledgement: review,
              })
            }
          >
            {errorMessage(save.error)}
          </AudienceReviewDialog>
        )}
        {save.isPending ? (
          <StudioStatus tone="busy">Saving details…</StudioStatus>
        ) : save.error && !review ? (
          <StudioStatus tone="error">{errorMessage(save.error)}</StudioStatus>
        ) : save.isSuccess ? (
          <StudioStatus tone="good">Details saved.</StudioStatus>
        ) : null}
        {loaded && (
          <dl {...stylex.props(styles.factList)}>
            {facts(loaded).map(([name, value]) => (
              <div key={name} {...stylex.props(styles.fact)}>
                <dt {...stylex.props(styles.factName)}>{name}</dt>
                <dd {...stylex.props(styles.factValue)}>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {loaded?.madeFrom && (
          <section
            data-studio-document-source=""
            {...stylex.props(shared.uses)}
          >
            <h3 {...stylex.props(f.label)}>Made from</h3>
            <EntryLink entry={loaded.madeFrom} onOpen={props.onOpen} />
          </section>
        )}
        {loaded && (
          <section data-studio-document-uses="" {...stylex.props(shared.uses)}>
            <h3 {...stylex.props(f.label)}>Used in</h3>
            {loaded.usedIn.length === 0 ? (
              <p {...stylex.props(shared.source)}>
                Not attached to any entry yet.
              </p>
            ) : (
              <ul {...stylex.props(shared.useList)}>
                {loaded.usedIn.map((use) => (
                  <li key={`${use.entityType}/${use.id}`}>
                    <EntryLink entry={use} onOpen={props.onOpen} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
