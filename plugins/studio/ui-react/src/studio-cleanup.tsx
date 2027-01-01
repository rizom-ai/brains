/* @jsxImportSource react */
import { Button, ConfirmDialog, useAction } from "@brains/app-ui-react";
import { stepped } from "@brains/utils/state-machine";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
} from "react";
import {
  CLEANUP_PAGE_SIZE,
  type CleanupCopy,
  type CleanupPage,
  type CleanupUses,
} from "../../src/cleanup-contract";
import { studioDocumentsPath, studioEntityPath } from "../../src/studio-paths";
import { ApiError } from "./api";
import {
  cleanupConfirmationMachine,
  cleanupListingMachine,
  type CleanupConfirmation,
  type CleanupListing,
  type CleanupReview,
} from "./cleanup-machine";
import { useStudioApi } from "./studio-api-context";
import { accountClass as css } from "./studio-account.styles";
import { cleanupStyles as s } from "./studio-cleanup.styles";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { headStyles } from "./studio-page-head.styles";
import { StudioStatus } from "./studio-status";

const timestamp = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "medium",
});
const moment = (value: string | number): string =>
  timestamp.format(new Date(value));
type CleanupFile = CleanupCopy["older"];
const fileLabel = (file: CleanupFile): string =>
  `${file.title} · ${moment(file.created)}`;

/** Two renders can even share a second. Keep the same distinguishing name
 * from selection through results, without counting a shared replacement twice. */
function distinguishFiles(page: CleanupPage): CleanupPage {
  const ids = new Map<string, Set<string>>();
  for (const file of [
    ...page.copies.flatMap(({ older, newer }) => [older, newer]),
    ...page.protected.flatMap(({ file, newer }) =>
      newer ? [file, newer] : [file],
    ),
  ]) {
    const label = fileLabel(file);
    const matches = ids.get(label) ?? new Set<string>();
    matches.add(file.id);
    ids.set(label, matches);
  }
  const named = (file: CleanupFile): CleanupFile =>
    (ids.get(fileLabel(file))?.size ?? 0) > 1
      ? { ...file, title: `${file.title} (${file.id})` }
      : file;
  return {
    ...page,
    copies: page.copies.map(({ older, newer, ticket }) => ({
      ticket,
      older: named(older),
      newer: named(newer),
    })),
    protected: page.protected.map(({ file, newer, ...rest }) => ({
      ...rest,
      file: named(file),
      ...(newer && { newer: named(newer) }),
    })),
  };
}

const quantity = (n: number, one: string, many = one + "s"): string =>
  `${n} ${n === 1 ? one : many}`;
const detail = css("", s.detail);
type OpenReview = (
  value:
    | Exclude<CleanupReview, { kind: "retry" }>
    | { kind: "retry"; ticket: string },
  trigger: HTMLButtonElement,
) => void;

function Comparison({
  copy,
  basePath,
  replacing = false,
}: {
  copy: CleanupCopy;
  basePath: string;
  replacing?: boolean;
}): ReactElement {
  const olderLabel = replacing ? "Attached now" : "Older copy";
  const newerLabel = replacing ? "Use instead" : "Newer copy · kept";
  return (
    <div className={css("", s.pair)}>
      {[copy.older, copy.newer].map((file) => (
        <div key={file.id}>
          <strong>{file === copy.older ? olderLabel : newerLabel}</strong>
          <p className={detail}>
            {moment(file.created)}
            {file.pages ? ` · ${quantity(file.pages, "page")}` : ""}
          </p>
          <a
            href={studioDocumentsPath(basePath, file.id)}
            aria-label={`Open ${fileLabel(file)}, ${file === copy.older ? "older copy" : "newer copy kept"}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Open {file.title} ↗
          </a>
        </div>
      ))}
    </div>
  );
}

function Copies({
  copies,
  basePath,
  review,
}: {
  copies: CleanupCopy[];
  basePath: string;
  review: OpenReview;
}): ReactElement {
  const [picked, setPicked] = useState(new Set<string>());
  const [compare, setCompare] = useState<string>();
  const checked = copies.filter((c) => picked.has(c.ticket));
  const all = checked.length === copies.length;
  return (
    <section>
      <div className={css("", s.intro)}>
        <svg
          className={css("", s.icon)}
          viewBox="0 0 60 56"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        >
          <rect
            x="10"
            y="10"
            width="31"
            height="39"
            rx="3"
            transform="rotate(-17 25 30)"
          />
          <rect
            x="16"
            y="7"
            width="30"
            height="40"
            rx="3"
            fill="var(--console-bg)"
            transform="rotate(-7 31 27)"
          />
          <g transform="rotate(9 35 28)">
            <path d="M22 7h21l8 8v33H22z" fill="#dff16b" stroke="#282d20" />
            <path d="M43 7v9h8M28 23h16m-16 6h16m-16 6h10" stroke="#282d20" />
          </g>
        </svg>
        <div>
          <h2 className={css("", s.title)}>
            {quantity(copies.length, "older copy", "older copies")} you can
            remove
          </h2>
          <p className={detail}>
            A newer version of each file exists. We found no links to these
            copies in this brain.
          </p>
        </div>
      </div>
      <div className={css("", s.panel)}>
        <div className={css("", s.row, s.columns)}>
          <label className={css("", s.name)}>
            <input
              className={css("", s.check)}
              type="checkbox"
              checked={all}
              ref={(box) => {
                if (box) box.indeterminate = !all && !!checked.length;
              }}
              onChange={() =>
                setPicked(new Set(all ? [] : copies.map((c) => c.ticket)))
              }
            />
            Select all on this page
          </label>
          <span className={css("", s.wide)}>Older copy</span>
          <span className={css("", s.wide)}>Newer copy · kept</span>
        </div>
        {copies.map((copy) => {
          const { older, newer, ticket } = copy;
          const pickedHere = picked.has(ticket);
          const show = compare === ticket;
          const label = fileLabel(older);
          return (
            <Fragment key={ticket}>
              <div className={css("", s.row, pickedHere && s.selected)}>
                <label className={css("", s.name)}>
                  <input
                    type="checkbox"
                    className={css("", s.check)}
                    checked={pickedHere}
                    aria-label={`Select ${label}`}
                    onChange={() => {
                      const next = new Set(picked);
                      if (pickedHere) next.delete(ticket);
                      else next.add(ticket);
                      setPicked(next);
                    }}
                  />
                  <span>
                    <strong>{older.title}</strong>
                    <br />
                    <small className={detail}>{older.format}</small>
                  </span>
                </label>
                <span className={css("", s.date)}>
                  <span className={css("", s.narrow)}>Older: </span>
                  {moment(older.created)}
                </span>
                <span className={css("", s.date, s.keep)}>
                  ✓ <span className={css("", s.narrow)}>Keep: </span>
                  {moment(newer.created)}
                </span>
                <div className={css("", s.compare)}>
                  <Button
                    variant="ghost"
                    aria-expanded={show}
                    aria-label={`${show ? "Close comparison for" : "Compare"} ${label}`}
                    onClick={() => setCompare(show ? undefined : ticket)}
                  >
                    {show ? "Close" : "Compare"}
                  </Button>
                </div>
              </div>
              {show && <Comparison copy={copy} basePath={basePath} />}
            </Fragment>
          );
        })}
        <div className={css("", s.bar)}>
          <div>
            <strong aria-live="polite">
              {checked.length
                ? `${checked.length} of ${copies.length} selected`
                : "Select the older copies to remove"}
            </strong>
            <div className={detail}>
              Links outside this brain can’t be checked.
            </div>
          </div>
          <Button
            disabled={!checked.length}
            onClick={(event) =>
              review(
                {
                  kind: "copies",
                  items: checked.map(({ ticket, older }) => ({
                    ticket,
                    label: fileLabel(older),
                  })),
                },
                event.currentTarget,
              )
            }
          >
            Review removal →
          </Button>
        </div>
      </div>
    </section>
  );
}

interface UseActions {
  basePath: string;
  review: OpenReview;
  append: (ticket: string, more: CleanupUses) => void;
  refresh: () => void;
}

function FileUses({
  group: { file, newer, uses, moreTicket },
  basePath,
  review,
  append,
  refresh,
}: UseActions & { group: CleanupUses }): ReactElement {
  const api = useStudioApi();
  const loading = useAction<string, "stale" | "failed">();
  const request = useRef<AbortController | null>(null);
  const list = useRef<HTMLUListElement>(null);
  const focusNext = useRef<number | null>(null);
  useEffect(() => (): void => request.current?.abort(), []);
  useEffect(() => {
    if (focusNext.current !== null) {
      list.current?.querySelectorAll("a")[focusNext.current]?.focus();
      focusNext.current = null;
    }
  }, [uses.length]);
  async function load(trigger: HTMLButtonElement): Promise<void> {
    if (!moreTicket) return;
    await loading.run(
      async ({ current }) => {
        const controller = new AbortController();
        request.current = controller;
        const next = await api.cleanup.moreCleanupUses(
          moreTicket,
          controller.signal,
        );
        if (!current()) return;
        if (next.uses.length && document.activeElement === trigger)
          focusNext.current = uses.length;
        append(moreTicket, next);
      },
      {
        failed: (error) =>
          error instanceof ApiError && error.status === 409
            ? "stale"
            : "failed",
      },
    );
  }
  return (
    <div className={css("", s.item)}>
      <strong>{fileLabel(file)}</strong>
      {uses.length ? (
        <ul ref={list} className={css("", s.uses)}>
          {uses.map((entry) => {
            const ticket = entry.replaceTicket;
            const draft =
              entry.title === entry.id
                ? entry.id
                : `${entry.title} (${entry.id})`;
            return (
              <li
                key={JSON.stringify([entry.entityType, entry.id])}
                className={css("", s.partHead)}
              >
                <span>
                  <a
                    href={studioEntityPath(
                      basePath,
                      entry.entityType,
                      entry.id,
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {entry.title} ↗
                  </a>{" "}
                  ·{" "}
                  {ticket
                    ? "Social post draft"
                    : entry.entityType.replaceAll("-", " ")}
                </span>
                {ticket && newer && (
                  <Button
                    variant="outline"
                    aria-label={`Use newer copy for ${draft}, ${fileLabel(file)}`}
                    onClick={(event) =>
                      review(
                        {
                          kind: "replace",
                          draft,
                          copy: { ticket, older: file, newer },
                        },
                        event.currentTarget,
                      )
                    }
                  >
                    Use newer copy…
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className={detail}>
          A reference was found, but its details aren’t available here.
        </p>
      )}
      {moreTicket && (
        <div className={css("", s.moreUses)}>
          <Button
            variant="outline"
            aria-label={
              loading.failure === "stale"
                ? "Refresh cleanup"
                : `Show more uses of ${fileLabel(file)}`
            }
            aria-disabled={loading.running}
            aria-busy={loading.running}
            onClick={
              loading.failure === "stale"
                ? refresh
                : (event): void => void load(event.currentTarget)
            }
          >
            {loading.failure === "stale"
              ? "Refresh cleanup"
              : loading.running
                ? "Loading uses…"
                : "Show more uses"}
          </Button>
          {loading.failure === "failed" && (
            <StudioStatus inline tone="error">
              Couldn’t check more uses. Try again.
            </StudioStatus>
          )}
          {loading.failure === "stale" && (
            <StudioStatus inline tone="error">
              This review is out of date.
            </StudioStatus>
          )}
        </div>
      )}
    </div>
  );
}

function OtherTasks({
  page,
  review,
  ...actions
}: UseActions & { page: CleanupPage }): ReactElement {
  const [attempts, showAttempts] = useState(false);
  const [protectedFiles, showProtected] = useState(false);
  return (
    <>
      {page.attempts.length > 0 && (
        <section className={css("", s.part)}>
          <div className={css("", s.partHead)}>
            <div>
              <h2 className={css("", s.summary)}>
                {quantity(page.attempts.length, "failed attempt")}
              </h2>
              <p className={detail}>
                Nothing was created. You can remove the empty entries now.
              </p>
            </div>
            <Button
              variant="outline"
              aria-expanded={attempts}
              onClick={() => showAttempts(!attempts)}
            >
              {attempts ? "Hide attempts" : "Review attempts"}
            </Button>
          </div>
          {attempts && (
            <>
              <p className={detail}>
                Unused, unchanged entries are eligible for automatic removal 30
                days after failure. If the original request isn’t available,
                start again where you made it.
              </p>
              {page.attempts.map((a) => {
                const label = `${a.title} · ${a.type} · ${moment(a.failedAt)}`;
                return (
                  <div key={a.ticket} className={css("", s.item, s.partHead)}>
                    <div>
                      <strong>{a.title}</strong>
                      <p className={detail}>
                        {a.type} · Failed {moment(a.failedAt)}
                      </p>
                    </div>
                    {a.retryable && (
                      <Button
                        variant="outline"
                        aria-label={`Retry ${label}`}
                        onClick={(event) =>
                          review(
                            { kind: "retry", ticket: a.ticket },
                            event.currentTarget,
                          )
                        }
                      >
                        Retry
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      aria-label={`Remove entry ${label}`}
                      onClick={(event) =>
                        review(
                          {
                            kind: "attempt",
                            items: [{ ticket: a.ticket, label }],
                          },
                          event.currentTarget,
                        )
                      }
                    >
                      Remove entry
                    </Button>
                  </div>
                );
              })}
            </>
          )}
        </section>
      )}
      {page.protected.length > 0 && (
        <section className={css("", s.part)}>
          <div className={css("", s.partHead)}>
            <div>
              <h2 className={css("", s.summary)}>
                {quantity(page.protected.length, "older file")} still in use
              </h2>
              <p className={detail}>
                {page.protected.some(({ newer }) => newer)
                  ? "Review a newer attachment for a draft without removing either file."
                  : "We keep files that other entries or conversations may still refer to."}
              </p>
            </div>
            <Button
              variant="outline"
              aria-expanded={protectedFiles}
              onClick={() => showProtected(!protectedFiles)}
            >
              {protectedFiles ? "Hide uses" : "See where used"}
            </Button>
          </div>
          {protectedFiles &&
            page.protected.map((group) => (
              <FileUses
                key={group.file.id}
                group={group}
                review={review}
                {...actions}
              />
            ))}
        </section>
      )}
    </>
  );
}

const CLOSED: CleanupConfirmation = { kind: "closed" };

export default function StudioCleanup({
  basePath,
}: {
  basePath: string;
}): ReactElement {
  const api = useStudioApi();
  const [offset, setOffset] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [listing, setListing] = useState<CleanupListing>({ kind: "loading" });
  const list = useCallback(
    (
      step: Parameters<typeof cleanupListingMachine.next>[1],
      next: CleanupListing,
    ): void =>
      setListing((now) => stepped(cleanupListingMachine, now, step, next)),
    [],
  );
  // The first editable draft (and its comparison file) may appear on a later page.
  const page = useMemo(
    () =>
      listing.kind === "read" ? distinguishFiles(listing.page) : undefined,
    [listing],
  );
  function append(ticket: string, next: CleanupUses): void {
    setListing((now) =>
      now.kind === "read"
        ? stepped(cleanupListingMachine, now, "extend", {
            kind: "read",
            page: {
              ...now.page,
              protected: now.page.protected.map((group) =>
                group.moreTicket === ticket && group.file.id === next.file.id
                  ? {
                      ...group,
                      newer: group.newer ?? next.newer,
                      uses: [...group.uses, ...next.uses],
                      moreTicket: next.moreTicket,
                    }
                  : group,
              ),
            },
          })
        : now,
    );
  }
  const [confirmation, setConfirmation] = useState<CleanupConfirmation>(CLOSED);
  const move = useCallback(
    (
      step: Parameters<typeof cleanupConfirmationMachine.next>[1],
      next: CleanupConfirmation,
    ): void =>
      setConfirmation((now) =>
        stepped(cleanupConfirmationMachine, now, step, next),
      ),
    [],
  );
  const isOpen = confirmation.kind !== "closed";
  const review =
    confirmation.kind === "asking" || confirmation.kind === "doing"
      ? confirmation.review
      : undefined;
  const busy = confirmation.kind === "doing";
  const returnFocus = useRef<HTMLButtonElement | null>(null);
  const openReview: OpenReview = (value, trigger) => {
    if (isOpen) return;
    returnFocus.current = trigger;
    if (value.kind === "retry")
      move("check", { kind: "checking", ticket: value.ticket });
    else move("ask", { kind: "asking", review: value });
  };
  const [results, setResults] = useState<string[]>([]);
  const result = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    list("load", { kind: "loading" });
    void api.cleanup.cleanupPage(offset, controller.signal).then(
      (value) => {
        if (!controller.signal.aborted)
          list("read", { kind: "read", page: value });
      },
      () => {
        if (!controller.signal.aborted) list("fail", { kind: "failed" });
      },
    );
    return (): void => controller.abort();
  }, [api, offset, refresh, list]);
  useEffect(() => {
    if (!isOpen) {
      returnFocus.current?.focus();
      returnFocus.current = null;
    }
  }, [isOpen]);
  useEffect(() => {
    if (results.length) result.current?.focus();
  }, [results]);
  const reload = useCallback(
    (start: number): void => {
      list("load", { kind: "loading" });
      setOffset(start);
      setRefresh((x) => x + 1);
    },
    [list],
  );
  const checked =
    confirmation.kind === "checking" ? confirmation.ticket : undefined;
  useEffect(() => {
    if (checked === undefined) return;
    // A cancelled preview must not reopen over a later review, even for the same ticket.
    let cancelled = false;
    void api.cleanup.reviewCleanupRetry(checked).then(
      (details) => {
        if (!cancelled)
          move("ask", {
            kind: "asking",
            review: { kind: "retry", ticket: checked, ...details },
          });
      },
      () => {
        if (cancelled) return;
        move("close", CLOSED);
        setResults([
          "This attempt can’t be retried. Check the original notes.",
        ]);
        reload(0);
      },
    );
    return (): void => {
      cancelled = true;
    };
  }, [api, checked, move, reload]);
  /** Do what was agreed to, say how it went, and list what is left. */
  async function carryOut(agreed: CleanupReview): Promise<void> {
    if (confirmation.kind !== "asking") return;
    move("confirm", { kind: "doing", review: agreed });
    setResults(await outcomeOf(agreed));
    move("close", CLOSED);
    reload(0);
  }
  async function outcomeOf(agreed: CleanupReview): Promise<string[]> {
    if (agreed.kind === "retry") {
      try {
        await api.cleanup.retryCleanup(agreed.ticket);
        return ["Retry queued. The refined note is not ready yet."];
      } catch {
        // A lost confirmation response may mean a paid retry is already queued. Never resend it automatically.
        return [
          "Couldn’t confirm whether the retry started. Check before trying again.",
        ];
      }
    }
    if (agreed.kind === "replace") {
      try {
        await api.cleanup.replaceCleanupAttachment(agreed.copy.ticket);
        return [
          `Updated ${agreed.draft} to use ${fileLabel(agreed.copy.newer)}. Both files were kept.`,
        ];
      } catch (error) {
        return [
          error instanceof ApiError && error.status === 409
            ? "The draft or files changed, or access expired. Review them again."
            : "Couldn’t confirm the update. Check the draft before trying again.",
        ];
      }
    }
    try {
      const response = await api.cleanup.removeCleanup(
        agreed.items.map((item) => item.ticket),
      );
      return agreed.items.map(({ ticket, label }) => {
        const item = response.find((r) => r.ticket === ticket);
        if (item?.status === "removed") return `Removed: ${label}`;
        if (item?.status !== "kept") return `Couldn’t verify removal: ${label}`;
        const reason =
          item.reason === "used"
            ? "a link was found"
            : item.reason === "permission"
              ? "you no longer have permission"
              : "the file or its eligibility changed";
        return `Kept — ${reason}: ${label}`;
      });
    } catch {
      // A failed response can follow a partial commit. Refresh rather than guessing which files were removed.
      return [
        "We couldn’t confirm removal. Check the refreshed list before trying again.",
      ];
    }
  }
  return (
    <div className={css("", s.page, headStyles.inset)}>
      <StudioPageHead
        model={{
          access: studioAccessRequirement("admin"),
          title: "Cleanup",
          totals: [],
        }}
      />
      {results.length > 0 && (
        <div
          className={css("", s.outcome)}
          tabIndex={-1}
          ref={result}
          role="status"
        >
          <strong>Cleanup results</strong>
          <ul className={css("", s.list)}>
            {results.map((message, i) => (
              <li key={i}>{message}</li>
            ))}
          </ul>
          <Button variant="ghost" onClick={() => setResults([])}>
            Dismiss
          </Button>
        </div>
      )}
      {listing.kind === "failed" ? (
        <StudioStatus
          tone="error"
          placement="section"
          retryLabel="Check again"
          onRetry={() => reload(0)}
        >
          Could not check every file.
        </StudioStatus>
      ) : !page ? (
        <StudioStatus tone="busy" placement="section">
          Checking files and links…
        </StudioStatus>
      ) : (
        <>
          {page.copies.length ? (
            <Copies
              copies={page.copies}
              basePath={basePath}
              review={openReview}
            />
          ) : (
            !page.attempts.length && (
              <div className={css("", s.intro)}>
                <h2 className={css("", s.title)}>
                  {offset || page.more
                    ? "No items to remove on this page"
                    : page.protected.some(
                          (item) => item.newer ?? item.moreTicket,
                        )
                      ? "No files to remove"
                      : "Nothing to clean up"}
                </h2>
              </div>
            )
          )}
          <OtherTasks
            page={page}
            basePath={basePath}
            review={openReview}
            append={append}
            refresh={() => reload(offset)}
          />
          {(offset > 0 || page.more) && (
            <nav aria-label="Cleanup pages" className={css("", s.bar)}>
              <Button
                variant="outline"
                disabled={!offset}
                onClick={() => reload(offset - CLEANUP_PAGE_SIZE)}
              >
                Previous
              </Button>
              Page {offset / CLEANUP_PAGE_SIZE + 1}
              <Button
                variant="outline"
                disabled={!page.more}
                onClick={() => reload(offset + CLEANUP_PAGE_SIZE)}
              >
                Next
              </Button>
            </nav>
          )}
          <details className={css("", s.help)}>
            <summary>How cleanup works</summary>
            <p>
              We only offer older generated copies and verified empty attempts.
              We check links again before removal. Uploads, saved history and
              submitted work stay out of this list. Under See where used, you
              can review a newer attachment for a social post draft. Updating a
              draft keeps both files and never changes a published post.
            </p>
          </details>
        </>
      )}
      {(checked !== undefined || review?.kind === "retry") && (
        <ConfirmDialog
          mark="↻"
          title="Retry this refinement?"
          titleId="cleanup-retry"
          pending={busy}
          cancelLabel="Cancel"
          confirmLabel={review ? "Queue retry" : null}
          onCancel={() => move("close", CLOSED)}
          onConfirm={() => {
            if (review) void carryOut(review);
          }}
        >
          <div aria-live="polite">
            {review?.kind === "retry" ? (
              <>
                <p>{review.summary}</p>
                <div className={css("", s.list)}>
                  {review.preview.split("\n").map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
                <p>This uses the current notes and may incur AI charges.</p>
              </>
            ) : (
              <p>Checking the original request…</p>
            )}
          </div>
        </ConfirmDialog>
      )}
      {review?.kind === "replace" && (
        <ConfirmDialog
          mark="↻"
          title="Update draft attachment?"
          titleId="cleanup-replace"
          pending={busy}
          cancelLabel="Cancel"
          confirmLabel="Update draft"
          onCancel={() => move("close", CLOSED)}
          onConfirm={() => void carryOut(review)}
        >
          <p>
            Use the newer copy in <strong>{review.draft}</strong>?
          </p>
          <Comparison copy={review.copy} basePath={basePath} replacing />
          <p className={detail}>
            Both files stay. Only this draft’s attachment changes. Nothing is
            published.
          </p>
        </ConfirmDialog>
      )}
      {review && review.kind !== "retry" && review.kind !== "replace" && (
        <ConfirmDialog
          mark="!"
          titleId="cleanup-confirmation"
          title={
            review.kind === "attempt"
              ? "Remove this empty entry?"
              : `Remove ${quantity(review.items.length, "older file")}?`
          }
          cancelLabel="Cancel"
          confirmLabel={
            review.kind === "attempt"
              ? "Remove entry"
              : `Remove ${quantity(review.items.length, "file")}`
          }
          confirmVariant="danger"
          pending={busy}
          onCancel={() => move("close", CLOSED)}
          onConfirm={() => void carryOut(review)}
        >
          <p>
            {review.kind === "attempt"
              ? "Only the empty entry will be removed. Your source material stays."
              : "Only these older copies will be removed. The newer files and source documents stay."}
          </p>
          <ul className={css("", s.list)}>
            {review.items.map((item) => (
              <li key={item.ticket}>{item.label}</li>
            ))}
          </ul>
          <p>
            We’ll check again and keep anything that changed or is now in use.
          </p>
          <p>
            Links shared outside this brain may stop working.{" "}
            <strong>You can’t undo this.</strong>
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
