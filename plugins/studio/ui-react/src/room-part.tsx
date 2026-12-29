/** @jsxImportSource react */
import type { ReactElement } from "react";
import { chatClass } from "./studio-chat-layout.styles";
import { roomStyles } from "./studio-rooms.styles";

/** One subject beside a room: what it is called and what it means. */
export function Part({
  title,
  text,
}: {
  title: string;
  text: string;
}): ReactElement {
  return (
    <>
      <h3 className={chatClass("", roomStyles.asideHeading)}>{title}</h3>
      <p className={chatClass("", roomStyles.asideText)}>{text}</p>
    </>
  );
}
