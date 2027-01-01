/** @jsxImportSource react */
import { useEffect, useState, type ReactElement } from "react";
import { studioPrincipalId } from "../ui-utils";
import { getStudioRouterBasePath } from "../studio-router";
import { studioEntityPath } from "../../../src/studio-paths";
import { watchVisiblePage } from "./watch-visible-page";
import { Input, NativeSelect } from "@brains/app-ui-react";
import type { SharedRecord, SharedDetail } from "../../../src/record-sharing";
import type { SharedHit, SharedSearch } from "../../../src/shared-search";
import { ApiError } from "../api";
import { useStudioApi } from "../studio-api-context";
import { StudioStatus } from "../studio-status";
import { PrivateChat } from "./private-chat";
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
  grant: string;
  section?: number;
}
type Reading =
  | { records: (SharedRecord | SharedHit)[]; canChat?: boolean }
  | { record: SharedDetail }
  | { error: string };

/** Library's shelf of records shared with this reader, kept in no cache. */
export function SharedRecords(): ReactElement {
  return (
    <ShelfPage>
      <AccountSection
        id="shared-with-me"
        title="Shared with me"
        intro="Items shared with you individually, to read. Only you see this list."
      >
        <SharedContent />
      </AccountSection>
    </ShelfPage>
  );
}

/** No query cache, local storage, Markdown embeds or background prefetch. */
function SharedContent(): ReactElement {
  const [selected, select] = useState<Selection>();
  const [chat, setChat] = useState(false);
  return chat ? (
    <PrivateChat close={() => setChat(false)} />
  ) : (
    <ReadingPane
      key={JSON.stringify(selected)}
      selected={selected}
      select={select}
      openChat={() => setChat(true)}
    />
  );
}

function ReadingPane({
  selected,
  select,
  openChat,
}: {
  openChat: () => void;
  selected: Selection | undefined;
  select: (selection?: Selection) => void;
}): ReactElement {
  const api = useStudioApi();
  const [reading, setReading] = useState<Reading>();
  const [draft, setDraft] = useState("");
  const [mode, setMode] = useState<SharedSearch["mode"]>("keyword");
  const [search, setSearch] = useState<SharedSearch>();
  useEffect(() => {
    const owner = studioPrincipalId();
    let request: AbortController | undefined;
    let pending = false;
    const clear = (): void => {
      request?.abort();
      setDraft("");
      setSearch(undefined);
      setReading(undefined);
    };
    const sessionChanged = (): void => {
      clear();
      setReading({
        error: "Your session has changed. Reload Studio to continue.",
      });
    };
    const refresh = (): void => {
      if (document.hidden) {
        clear();
        return;
      }
      // Never resubmit a private query on a timer. Revalidate the original
      // hits against the current grant list, dropping revoked or edited items.
      const initial = !request;
      if (search && !initial && pending) return;
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      pending = true;
      const load = selected
        ? api.sharing.sharedRecord(selected.grant, signal, selected.section)
        : initial && search
          ? api.sharing.searchSharedRecords(search, signal)
          : api.sharing.sharedRecords(signal);
      void load
        .then((result) => {
          if (signal.aborted) return;
          if (!owner || result.userId !== owner) return sessionChanged();
          if (search && !initial && "records" in result) {
            const current = new Map(
              result.records.map((record) => [record.grantId, record.updated]),
            );
            setReading((previous) =>
              previous && "records" in previous
                ? {
                    records: previous.records.filter(
                      (hit) => current.get(hit.grantId) === hit.updated,
                    ),
                  }
                : previous,
            );
          } else setReading(result);
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          if (
            error instanceof ApiError &&
            (error.status === 401 || error.status === 403)
          )
            return sessionChanged();
          setReading({
            error: selected
              ? "This item is no longer available."
              : search?.mode === "semantic"
                ? "Search by meaning is unavailable. Try keywords."
                : search
                  ? "Could not search shared items."
                  : "Could not load items shared with you.",
          });
        })
        .finally(() => {
          if (!signal.aborted) pending = false;
        });
    };
    const stop = watchVisiblePage(refresh, clear);
    return (): void => {
      request?.abort();
      stop();
    };
  }, [api, selected, search]);
  return (
    <>
      {!selected && (
        <>
          <form
            role="search"
            aria-label="Shared with me"
            className={cx("", s.sharedSearch)}
            onSubmit={(event) => {
              event.preventDefault();
              const query = draft.trim();
              if (!query) return;
              setReading(undefined);
              setSearch({ query, mode });
            }}
          >
            <Input
              type="search"
              xstyle={[s.textInput, s.sharedQuery]}
              aria-label="Search shared items"
              placeholder="Search shared items"
              maxLength={200}
              autoComplete="off"
              value={draft}
              onChange={(event) => setDraft(event.currentTarget.value)}
            />
            <NativeSelect
              xstyle={s.textInput}
              aria-label="Search by"
              value={mode}
              onChange={(event) =>
                setMode(
                  event.currentTarget.value === "semantic"
                    ? "semantic"
                    : "keyword",
                )
              }
            >
              <option value="keyword">Keywords</option>
              <option value="semantic">Meaning</option>
            </NativeSelect>
            <AccountButton type="submit" disabled={!draft.trim()}>
              Search
            </AccountButton>
          </form>
          {reading && "records" in reading && reading.canChat && (
            <AccountButton onClick={openChat}>Private chat</AccountButton>
          )}
          {mode === "semantic" && (
            <p className={cx("", s.note)}>
              Search by meaning uses the brain’s embedding provider to compare
              your query with shared text.
            </p>
          )}
          {search && (
            <div className={cx("", s.inline)}>
              <span className={cx("", s.note)}>
                Results for “{search.query}”
              </span>
              <AccountButton
                onClick={() => {
                  setSearch(undefined);
                  setDraft("");
                  setReading(undefined);
                }}
              >
                Clear search
              </AccountButton>
            </div>
          )}
        </>
      )}
      {selected && (
        <AccountButton onClick={() => select()}>
          ← All shared items
        </AccountButton>
      )}
      {!reading ? (
        <StudioStatus tone="busy" placement="section">
          {selected ? "Loading shared item…" : "Loading shared items…"}
        </StudioStatus>
      ) : "error" in reading ? (
        <StudioStatus tone="error" placement="section">
          {reading.error}
        </StudioStatus>
      ) : "record" in reading ? (
        <RecordReader
          record={reading.record}
          access="Can read"
          filePath={(download) =>
            api.sharing.sharedFilePath(reading.record.grantId, download)
          }
          open={(section) =>
            select({
              grant: reading.record.grantId,
              ...(section !== undefined && { section }),
            })
          }
        />
      ) : reading.records.length === 0 ? (
        <StudioStatus placement="section">
          {search
            ? "No matching shared items."
            : "Nothing has been shared with you yet. An invitation sets up your account; an Admin shares items separately."}
        </StudioStatus>
      ) : (
        <AccountRows>
          {reading.records.map((record) => (
            <AccountRow
              key={record.grantId}
              name={record.title}
              detail={`${record.label} · ${record.edit ? "Your group’s: can edit" : "Can read"} · ${new Date(record.updated).toLocaleDateString()}${"snippet" in record && record.snippet ? ` — ${record.snippet}` : ""}`}
              action={
                <>
                  <AccountButton
                    onClick={() => select({ grant: record.grantId })}
                  >
                    Read
                  </AccountButton>
                  {record.edit && (
                    <AccountButton
                      onClick={() =>
                        record.edit &&
                        window.location.assign(
                          studioEntityPath(
                            getStudioRouterBasePath(),
                            record.edit.entityType,
                            record.edit.id,
                          ),
                        )
                      }
                    >
                      Edit
                    </AccountButton>
                  )}
                </>
              }
            />
          ))}
        </AccountRows>
      )}
    </>
  );
}
