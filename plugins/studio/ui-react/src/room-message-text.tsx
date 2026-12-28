/** @jsxImportSource react */
import type { Room } from "@brains/contracts";
import type { ReactElement } from "react";
import { splitMentions } from "./room-mentions";
import { splitQuote } from "./room-words";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** What someone wrote, under the passage they wrote it about. */
export function Words(props: {
  text: string;
  isEdited?: boolean;
  /** Whose names to show as mentions. */
  room?: Room | undefined;
}): ReactElement {
  const { room } = props;
  const { quote, rest } = splitQuote(props.text);
  return (
    <>
      {quote && (
        <blockquote
          className={chatClass("studio-room-passage", roomStyles.passage)}
        >
          {quote}
        </blockquote>
      )}
      {(rest || props.isEdited) && (
        <p className={chatClass("", chatLayout.paragraph)}>
          {room
            ? splitMentions(rest, room).map((piece, index) =>
                index % 2 === 1 ? (
                  <strong
                    key={index}
                    className={chatClass(
                      "studio-room-mention",
                      roomStyles.mention,
                    )}
                  >
                    {piece}
                  </strong>
                ) : (
                  piece
                ),
              )
            : rest}
          {props.isEdited && " (edited)"}
        </p>
      )}
    </>
  );
}

const QUOTE_LENGTH = 140;

export function Quote({ text }: { text: string }): ReactElement {
  const line = text.replace(/\s+/g, " ");
  return (
    <small className={chatClass("studio-room-quote", chatLayout.excerpt)}>
      ↪ {line.length > QUOTE_LENGTH ? `${line.slice(0, QUOTE_LENGTH)}…` : line}
    </small>
  );
}
