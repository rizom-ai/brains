/** @jsxImportSource react */
import type { Room } from "@brains/contracts";
import { Button } from "@brains/app-ui-react";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { studioPrincipalId } from "./ui-utils";
import { useStudioApi } from "./studio-api-context";
import { useRoomFocus } from "./room-focus";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

interface Watch {
  roomId: string;
  topic: string;
  owner: string;
  initial: string[];
}
interface Control {
  watch: Watch | undefined;
  set: (next: Watch | undefined) => void;
  message: string;
  match: string | undefined;
  open: (roomId: string, id: string) => void;
}
const Context = createContext<Control | undefined>(undefined);
const hasBrain = (room: Room): boolean =>
  room.access === "ready" &&
  room.kind !== "brain" &&
  room.people.some((p) => p.is === "brain");

/** At most one watch per open Chat. Nothing is registered on another device or after navigation. */
export function RoomWatchProvider({
  rooms,
  open,
  children,
}: {
  rooms: Room[];
  open: Control["open"];
  children: ReactNode;
}): ReactElement {
  const [watch, setWatch] = useState<Watch>();
  const [message, tell] = useState("");
  const [match, found] = useState<string>();
  const room = rooms.find((r) => r.id === watch?.roomId && hasBrain(r));
  const set = (next: Watch | undefined): void => {
    setWatch(next);
    tell("");
    found(undefined);
  };
  useEffect(() => {
    if (watch && !room) setWatch(undefined);
  }, [watch, room]);
  return (
    <Context.Provider
      value={{ watch: room ? watch : undefined, set, message, match, open }}
    >
      {room && watch && (
        <Watcher
          key={JSON.stringify(watch)}
          watch={watch}
          room={room}
          tell={tell}
          found={found}
          open={open}
        />
      )}
      <main className={chatClass("studio-chat-workspace", chatLayout.frame)}>
        {children}
      </main>
    </Context.Provider>
  );
}

function Watcher({
  watch,
  room,
  tell,
  found,
  open,
}: {
  watch: Watch;
  room: Room;
  tell: (s: string) => void;
  found: (id: string | undefined) => void;
  open: Control["open"];
}): ReactElement | null {
  const api = useStudioApi();
  const { mode } = useRoomFocus(room);
  const known = useRef(new Set(watch.initial));
  const [round, next] = useState(0);
  const [pending, busy] = useState(false);
  const [alert, show] = useState<string>();
  const controller = useRef(new AbortController());
  const earliest = useRef(0);
  useEffect(() => {
    const request = new AbortController();
    controller.current = request;
    return (): void => request.abort();
  }, [mode]);
  useEffect(() => {
    const request = controller.current;
    if (mode !== "mentions" || watch.owner !== studioPrincipalId()) {
      tell("Paused · choose Mentions & follows");
      busy(false);
      return;
    }
    if (pending || round >= 10) return;
    const ids = (room.recent ?? [])
      .filter((m) => m.fresh && !known.current.has(m.id))
      .map((m) => m.id);
    if (!ids.length) return;
    const timer = setTimeout(
      () => {
        if (
          document.hidden ||
          request.signal.aborted ||
          watch.owner !== studioPrincipalId()
        )
          return;
        for (const id of ids) known.current.add(id);
        earliest.current = Date.now() + 60000;
        next((n) => n + 1);
        busy(true);
        tell("Checking new messages…");
        void api
          .checkRoomTopic(
            room.id,
            watch.owner,
            { topic: watch.topic, ids },
            request.signal,
          )
          .then(
            (id) => {
              if (request.signal.aborted) return;
              if (id) {
                show(id);
                found(id);
              }
              tell(
                round === 9
                  ? "Watch finished"
                  : `Watching · ${round + 1}/10 checks`,
              );
            },
            () => {
              if (!request.signal.aborted)
                tell("Could not check these messages.");
            },
          )
          .finally(() => {
            if (!request.signal.aborted) {
              busy(false);
            }
          });
      },
      Math.max(0, earliest.current - Date.now()),
    );
    return (): void => clearTimeout(timer);
  }, [api, room, watch, mode, pending, round, tell, found]);
  if (
    !alert ||
    mode !== "mentions" ||
    !room.recent?.some((m) => m.id === alert && m.fresh)
  )
    return null;
  return (
    <div className={chatClass("", roomStyles.alert, roomStyles.topicAlert)}>
      <span role="status" className={chatClass("", roomStyles.preview)}>
        Topic match · {room.name}
      </span>
      <Button
        size="sm"
        variant="secondary"
        type="button"
        onClick={() => {
          open(room.id, alert);
          show(undefined);
        }}
      >
        Open
      </Button>
      <Button
        size="sm"
        variant="ghost"
        type="button"
        aria-label="Dismiss topic match"
        onClick={() => show(undefined)}
      >
        ×
      </Button>
    </div>
  );
}

export function WatchSetup({ room }: { room: Room }): ReactElement | null {
  const control = useContext(Context);
  const { mode } = useRoomFocus(room);
  const [topic, edit] = useState("");
  const owner = studioPrincipalId();
  if (!control || !owner || !hasBrain(room)) return null;
  if (control.watch)
    return (
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={() => control.set(undefined)}
      >
        Stop topic watch
      </Button>
    );
  if (mode !== "mentions") return null;
  return (
    <div className={chatClass("", roomStyles.preference)}>
      <label className={chatClass("", roomStyles.field)}>
        Follow a topic with the brain
        <input
          maxLength={120}
          className={chatClass("", roomStyles.control)}
          placeholder="e.g. risks to the delivery date"
          value={topic}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
      <p>
        Send new unread messages in this room to the brain for relevance checks
        while Chat is open. Up to 10 AI checks, at most one per minute.
      </p>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        disabled={!topic.trim()}
        onClick={() =>
          control.set({
            owner,
            roomId: room.id,
            topic: topic.trim(),
            initial: room.recent?.map((m) => m.id) ?? [],
          })
        }
      >
        Start topic watch
      </Button>
    </div>
  );
}

export function WatchStatus(): ReactElement | null {
  const control = useContext(Context);
  if (!control?.watch) return null;
  const { watch, match } = control;
  return (
    <section
      aria-label="Topic watch"
      className={chatClass("", roomStyles.preference)}
    >
      <small>
        {control.message || "Watching"} · {watch.topic}
      </small>
      {match && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={() => control.open(watch.roomId, match)}
        >
          Latest match
        </Button>
      )}
      <Button
        type="button"
        size="sm"
        variant="ghost"
        onClick={() => control.set(undefined)}
      >
        Stop watching
      </Button>
    </section>
  );
}
