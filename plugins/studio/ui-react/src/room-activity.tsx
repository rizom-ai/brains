/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type {
  Room,
  RoomActivityInput,
  RoomActivityView,
} from "@brains/contracts";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { useStudioApi } from "./studio-api-context";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

interface Props {
  room: Room;
  visible: boolean;
  seen: string | undefined;
  typing: boolean;
}

/** Sharing is local to this open view. Opening the controls alone is read-only. */
export function RoomActivity(props: Props): ReactElement {
  const [enabled, setEnabled] = useState(false);
  return (
    <div className={chatClass("", chatLayout.actions)}>
      <Button
        type="button"
        size="sm"
        variant="ghost"
        aria-expanded={enabled}
        onClick={() => setEnabled(!enabled)}
      >
        {enabled ? "Stop live activity" : "Live activity"}
      </Button>
      {enabled && <Live {...props} />}
    </div>
  );
}

function Live({ room, visible, seen, typing }: Props): ReactElement {
  const api = useStudioApi();
  const [tab] = useState(() => crypto.randomUUID());
  const [presence, setPresence] = useState(false);
  const [composing, setComposing] = useState(false);
  const [receipts, setReceipts] = useState(false);
  const [idle, setIdle] = useState(false);
  const [people, setPeople] = useState<RoomActivityView[] | undefined>([]);
  const roomId = room.id;
  const sent = useRef(false);
  const queue = useRef(Promise.resolve());
  const status = presence ? (idle ? "away" : "active") : undefined;
  const read = receipts ? seen : undefined;
  const writing = composing && typing;
  const owner = room.people.find((person) => person.is === "you")?.id;
  useEffect(() => {
    if (!presence || !visible) return;
    let timer: ReturnType<typeof setTimeout>;
    const here = (): void => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), 60000);
    };
    here();
    const events = ["keydown", "pointerdown", "wheel", "touchstart"];
    for (const event of events) window.addEventListener(event, here);
    return (): void => {
      clearTimeout(timer);
      for (const event of events) window.removeEventListener(event, here);
    };
  }, [presence, visible]);

  // Serialize withdrawal after an in-flight heartbeat, not before it.
  useEffect(() => {
    if (!visible || !owner) return;
    let stopped = false;
    const cancelled = (): boolean => stopped;
    let timer: ReturnType<typeof setTimeout>;
    const poll = (): void => {
      queue.current = queue.current.then(async () => {
        if (cancelled()) return;
        const update: RoomActivityInput["update"] =
          status || writing || read || sent.current
            ? {
                tab,
                ...(status && { status }),
                ...(writing && { typing: true }),
                ...(read && { read }),
              }
            : undefined;
        if (update) sent.current = true;
        const result = await api.rooms
          .roomActivity({
            roomId,
            expectedPerson: owner,
            ...(update && { update }),
          })
          .catch(() => undefined);
        if (cancelled()) return;
        if (result && !status && !writing && !read) sent.current = false;
        setPeople(result);
        timer = setTimeout(poll, result ? 4000 : 15000);
      });
    };
    poll();
    return (): void => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [api, roomId, tab, owner, visible, status, writing, read]);
  useEffect(() => {
    if (!visible || !owner) {
      setPeople([]);
      return;
    }
    return (): void => {
      queue.current = queue.current.then(async () => {
        if (!sent.current) return;
        sent.current = false;
        await api.rooms
          .roomActivity({ roomId, expectedPerson: owner, update: { tab } })
          .catch(() => undefined);
      });
    };
  }, [api, roomId, owner, tab, visible]);

  const lines = (people ?? []).flatMap((entry) => {
    const person = room.people.find((p) => p.id === entry.id && !p.is);
    if (!person) return [];
    const facts = [
      entry.typing && "is typing…",
      entry.status === "active" && "online",
      entry.status === "away" && "away",
      seen && entry.read === seen && "read the latest message",
    ].filter(Boolean);
    return facts.length ? [`${person.name} ${facts.join(" · ")}`] : [];
  });
  return (
    <>
      <small role="status">
        {!people
          ? "Live activity unavailable"
          : lines.length > 3
            ? `${lines.slice(0, 3).join(" · ")} · ${lines.length - 3} more`
            : lines.join(" · ") || "No activity shared"}
      </small>
      <small>Share in this Studio room until you leave:</small>
      <label>
        <input
          type="checkbox"
          aria-label="Share presence"
          checked={presence}
          onChange={(e) => setPresence(e.target.checked)}
        />{" "}
        Presence
      </label>
      <label>
        <input
          type="checkbox"
          aria-label="Share typing"
          checked={composing}
          onChange={(e) => setComposing(e.target.checked)}
        />{" "}
        Typing
      </label>
      <label>
        <input
          type="checkbox"
          aria-label="Share read receipts"
          checked={receipts}
          onChange={(e) => setReceipts(e.target.checked)}
        />{" "}
        Read receipts
      </label>
    </>
  );
}
