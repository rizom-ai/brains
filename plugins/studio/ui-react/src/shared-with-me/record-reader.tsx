/** @jsxImportSource react */
import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import type { ReaderRecord } from "../../../src/record-sharing";
import type { BookPreview } from "../../../src/document-file";
import { DocumentContents } from "../studio-document-details";
import { StudioMarkdown } from "../studio-markdown";
import { documentsStyles as files } from "../studio-documents-view.styles";
import {
  accountClass as cx,
  accountStyles as s,
} from "../studio-account.styles";
import { AccountButton } from "../account/account-primitives";

export type ReaderDetail = ReaderRecord & { body?: string; book?: BookPreview };

/**
 * One shared or published record, read only: its own text formatted, or its
 * stored PDF or EPUB. Where it came from supplies the file path and how to
 * open a book section; the view never reads the editor.
 */
export function RecordReader({
  record,
  access,
  filePath,
  open,
}: {
  record: ReaderDetail;
  /** How this reader holds the record, such as "Can read" or "Published". */
  access: string;
  filePath: (download: boolean) => string;
  open: (section?: number) => void;
}): ReactElement {
  const { format, book } = record;
  const section = book?.section;
  return (
    <article className={cx("", s.reading)}>
      <h3 className={cx("", s.subTitle)}>{record.title}</h3>
      <div className={cx("", s.inline)}>
        <span className={cx("", s.intro)}>
          {record.label} · {access} · Updated{" "}
          {new Date(record.updated).toLocaleString()}
        </span>
        {(format === "pdf" || format === "epub") && (
          <a
            href={filePath(true)}
            download=""
            {...stylex.props(files.download)}
          >
            Download {format.toUpperCase()}
          </a>
        )}
      </div>
      {format === "pdf" && (
        <iframe
          src={filePath(false)}
          referrerPolicy="no-referrer"
          title={record.title}
          {...stylex.props(files.preview)}
        />
      )}
      {format === "epub" &&
        (!book ? (
          <p>Preview unavailable. Download the book to read it.</p>
        ) : section === undefined ? (
          <>
            <AccountButton onClick={() => open(1)}>
              Read first section
            </AccountButton>
            <DocumentContents contents={book.contents} />
          </>
        ) : (
          <>
            <div className={cx("", s.inline)}>
              <AccountButton onClick={() => open()}>Contents</AccountButton>
              <AccountButton
                disabled={section <= 1}
                onClick={() => open(section - 1)}
              >
                Previous
              </AccountButton>
              <span>
                Section {section} of {book.sectionCount}
              </span>
              <AccountButton
                disabled={section >= book.sectionCount}
                onClick={() => open(section + 1)}
              >
                Next
              </AccountButton>
            </div>
            <p>
              {book.text?.length
                ? book.text
                : "No text in this section. Download the book to see the original."}
            </p>
          </>
        ))}
      {record.body !== undefined && (
        <StudioMarkdown presentation="reader" documentTitle={record.title}>
          {record.body}
        </StudioMarkdown>
      )}
    </article>
  );
}
