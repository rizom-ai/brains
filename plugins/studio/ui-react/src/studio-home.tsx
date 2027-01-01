/** @jsxImportSource react */
import { Button, NativeSelect } from "@brains/app-ui-react";
import type { AuthAccountRole } from "@brains/contracts";
import type { ChatSession } from "@brains/contracts/chat";
import { useAppFetch } from "@brains/app-ui-react";
import type * as stylex from "@stylexjs/stylex";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
} from "react";
import { STUDIO_CHAT_ROUTE_PATH } from "../../src/chat-workspace";
import { draftKey, unfinishedWork, type DraftLocation } from "./draft-store";
import {
  studioCreatePath,
  studioCollectionPath,
  studioEntityPath,
} from "../../src/studio-paths";
import { ApiError, type EntityDetail, type EntityTypeInfo } from "./api";
import { studioKeys } from "./queries";
import { getStudioRouterBasePath } from "./studio-router";
import type { StudioHome, StudioHomeAttention } from "../../src/home-contract";
import { isPlainLinkClick } from "./link-click";
import { useStudioApi } from "./studio-api-context";
import { homeStyles as styles } from "./studio-home.styles";
import {
  homeDate,
  homeSentence,
  noteAudiences,
  noteFromText,
} from "./studio-home-model";
import { editorClassName } from "./studio-editor.styles";
import { StudioStatus } from "./studio-status";
import { StudioPhoneIcon } from "./studio-phone-icon";
import { usePhoneLayout } from "./use-phone-layout";
import { startsInForm } from "./new-entry";
import { useNoteDrafts } from "./studio-note-drafts";
import {
  entityTitle,
  errorMessage,
  formatUpdated,
  studioPrincipalId,
  studioShortcut,
} from "./ui-utils";

/** How often Home asks again while it stays open. */
const HOME_REFRESH_MS = 15_000;
/** Conversations Continue brings back. */
const CONVERSATION_LIMIT = 2;

export interface StudioHomeProps {
  role: AuthAccountRole;
  types?: readonly EntityTypeInfo[];
  /** They may not make a note public. */
  noPublicNotes?: boolean | undefined;
  /** Opens a Studio path in place. */
  onNavigate: (href: string) => void;
  /** Opens Chat with the text ready to send. */
  onAsk: (text: string) => void;
  /** The Chat API, when this brain has Chat; Continue lists its conversations. */
  chatApiPath?: string | undefined;
}

/** A link that opens in place on a plain click, like every Studio link. */
function HomeLink(props: {
  href: string;
  onNavigate: (href: string) => void;
  className: string;
  children: ReactElement | (ReactElement | string)[] | string;
}): ReactElement {
  return (
    <a
      href={props.href}
      className={props.className}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        if (!isPlainLinkClick(event)) return;
        event.preventDefault();
        props.onNavigate(props.href);
      }}
    >
      {props.children}
    </a>
  );
}

function cx(...styles: stylex.StyleXStyles[]): string {
  return editorClassName("", ...styles).trim();
}

const dotStyle: Record<StudioHomeAttention["severity"], stylex.StyleXStyles> = {
  error: styles.dotError,
  warn: styles.dotWarn,
  info: styles.dotInfo,
};

const statusStyle: Record<StudioHome["status"]["tone"], stylex.StyleXStyles> = {
  good: styles.statusGood,
  warn: styles.statusWarn,
  error: styles.statusError,
};

function NeedsYou(props: {
  items: StudioHome["needsYou"];
  count: number;
  onNavigate: (href: string) => void;
}): ReactElement {
  const phone = usePhoneLayout();
  return (
    <section aria-labelledby="home-needs-you">
      <h2 id="home-needs-you" className={cx(styles.bandHead)}>
        Needs you
        {props.count > 0 && (
          <span className={cx(styles.bandCount)}>{props.count}</span>
        )}
      </h2>
      {props.items.length === 0 ? (
        <p className={cx(styles.allClear)}>Nothing is waiting on you.</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {props.items.map((item) => (
            <li
              key={item.id}
              data-home-attention={item.severity}
              className={cx(styles.attention)}
            >
              <span
                aria-hidden="true"
                className={cx(styles.dot, dotStyle[item.severity])}
              />
              <div className={cx(styles.attentionText)}>
                <p className={cx(styles.attentionTitle)}>{item.title}</p>
                {item.detail && (
                  <p className={cx(styles.attentionDetail)}>{item.detail}</p>
                )}
              </div>
              {item.action && (
                <span className={cx(styles.attentionAction)}>
                  {phone ? (
                    <HomeLink
                      href={item.action.href}
                      onNavigate={props.onNavigate}
                      className={cx(styles.rowLink)}
                    >
                      <span className={cx(styles.actionLabel)}>
                        {item.action.label}: {item.title}
                      </span>
                      <StudioPhoneIcon name="next" size={16} />
                    </HomeLink>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        if (item.action) props.onNavigate(item.action.href);
                      }}
                    >
                      {item.action.label}
                    </Button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Recovery is browser-only. Recheck the saved entry before showing its
 * title; opening a link still goes through normal Restore and review. */
function Unfinished(
  props: Pick<StudioHomeProps, "types" | "onNavigate"> & { owner: string },
): ReactElement | null {
  const api = useStudioApi();
  const { owner, types } = props;
  const [items, setItems] = useState<
    (DraftLocation & { title: string; href: string })[]
  >([]);
  useEffect(() => {
    if (!types) return;
    let revision = 0;
    const refresh = async (): Promise<void> => {
      const request = ++revision;
      let locations: DraftLocation[];
      try {
        locations = unfinishedWork(window.localStorage, owner, Date.now());
      } catch {
        setItems([]);
        return;
      }
      const base = getStudioRouterBasePath();
      const candidates = locations
        .flatMap((location) => {
          const type = types.find((t) => t.entityType === location.entityType);
          const access = type?.capabilities;
          return type &&
            access?.canRead &&
            (location.id ? access.canUpdate : startsInForm(type))
            ? [{ location, type }]
            : [];
        })
        .slice(0, 16);
      const rows: typeof items = [];
      for (
        let index = 0;
        index < candidates.length && rows.length < 4;
        index += 4
      ) {
        const batch = await Promise.all(
          candidates.slice(index, index + 4).map(async ({ location, type }) => {
            const { entityType, id } = location;
            if (!id)
              return {
                ...location,
                title: `New ${type.singularLabel}`,
                href: studioCreatePath(base, entityType),
              };
            let entry: EntityDetail;
            try {
              entry = await api.fetchEntity(entityType, id, owner);
            } catch {
              // Never reveal a local title if read access can't be confirmed.
              // Leave the recovery copy untouched for the next visit.
              return null;
            }
            if (
              entry.id !== id ||
              entry.entityType !== entityType ||
              entry.frozen ||
              entry.superseded
            )
              return null;
            return {
              ...location,
              title: entityTitle(entry),
              href: studioEntityPath(base, entityType, id),
            };
          }),
        );
        if (request !== revision || owner !== studioPrincipalId()) return;
        rows.push(...batch.filter((row) => row !== null));
        setItems(rows.slice(0, 4));
      }
      if (!candidates.length && request === revision) setItems([]);
    };
    const changed = (event: StorageEvent): void => {
      if (!event.key || event.key.startsWith(draftKey(owner, "")))
        void refresh();
    };
    void refresh();
    window.addEventListener("storage", changed);
    window.addEventListener("focus", refresh);
    window.addEventListener("studio:recheck-access", refresh);
    return (): void => {
      revision++;
      window.removeEventListener("storage", changed);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("studio:recheck-access", refresh);
    };
  }, [api, owner, types]);
  if (!items.length) return null;
  return (
    <section aria-labelledby="home-unfinished" style={{ marginBottom: 28 }}>
      <h2 id="home-unfinished" className={cx(styles.bandHead)}>
        Resume unfinished work
      </h2>
      {items.map((item) => (
        <HomeLink
          key={item.href}
          href={item.href}
          onNavigate={props.onNavigate}
          className={cx(styles.card)}
        >
          <span className={cx(styles.cardMeta)}>
            <span className={cx(styles.draftBadge)}>Unsaved</span>
            {`This browser, ${formatUpdated(new Date(item.savedAt).toISOString())}`}
          </span>
          <p className={cx(styles.cardTitle)}>{item.title}</p>
        </HomeLink>
      ))}
    </section>
  );
}

function Continue(props: {
  drafts: StudioHome["drafts"];
  conversations: readonly ChatSession[];
  unavailable: boolean;
  onNavigate: (href: string) => void;
}): ReactElement | null {
  if (
    !props.unavailable &&
    props.drafts.length === 0 &&
    props.conversations.length === 0
  )
    return null;
  return (
    <section aria-labelledby="home-continue">
      <h2 id="home-continue" className={cx(styles.bandHead)}>
        Continue
      </h2>
      {props.drafts.map((draft) => (
        <HomeLink
          key={`${draft.entityType}/${draft.id}`}
          href={draft.href}
          onNavigate={props.onNavigate}
          className={cx(styles.card)}
        >
          <span className={cx(styles.cardMeta)}>
            <span className={cx(styles.draftBadge)}>Draft</span>
            {`${draft.typeLabel}, edited ${formatUpdated(draft.updated)}`}
          </span>
          <p className={cx(styles.cardTitle)}>{draft.title}</p>
        </HomeLink>
      ))}
      {props.unavailable && (
        <StudioStatus>
          {props.conversations.length
            ? "Showing earlier conversations. "
            : "Conversations unavailable. "}
          Trying again shortly.
        </StudioStatus>
      )}
      {props.conversations.map((session) => (
        <HomeLink
          key={session.id}
          href={`${STUDIO_CHAT_ROUTE_PATH}?session=${encodeURIComponent(session.id)}`}
          onNavigate={props.onNavigate}
          className={cx(styles.card)}
        >
          <span className={cx(styles.cardMeta)}>
            {`Conversation, ${formatUpdated(session.lastActiveAt)}`}
          </span>
          <p className={cx(styles.cardTitle)}>{session.title}</p>
        </HomeLink>
      ))}
    </section>
  );
}

function RecentlyPublished(props: {
  published: StudioHome["published"];
  onNavigate: (href: string) => void;
}): ReactElement | null {
  if (props.published.length === 0) return null;
  return (
    <section aria-labelledby="home-published">
      <h2 id="home-published" className={cx(styles.bandHead)}>
        Recently published
      </h2>
      {props.published.map((entry) => (
        <HomeLink
          key={`${entry.entityType}/${entry.id}`}
          href={entry.href}
          onNavigate={props.onNavigate}
          className={cx(styles.published)}
        >
          <span className={cx(styles.publishedTitle)}>{entry.title}</span>
          <time
            dateTime={entry.publishedAt}
            className={cx(styles.publishedDate)}
          >
            {new Date(entry.publishedAt).toLocaleDateString(undefined, {
              day: "numeric",
              month: "short",
            })}
          </time>
        </HomeLink>
      ))}
    </section>
  );
}

/** The capture box: a note saved without choosing a type, or a question for Chat. */
function Composer(props: {
  role: StudioHomeProps["role"];
  noPublicNotes: StudioHomeProps["noPublicNotes"];
  onAsk: (text: string) => void;
  onNavigate: (href: string) => void;
  canAsk: boolean;
  empty: boolean;
}): ReactElement {
  const api = useStudioApi();
  const notes = useNoteDrafts();
  const input = useRef<HTMLTextAreaElement>(null);
  const audienceId = useId();
  const draftNoticeId = useId();
  const syncNotice = props.canAsk
    ? "Ask in Chat can sync a copy to your account before you send it."
    : undefined;
  const draft = useSyncExternalStore(
    notes.subscribe,
    notes.readHome,
    notes.readHome,
  );
  const { text } = draft;
  const audiences = noteAudiences(props.role, props.noPublicNotes);
  const visibility = audiences.find(
    ({ value }) => value === draft.visibility,
  )?.value;
  const canRestrict = audiences.some(({ value }) => value === "restricted");
  const receipt = useSyncExternalStore(
    notes.subscribe,
    notes.readHomeSave,
    notes.readHomeSave,
  );
  const saving = receipt?.kind === "saving";
  const client = useQueryClient();
  const save = useMutation({
    retry: false,
    mutationFn: async (submitted: typeof draft) => {
      const note = noteFromText(submitted.text);
      if (!note) throw new Error("Write a few words to save a note.");
      const result: unknown = await api.createEntity({
        entityType: "note",
        idPath: [note.slug],
        frontmatter: { visibility: submitted.visibility },
        body: note.body,
      });
      if (
        !result ||
        typeof result !== "object" ||
        !("entityId" in result) ||
        typeof result.entityId !== "string" ||
        !result.entityId
      )
        throw new Error("Could not confirm the save.");
      return { title: note.title, entityId: result.entityId };
    },
    onSuccess: (saved, submitted) => {
      notes.finishHomeSave(submitted, { kind: "saved", ...saved });
      void client.invalidateQueries({ queryKey: studioKeys.entities("note") });
      void client.invalidateQueries({ queryKey: studioKeys.navigation() });
    },
    onError: (error, submitted) => {
      const note = noteFromText(submitted.text);
      const checkNotes =
        Boolean(note) &&
        (!(error instanceof ApiError) ||
          error.status >= 500 ||
          error.status === 409);
      notes.finishHomeSave(submitted, {
        kind: "error",
        checkNotes,
        message: note
          ? `“${note.title}”: ${errorMessage(error)}`
          : errorMessage(error),
      });
    },
  });
  const trimmed = text.trim();
  const ask = (): void => {
    if (!trimmed || !props.canAsk) return;
    props.onAsk(trimmed);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>): void => {
    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      ask();
    }
  };
  const phone = usePhoneLayout();
  const prompt = props.canAsk
    ? "Write something down, or ask your brain"
    : "Write something down";
  return (
    <div data-home-composer="" className={cx(styles.composer)}>
      <textarea
        ref={input}
        aria-label={prompt}
        aria-description={text ? undefined : syncNotice}
        aria-describedby={text ? draftNoticeId : undefined}
        rows={2}
        value={text}
        placeholder={
          phone
            ? props.canAsk
              ? "Write a note or ask your brain…"
              : "Write a note…"
            : `${prompt}…`
        }
        className={cx(styles.composerInput)}
        onChange={(event) => notes.updateHome({ text: event.target.value })}
        onKeyDown={onKeyDown}
      />
      {trimmed && visibility && (
        <p
          id={audienceId}
          className={cx(styles.composerNote)}
          aria-live="polite"
        >
          {visibility === "public"
            ? "Everyone can read this note once you save it."
            : visibility === "restricted"
              ? "Only admins can read this note."
              : "Trusted members and admins can read this note."}
          {visibility === "public" &&
            canRestrict &&
            " Choose Restricted for admins only."}
        </p>
      )}
      <div className={cx(styles.composerBar)}>
        {audiences.length > 0 && (
          <>
            <span className={cx(styles.audienceField)}>
              {phone && (
                <span aria-hidden="true" className={cx(styles.audienceValue)}>
                  {visibility ?? "Audience"}
                  <StudioPhoneIcon name="down" size={12} />
                </span>
              )}
              <NativeSelect
                aria-label="Who can read this note"
                xstyle={styles.audience}
                value={visibility ?? ""}
                disabled={saving}
                onChange={(event) =>
                  notes.updateHome({ visibility: event.currentTarget.value })
                }
              >
                {!visibility && (
                  <option value="" disabled>
                    Choose who can read
                  </option>
                )}
                {audiences.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </NativeSelect>
            </span>
            <Button
              xstyle={phone && styles.captureAction}
              type="button"
              variant={trimmed ? "default" : "secondary"}
              size="sm"
              disabled={!trimmed || saving || !visibility}
              aria-describedby={trimmed && visibility ? audienceId : undefined}
              onClick={() => {
                const submitted = notes.beginHomeSave();
                if (submitted) save.mutate(submitted);
              }}
            >
              {saving
                ? "Saving…"
                : visibility
                  ? `Save ${visibility} note`
                  : "Save note"}
            </Button>
          </>
        )}
        {props.canAsk && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={!trimmed}
            xstyle={phone && styles.captureAction}
            aria-keyshortcuts="Control+Enter Meta+Enter"
            aria-describedby={trimmed ? draftNoticeId : undefined}
            title="Open in Chat to review before sending"
            onClick={ask}
          >
            Ask in Chat
          </Button>
        )}
        {props.canAsk && (
          <span className={cx(styles.composerHint)}>
            {studioShortcut("Enter")} opens Chat
          </span>
        )}
      </div>
      {text && (
        <p id={draftNoticeId} className={cx(styles.composerNote)}>
          This draft stays in this tab until you reload or close it.
          {trimmed && syncNotice && ` ${syncNotice}`}
        </p>
      )}
      {receipt && receipt.kind !== "saving" && (
        <p
          role={receipt.kind === "error" ? "alert" : "status"}
          className={cx(styles.composerNote)}
        >
          {receipt.kind === "saved" ? (
            <>
              Saved as a note.{" "}
              <HomeLink
                href={studioEntityPath(
                  getStudioRouterBasePath(),
                  "note",
                  receipt.entityId,
                )}
                onNavigate={props.onNavigate}
                className={cx(styles.link)}
              >
                Open {receipt.title}
              </HomeLink>
            </>
          ) : (
            <>
              {receipt.message}{" "}
              {receipt.checkNotes && (
                <HomeLink
                  href={studioCollectionPath(getStudioRouterBasePath(), "note")}
                  onNavigate={props.onNavigate}
                  className={cx(styles.link, styles.recoveryLink)}
                >
                  Check Notes before trying again
                </HomeLink>
              )}
            </>
          )}
        </p>
      )}
      {props.empty && !text && !saving && audiences.length > 0 && (
        <Practice
          canAsk={props.canAsk}
          onTry={(example) => {
            notes.updateHome({ text: example });
            input.current?.focus();
          }}
        />
      )}
    </div>
  );
}

function Practice(props: {
  canAsk: boolean;
  onTry: (example: string) => void;
}): ReactElement | null {
  const key = `studio:home-practice:${studioPrincipalId() ?? ""}`;
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(key) === "dismissed";
    } catch {
      return false;
    }
  });
  if (dismissed) return null;
  return (
    <aside className={cx(styles.practice)} aria-label="Practice">
      <p>
        Try saving a note about the Lantern project. Check who can read it
        first.
        {props.canAsk && " Then ask Chat about the meeting."}
      </p>
      <div className={cx(styles.composerBar)}>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => props.onTry("The Lantern project meets on Tuesdays.")}
        >
          Try a note
        </Button>
        {props.canAsk && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() =>
              props.onTry("When does the Lantern project meet? Cite my note.")
            }
          >
            Try a question
          </Button>
        )}
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => {
            setDismissed(true);
            try {
              window.localStorage.setItem(key, "dismissed");
            } catch {
              // Storage may be disabled.
            }
          }}
        >
          Dismiss
        </Button>
      </div>
    </aside>
  );
}

/**
 * The person's latest conversations, read from Chat's sessions route. The
 * Chat client stays in Chat's own lazy chunk, so Home asks the route itself.
 */
function useConversations(apiPath: string | undefined): {
  conversations: readonly ChatSession[];
  unavailable: boolean;
  empty: boolean;
} {
  const appFetch = useAppFetch();
  const { data, isError } = useQuery({
    queryKey: [
      "studio",
      "home",
      "conversations",
      apiPath ?? "",
      studioPrincipalId(),
    ],
    retry: false,
    queryFn: async () => {
      // Loaded with Chat, so the Chat contracts stay out of the first bundle.
      const { chatSessionsResponseSchema } =
        await import("@brains/contracts/chat");
      const base = (apiPath ?? "").replace(/\/+$/, "");
      const response = await (appFetch ?? fetch)(
        `${base}/sessions?limit=${CONVERSATION_LIMIT}`,
      );
      // Query retains the last successful read on transport or server failure.
      // A denied read, login redirect or invalid response must clear old titles.
      if (response.status >= 500) throw new Error("Conversations unavailable");
      if (!response.ok || response.redirected) return null;
      const parsed = chatSessionsResponseSchema.safeParse(
        await response.json().catch(() => null),
      );
      return parsed.success
        ? parsed.data.sessions.slice(0, CONVERSATION_LIMIT)
        : null;
    },
    enabled: apiPath !== undefined,
    refetchInterval: HOME_REFRESH_MS,
  });
  return {
    conversations: data ?? [],
    unavailable: isError || data === null,
    empty: apiPath === undefined || (!isError && data?.length === 0),
  };
}

/**
 * Home: one sentence, a box to write or ask, what needs the person, what
 * they were in the middle of, what went out, and the brain's health.
 */
export function StudioHomeView(props: StudioHomeProps): ReactElement {
  const api = useStudioApi();
  const { data, error, refetch } = useQuery({
    queryKey: ["studio", "home"],
    queryFn: () => api.fetchHome(),
    refetchInterval: HOME_REFRESH_MS,
  });
  const { conversations, unavailable, empty } = useConversations(
    props.chatApiPath,
  );
  const owner = studioPrincipalId();
  if (!data) {
    return (
      <main className={cx(styles.page)}>
        {error ? (
          <StudioStatus tone="error" onRetry={() => void refetch()}>
            Could not load Home. Studio will try again shortly.
          </StudioStatus>
        ) : (
          <StudioStatus tone="busy">Loading Home…</StudioStatus>
        )}
      </main>
    );
  }
  return (
    <main data-studio-home="" className={cx(styles.page)}>
      <header className="studio-page-head">
        <p className={cx(styles.date)}>{homeDate(data.now)}</p>
        <h1 className={cx(styles.sentence)}>
          {data.needsYou.length === 0 &&
          data.drafts.length === 0 &&
          conversations.length === 0
            ? "What would you like to remember?"
            : homeSentence({
                needs: data.needsYouCount,
                drafts: data.drafts.length,
              })}
        </h1>
      </header>
      <Composer
        empty={
          data.needsYouCount === 0 &&
          data.drafts.length === 0 &&
          data.published.length === 0 &&
          empty
        }
        role={props.role}
        noPublicNotes={props.noPublicNotes}
        onAsk={props.onAsk}
        onNavigate={props.onNavigate}
        canAsk={props.chatApiPath !== undefined}
      />
      <div className={cx(styles.columns)}>
        <NeedsYou
          items={data.needsYou}
          count={data.needsYouCount}
          onNavigate={props.onNavigate}
        />
        <div>
          {owner && props.types && (
            <Unfinished
              key={owner}
              owner={owner}
              types={props.types}
              onNavigate={props.onNavigate}
            />
          )}
          <Continue
            drafts={data.drafts}
            conversations={conversations}
            unavailable={unavailable}
            onNavigate={props.onNavigate}
          />
          <div style={{ marginTop: 28 }}>
            <RecentlyPublished
              published={data.published}
              onNavigate={props.onNavigate}
            />
          </div>
        </div>
      </div>
      <div role="status" className={cx(styles.status)}>
        <span
          aria-hidden="true"
          className={cx(styles.statusDot, statusStyle[data.status.tone])}
        />
        <span className={cx(styles.statusText)}>{data.status.text}</span>
        <HomeLink
          href={data.status.history.href}
          onNavigate={props.onNavigate}
          className={cx(styles.link)}
        >
          {data.status.history.label}
        </HomeLink>
      </div>
    </main>
  );
}
