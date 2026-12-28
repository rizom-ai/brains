/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { NativeSelect } from "@brains/app-ui-react";
import type { AuthAccountRole } from "@brains/contracts";
import { noteAudiences } from "./studio-home-model";
import { useStudioApi } from "./studio-api-context";
import {
  StudioDocumentDetails,
  documentFactsLine,
} from "./studio-document-details";
import { documentsStyles as styles } from "./studio-documents-view.styles";
import { imagesViewStyles as media } from "./studio-images-view.styles";
import { editorContentStyles as sheet } from "./studio-editor-content.styles";
import { StudioPageHead } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";
import { libraryStyles } from "./studio-library.styles";
import { StudioStatus } from "./studio-status";
import { errorMessage } from "./ui-utils";
import { DOCUMENT_UPLOAD_ACCEPT, uploadDocument } from "./mutations";
import { invalidateAfterUpload } from "./queries";

const PAGE = { offset: 0, limit: 96 };

/**
 * The brain's documents as a list. Opening one shows its file beside the
 * list, with its title, its facts and the entries that attach it.
 */
export function StudioDocumentsView(props: {
  role: AuthAccountRole;
  /** They may not make a document public. */
  noPublic?: boolean | undefined;
  /** The open document; the host keeps it in the address. */
  documentId: string | null;
  onPick: (id: string | null) => void;
  /** Open a related entry in place. */
  onOpen?: (entityType: string, id: string) => void;
}): ReactElement {
  const api = useStudioApi();
  const { documentId: picked, onPick } = props;
  const library = useQuery({
    queryKey: ["studio", "document-library", PAGE.offset, PAGE.limit],
    queryFn: () => api.media.fetchDocumentLibrary(PAGE),
  });
  const queryClient = useQueryClient();
  const [visibility, setVisibility] = useState(
    props.noPublic ? "shared" : "public",
  );
  // A new document opens at once, so it can be titled while it is in mind.
  const upload = useMutation({
    mutationFn: (file: File) => uploadDocument(api, file, visibility),
    onSuccess: async (result) => {
      await Promise.all([
        invalidateAfterUpload(queryClient),
        queryClient.invalidateQueries({
          queryKey: ["studio", "document-library"],
        }),
      ]);
      onPick(result.entityId);
    },
  });
  const panel = useRef<HTMLElement>(null);
  // On a phone the details sit over the list; bring them into view.
  useEffect(() => {
    if (picked) panel.current?.scrollIntoView({ block: "nearest" });
  }, [picked]);
  const total = library.data?.total ?? 0;
  return (
    <main
      {...stylex.props(libraryStyles.listing, headStyles.inset, media.page)}
      data-studio-documents=""
    >
      <StudioPageHead
        model={{
          access: { kind: "permission", label: "Trusted" },
          title: "Documents",
          metadata: library.data
            ? [`${total} ${total === 1 ? "document" : "documents"}`]
            : [],
          totals: [],
        }}
      />
      <div {...stylex.props(media.uploadRow)}>
        <label {...stylex.props(styles.actions)}>
          Upload as
          <NativeSelect
            aria-label="Who can read the uploaded document"
            value={visibility}
            disabled={upload.isPending}
            onChange={(event) => setVisibility(event.currentTarget.value)}
          >
            {noteAudiences(props.role, props.noPublic).map(
              ({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </NativeSelect>
        </label>
        <label {...stylex.props(media.upload)}>
          Upload document
          <input
            type="file"
            aria-label="Upload document"
            accept={DOCUMENT_UPLOAD_ACCEPT}
            disabled={upload.isPending}
            {...stylex.props(media.file)}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = "";
              if (file) upload.mutate(file);
            }}
          />
        </label>
        <span role="status" aria-live="polite">
          {upload.isPending ? (
            <StudioStatus>Uploading…</StudioStatus>
          ) : upload.error ? (
            <StudioStatus tone="error">
              {errorMessage(upload.error)}
            </StudioStatus>
          ) : null}
        </span>
      </div>
      {library.error ? (
        <StudioStatus tone="error">{errorMessage(library.error)}</StudioStatus>
      ) : null}
      <div {...stylex.props(styles.layout)}>
        <ul {...stylex.props(styles.list)} aria-label="Documents">
          {(library.data?.documents ?? []).map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                data-studio-document={entry.id}
                aria-pressed={picked === entry.id}
                {...stylex.props(
                  styles.card,
                  picked === entry.id && styles.cardPicked,
                )}
                onClick={() => onPick(entry.id)}
              >
                <span aria-hidden="true" {...stylex.props(styles.format)}>
                  {entry.format}
                </span>
                <span {...stylex.props(styles.text)}>
                  <span {...stylex.props(styles.title)}>{entry.title}</span>
                  {entry.description && (
                    <span
                      data-studio-document-description=""
                      {...stylex.props(styles.description)}
                    >
                      {entry.description}
                    </span>
                  )}
                  <span {...stylex.props(styles.facts)}>
                    {documentFactsLine(entry)}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {picked && (
          <aside
            ref={panel}
            data-studio-media-panel=""
            data-studio-sheet=""
            aria-label="Document details"
            {...stylex.props(media.details)}
          >
            {/* On a phone the details are a sheet over the list, put away
                with Done; beside the list they need no head of their own. */}
            <header {...stylex.props(sheet.sheetHead)}>
              <h2 {...stylex.props(sheet.sheetTitle)}>Document</h2>
              <button
                type="button"
                {...stylex.props(sheet.sheetDone)}
                onClick={() => onPick(null)}
              >
                Done
              </button>
            </header>
            <StudioDocumentDetails
              key={picked}
              documentId={picked}
              {...(props.onOpen && { onOpen: props.onOpen })}
            />
          </aside>
        )}
      </div>
    </main>
  );
}
