/** @jsxImportSource react */
import {
  ROOM_FILE_MAX_BYTES,
  ROOM_IMAGE_TYPES,
  type Room,
  type RoomMessageView,
  type RoomPerson,
} from "@brains/contracts";
import { Button, useAction } from "@brains/app-ui-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactElement, type ReactNode } from "react";
import { invalidateProjectPickup } from "./queries";
import { Face } from "./room-face";
import { Quote, Words } from "./room-message-text";
import { bodyText } from "./room-words";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** One message in a room, or a line on what happened there. */
export function RoomMessage(props: {
  message: RoomMessageView;
  actions: ReactNode;
  room: Room;
  from: RoomPerson;
  /** Of another team: what it is called. */
  teamName: string | undefined;
  /** Where its file is, if it has one. */
  roomId: string;
  fileUrl: string;
  /** What it answers, in short. */
  answers: string | undefined;
  /** Whether everything from here on was new when they came. */
  isFirstNew: boolean;
  /** Whether a link led here. */
  isSought: boolean;
  /** Undefined while nobody is picking messages. */
  isPicked: boolean | undefined;
  /** Puts it in a note, or takes it out. */
  onPick: (() => void) | undefined;
  onAnswer: (() => void) | undefined;
}): ReactElement {
  const { from } = props;
  const isOwn = from.is === "you";
  const { body, sentAt } = props.message;
  const at = new Date(sentAt);
  const isToday = at.toDateString() === new Date().toDateString();
  const line = props.isFirstNew && (
    <p className={chatClass("studio-room-new", roomStyles.newLine)}>New</p>
  );
  return (
    <>
      {line}
      {body.kind === "note" ? (
        <p className={chatClass("studio-room-event", roomStyles.event)}>
          {isOwn ? "You" : from.name} {body.text}
        </p>
      ) : (
        <article
          className={chatClass(
            "studio-room-message",
            chatLayout.turn,
            roomStyles.message,
            (props.isSought || props.isPicked) && roomStyles.marked,
          )}
          data-sought={props.isSought || undefined}
        >
          <Face person={from} />
          <div className={chatClass("", roomStyles.messageBody)}>
            <header className={chatClass("", chatLayout.speaker)}>
              {isOwn ? "You" : from.name}
              <time
                dateTime={at.toISOString()}
                className={chatClass("", chatLayout.timestamp)}
              >
                {at.toLocaleString(undefined, {
                  ...(!isToday && { dateStyle: "medium" }),
                  timeStyle: "short",
                })}
              </time>
              {(props.message.via ?? props.teamName) && (
                <span className={chatClass("studio-room-via", roomStyles.via)}>
                  {props.message.via ?? props.teamName}
                </span>
              )}
              {!isOwn && props.onAnswer && body.kind !== "removed" && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  xstyle={roomStyles.reply}
                  aria-label={`Reply to ${from.name}`}
                  onClick={props.onAnswer}
                >
                  Reply
                </Button>
              )}
              {props.onPick && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  xstyle={roomStyles.reply}
                  aria-pressed={props.isPicked === true}
                  aria-label={`Note what ${isOwn ? "you" : from.name} said`}
                  onClick={props.onPick}
                >
                  {props.isPicked ? "✓ Noted" : "Note"}
                </Button>
              )}
            </header>
            {props.answers && <Quote text={props.answers} />}
            {props.message.pickup && body.kind === "text" ? (
              <PickupNotice
                roomId={props.roomId}
                message={props.message}
                receipt={props.message.pickup}
              />
            ) : body.kind === "file" ? (
              <RoomFileView file={body} url={props.fileUrl} />
            ) : body.kind === "text" ? (
              <Words
                text={body.text}
                room={props.room}
                // The brain writes its answer in parts, which is no edit to people.
                isEdited={
                  body.edited === true &&
                  from.is !== "brain" &&
                  from.is !== "their-brain"
                }
              />
            ) : (
              <p
                className={chatClass(
                  "",
                  chatLayout.paragraph,
                  chatLayout.sessionNote,
                )}
              >
                {bodyText(body)}
              </p>
            )}
            {(body.kind === "text" || body.kind === "file") && props.actions}
          </div>
        </article>
      )}
    </>
  );
}

function PickupNotice({
  roomId,
  message,
  receipt,
}: {
  roomId: string;
  message: RoomMessageView;
  receipt: NonNullable<RoomMessageView["pickup"]>;
}): ReactElement {
  const api = useStudioApi();
  const cache = useQueryClient();
  const [changed, setChanged] = useState<typeof receipt>();
  const undoing = useAction();
  const notice =
    changed && changed.actions.length < receipt.actions.length
      ? changed
      : receipt;
  useEffect(() => {
    void invalidateProjectPickup(cache);
  }, [cache, message.id, notice.actions.length]);
  return (
    <div>
      <strong>{notice.title}</strong>
      <div role="status">
        {notice.lines.map((line, i) => (
          <Words key={i} text={line} />
        ))}
      </div>
      {notice.actions.map((action) => (
        <Button
          key={action.value}
          disabled={undoing.running || undoing.failure !== undefined}
          size="sm"
          variant="outline"
          onClick={async () => {
            if (undoing.failure) return;
            await undoing.run(
              async () => {
                setChanged(
                  await api.rooms.undoRoomPickup(
                    roomId,
                    message.id,
                    action.value,
                    message.pickupBefore,
                  ),
                );
              },
              {
                // A lost response can mean Undo already ran. Require a fresh read rather than replaying it.
                failed:
                  "Couldn’t confirm Undo. Reopen the room to check the notice.",
              },
            );
          }}
        >
          {action.label}
        </Button>
      ))}
      {undoing.failure && (
        <StudioStatus tone="error">{undoing.failure}</StudioStatus>
      )}
    </div>
  );
}

/** An image in place, anything else to download. */
function RoomFileView({
  file,
  url,
}: {
  file: Extract<RoomMessageView["body"], { kind: "file" }>;
  url: string;
}): ReactElement {
  const { name, mediaType = "", bytes } = file;
  const [isBroken, setBroken] = useState(false);
  if (bytes !== undefined && bytes > ROOM_FILE_MAX_BYTES) {
    return (
      <p className={chatClass("", chatLayout.paragraph)}>
        {name}{" "}
        <small className={chatClass("", chatLayout.sessionNote)}>
          Too large to open here. Open it in your Matrix app.
        </small>
      </p>
    );
  }
  if (ROOM_IMAGE_TYPES.includes(mediaType) && !isBroken) {
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img
          src={url}
          alt={name}
          loading="lazy"
          className={chatClass("", chatLayout.attachmentPreview)}
          onError={() => setBroken(true)}
        />
      </a>
    );
  }
  return (
    <p className={chatClass("", chatLayout.paragraph)}>
      <a
        href={url}
        download={name}
        className={chatClass("", chatLayout.expandPreview)}
      >
        {name}
      </a>{" "}
      {bytes !== undefined && (
        <small className={chatClass("", chatLayout.sessionNote)}>
          {fileSize(bytes)}
        </small>
      )}
    </p>
  );
}

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
