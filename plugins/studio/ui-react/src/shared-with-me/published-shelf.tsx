/** @jsxImportSource react */
import { useEffect, useState, type ReactElement } from "react";
import type {
  PublishedDetail,
  PublishedRecord,
} from "../../../src/published-library";
import { useStudioApi } from "../studio-api-context";
import { StudioStatus } from "../studio-status";
import { RecordReader } from "./record-reader";
import { ShelfPage } from "./shelf-page";
import {
  accountClass as cx,
  accountStyles as s,
} from "../studio-account.styles";
import {
  AccountButton,
  AccountRow,
  AccountRows,
  AccountSection,
} from "../account/account-primitives";

interface Selection {
  id: string;
  section?: number;
}
type Reading =
  | { records: PublishedRecord[]; total?: number }
  | { record: PublishedDetail }
  | { error: string };

/**
 * A Public reader's shelf of one type: the records a production site build
 * may read, newest first, each opening in the reader view.
 */
export function PublishedShelf({
  entityType,
  label,
}: {
  entityType: string;
  label: string;
}): ReactElement {
  const api = useStudioApi();
  const [selected, select] = useState<Selection>();
  const [reading, setReading] = useState<Reading>();
  useEffect(() => {
    const request = new AbortController();
    setReading(undefined);
    const load = selected
      ? api.sharing.publishedRecord(
          entityType,
          selected.id,
          request.signal,
          selected.section,
        )
      : api.sharing.publishedRecords(entityType, request.signal);
    void load.then(
      (result) => {
        if (!request.signal.aborted) setReading(result);
      },
      () => {
        if (request.signal.aborted) return;
        setReading({
          error: selected
            ? "This item is no longer published."
            : `Could not load ${label.toLowerCase()}.`,
        });
      },
    );
    return (): void => request.abort();
  }, [api, entityType, label, selected]);
  return (
    <ShelfPage>
      <AccountSection
        id="published-shelf"
        title={label}
        intro="Published on this brain. Drafts and records that aren't public don't appear."
      >
        {selected && (
          <AccountButton onClick={() => select(undefined)}>
            ← All {label.toLowerCase()}
          </AccountButton>
        )}
        {!reading ? (
          <StudioStatus tone="busy" placement="section">
            {selected ? "Loading item…" : "Loading published items…"}
          </StudioStatus>
        ) : "error" in reading ? (
          <StudioStatus tone="error" placement="section">
            {reading.error}
          </StudioStatus>
        ) : "record" in reading ? (
          <RecordReader
            record={reading.record}
            access="Published"
            filePath={(download) =>
              api.sharing.publishedFilePath(
                entityType,
                reading.record.id,
                download,
              )
            }
            open={(section) =>
              select({
                id: reading.record.id,
                ...(section !== undefined && { section }),
              })
            }
          />
        ) : reading.records.length === 0 ? (
          <StudioStatus placement="section">
            Nothing is published here yet.
          </StudioStatus>
        ) : (
          <>
            {reading.total !== undefined && (
              <p className={cx("", s.note)}>
                Showing the newest {reading.records.length} of {reading.total}.
              </p>
            )}
            <AccountRows>
              {reading.records.map((record) => (
                <AccountRow
                  key={record.id}
                  name={record.title}
                  detail={`${record.label} · Published · ${new Date(record.updated).toLocaleDateString()}`}
                  action={
                    <AccountButton onClick={() => select({ id: record.id })}>
                      Read
                    </AccountButton>
                  }
                />
              ))}
            </AccountRows>
          </>
        )}
      </AccountSection>
    </ShelfPage>
  );
}
