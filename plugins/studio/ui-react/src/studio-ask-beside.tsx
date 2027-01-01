/** @jsxImportSource react */
import { StudioBesidePanel } from "./studio-beside-panel";
import { ROOM_NAME_MAX_LENGTH, type Room } from "@brains/contracts";
import { Button, useAction } from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type ReactElement, type ReactNode } from "react";
import { PeoplePicker } from "./people-picker";
import type { RoomNote } from "./room-note";
import { othersIn, whoReads } from "./room-words";
import { StudioAskPanel, type StudioAskPanelProps } from "./studio-ask-panel";
import { askStyles as s } from "./studio-ask-panel.styles";
import { StudioStatus } from "./studio-status";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { readRooms } from "./room-focus";
import { RoomTalk } from "./room-talk";

type View =
  { kind: "own" } | { kind: "people" } | { kind: "room"; roomId: string };

const ROOMS_REFRESH_MS = 15_000;

/**
 * The conversations about an open entry, beside it: the person's own with the
 * brain, and those with others, which are rooms that Chat shows too.
 */
export function StudioAskBeside(
  props: Omit<StudioAskPanelProps, "hidden" | "action" | "tabs" | "subject"> & {
    entityType: string;
    entityId: string;
    /** The room to begin in, when a link from it led here. */
    roomId?: string | undefined;
    onOpenInChat: (roomId: string) => void;
    /** Opens a new note with this in it; absent for who cannot make one. */
    onMakeNote?: ((note: RoomNote) => void) | undefined;
  },
): ReactElement {
  const { roomId, onOpenInChat, onMakeNote, ...panel } = props;
  const { entityType, entityId, typeLabel } = panel;
  const subject = useMemo(
    () => ({ kind: "entry" as const, entityType, entityId }),
    [entityType, entityId],
  );
  const api = useStudioApi();
  const roomsQuery = useQuery({
    queryKey: ["studio", "rooms", studioPrincipalId()],
    queryFn: () => readRooms(api.rooms),
    gcTime: 0,
    refetchInterval: ROOMS_REFRESH_MS,
  });
  const [view, setView] = useState<View>(
    roomId ? { kind: "room", roomId } : { kind: "own" },
  );
  // Opening it begins a conversation, so not before it is looked at.
  const [hasOwn, setHasOwn] = useState(!roomId);
  const show = (next: View): void => {
    if (next.kind === "own") setHasOwn(true);
    setView(next);
  };
  const rooms = (roomsQuery.data?.rooms ?? []).filter(
    ({ about, access }) =>
      access === "ready" &&
      about?.entityType === entityType &&
      about.entityId === entityId,
  );
  const room =
    view.kind === "room" && rooms.find(({ id }) => id === view.roomId);
  const isOwn = view.kind === "own";
  const close = (): void => {
    panel.onClose();
    // What had the focus goes with the panel.
    [...document.querySelectorAll<HTMLElement>("[data-studio-ask-toggle]")]
      .find((toggle) => toggle.offsetParent !== null)
      ?.focus();
  };
  const tabs = rooms.length > 0 && (
    <div
      {...stylex.props(s.tabs)}
      role="group"
      aria-label={`Conversations about this ${typeLabel}`}
    >
      <Tab isHere={isOwn} onShow={() => show({ kind: "own" })}>
        Only you
      </Tab>
      {rooms.map((one) => (
        <Tab
          key={one.id}
          isHere={room !== false && room?.id === one.id}
          unread={one.unread}
          onShow={() => show({ kind: "room", roomId: one.id })}
        >
          {othersIn(one)}
        </Tab>
      ))}
    </div>
  );
  const canBringIn = (roomsQuery.data?.people.length ?? 0) > 0;
  return (
    <>
      {hasOwn && (
        <StudioAskPanel
          {...panel}
          subject={subject}
          hidden={!isOwn}
          tabs={tabs}
          action={
            canBringIn && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                xstyle={s.action}
                onClick={() => show({ kind: "people" })}
              >
                Bring in people
              </Button>
            )
          }
        />
      )}
      {view.kind === "people" && (
        <BringIn
          {...panel}
          onOpened={async (id) => {
            // Listed first, or there is nothing to show.
            await roomsQuery.refetch();
            show({ kind: "room", roomId: id });
          }}
          onBack={() => show({ kind: "own" })}
        />
      )}
      {view.kind === "room" && (
        <StudioBesidePanel
          {...stylex.props(s.panel)}
          onDismiss={close}
          aria-label="Talk about this entry"
        >
          <Head
            title="Ask"
            sub={room ? whoReads(room) : undefined}
            closeLabel="Close Ask"
            onClose={close}
          >
            {room && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                xstyle={s.action}
                onClick={() => onOpenInChat(room.id)}
              >
                Open in Chat
              </Button>
            )}
          </Head>
          {tabs}
          {room ? (
            <RoomTalk
              key={room.id}
              room={room}
              messageId={undefined}
              hidden={false}
              onMakeNote={onMakeNote}
              onSeen={() => void roomsQuery.refetch()}
              passage={panel.selection?.text}
              onDropPassage={panel.onClearSelection}
              note={<p {...stylex.props(s.sees)}>{seenBy(room)}</p>}
            />
          ) : (
            <div {...stylex.props(s.begin)}>
              <StudioStatus
                tone={
                  roomsQuery.isPending
                    ? "busy"
                    : roomsQuery.isError
                      ? "error"
                      : undefined
                }
              >
                {roomsQuery.isPending
                  ? "Loading conversation…"
                  : roomsQuery.isError
                    ? "The conversation cannot be reached. Trying again…"
                    : "This conversation is not open to you."}
              </StudioStatus>
              {!roomsQuery.isPending && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => show({ kind: "own" })}
                >
                  Ask the brain instead
                </Button>
              )}
            </div>
          )}
        </StudioBesidePanel>
      )}
    </>
  );
}

function seenBy(room: Room): string {
  const others = room.people.filter(({ is }) => !is).length;
  if (others === 0) return "Nobody else is here now.";
  return `${othersIn(room)} ${others === 1 ? "sees" : "see"} this too.`;
}

function Tab(props: {
  isHere: boolean;
  unread?: number | undefined;
  onShow: () => void;
  children: ReactNode;
}): ReactElement {
  const { isHere, unread = 0 } = props;
  return (
    <button
      type="button"
      {...stylex.props(s.tab, isHere && s.tabHere)}
      aria-pressed={isHere}
      onClick={props.onShow}
    >
      {props.children}
      {!isHere && unread > 0 && ` · ${unread} new`}
    </button>
  );
}

function Head(props: {
  title: string;
  sub: string | undefined;
  closeLabel: string;
  onClose: () => void;
  children?: ReactNode;
}): ReactElement {
  return (
    <header {...stylex.props(s.head)}>
      <h2 {...stylex.props(s.title)}>
        {props.title}
        {props.sub && <span {...stylex.props(s.sub)}>{props.sub}</span>}
      </h2>
      {props.children}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        xstyle={props.children ? s.closeBeside : s.close}
        aria-label={props.closeLabel}
        onClick={props.onClose}
      >
        ×
      </Button>
    </header>
  );
}

/** Choose who to talk with, among those who can read the entry. */
function BringIn(
  props: Pick<StudioAskPanelProps, "title" | "typeLabel"> & {
    entityType: string;
    entityId: string;
    onOpened: (roomId: string) => Promise<void>;
    onBack: () => void;
  },
): ReactElement {
  const { entityType, entityId, typeLabel } = props;
  const api = useStudioApi();
  const about = { entityType, entityId };
  const name = (props.title.trim() || typeLabel).slice(0, ROOM_NAME_MAX_LENGTH);
  const readers = useQuery({
    queryKey: ["studio", "room-readers", entityType, entityId],
    queryFn: () => api.rooms.roomReaders(about),
  });
  const [chosen, setChosen] = useState<string[]>([]);
  const [pickup, setPickup] = useState(false);
  const canPickUp =
    entityType === "project" && readers.data?.brainReads === true;
  const opening = useAction();
  const people = readers.data?.people;
  const start = (): Promise<boolean> =>
    opening.run(
      async () => {
        const { roomId } = await api.rooms.openRoom({
          kind: "room",
          name: name.trim(),
          people: chosen,
          brain: true,
          about:
            canPickUp && pickup ? { ...about, projectPickup: true } : about,
        });
        await props.onOpened(roomId);
      },
      // The brain's log has the reason; here they can try it again.
      { failed: "Could not start the conversation. Try again." },
    );
  return (
    <StudioBesidePanel
      {...stylex.props(s.panel)}
      onDismiss={props.onBack}
      aria-label="Bring in people"
    >
      <Head
        title="Bring in people"
        sub={`To talk about ${name}`}
        closeLabel="Back to Ask"
        onClose={props.onBack}
      />
      <div {...stylex.props(s.begin)}>
        {readers.isPending ? (
          <StudioStatus tone="busy">
            Looking up who can read this {typeLabel}…
          </StudioStatus>
        ) : !people ? (
          <StudioStatus tone="error" onRetry={() => void readers.refetch()}>
            Could not check who can read this {typeLabel}.
          </StudioStatus>
        ) : people.length === 0 ? (
          <p {...stylex.props(s.notice)}>
            Nobody else on the team can read this {typeLabel}.
          </p>
        ) : (
          <>
            <span>Who should be in the conversation?</span>
            <PeoplePicker
              people={people}
              chosen={chosen}
              onChange={setChosen}
            />
            {canPickUp && (
              <label {...stylex.props(s.notice)}>
                <input
                  name="project-pickup"
                  type="checkbox"
                  checked={pickup}
                  onChange={(e) => setPickup(e.target.checked)}
                />{" "}
                Let the brain remember this room and add decisions, insights and
                tasks to this project. People outside this room on the team may
                see those records.
              </label>
            )}
            <p {...stylex.props(s.notice)}>
              Only people who can read this {typeLabel} are listed. This starts
              a new conversation, with the brain in it too
              {readers.data?.brainReads === false &&
                `, though it cannot read this ${typeLabel} there`}
              . They do not see what you asked the brain before.
            </p>
          </>
        )}
        {opening.failure && (
          <StudioStatus tone="error">{opening.failure}</StudioStatus>
        )}
      </div>
      <div {...stylex.props(s.beginFoot)}>
        <Button
          type="button"
          variant="primary"
          disabled={chosen.length === 0 || opening.running}
          onClick={() => void start()}
        >
          {opening.running ? "Starting…" : "Start talking"}
        </Button>
      </div>
    </StudioBesidePanel>
  );
}
