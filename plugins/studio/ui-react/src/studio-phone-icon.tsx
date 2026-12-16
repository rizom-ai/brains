/** @jsxImportSource react */
import type { ReactElement } from "react";

// A common 22px drawing box. The two isolated strokes of the chevron
// need a little more weight than the enclosed conversation bubble.
type PhoneIcon =
  | "back"
  | "next"
  | "down"
  | "filters"
  | "compact"
  | "search"
  | "create"
  | "send"
  | "latest"
  | "chat"
  | "more"
  | "saved";
const glyphs: Record<PhoneIcon, ReactElement> = {
  back: <path d="M14.5 3.5 7 11l7.5 7.5" strokeWidth="2.25" />,
  next: <path d="m7.5 3.5 7.5 7.5-7.5 7.5" strokeWidth="2.25" />,
  down: <path d="m3.5 7.5 7.5 7.5 7.5-7.5" strokeWidth="2.5" />,
  filters: (
    <>
      <path d="M2.5 6.25H6m5.5 0h8m-17 9.5H11m5.5 0h3" />
      <circle cx="8.75" cy="6.25" r="2.5" />
      <circle cx="13.75" cy="15.75" r="2.5" />
    </>
  ),
  compact: <path d="M3 5h16M3 9h10M3 13h16M3 17h10" />,
  search: (
    <>
      <circle cx="9.5" cy="9.5" r="7.25" />
      <path d="m15 15 5 5" />
    </>
  ),
  create: <path d="M11 3v16M3 11h16" />,
  send: <path d="M11 18.5V3.75M4.5 10 11 3.5l6.5 6.5" strokeWidth="2.3" />,
  latest: <path d="M11 2.5V15M5.5 9.5 11 15l5.5-5.5M4 19h14" />,
  chat: (
    <path
      strokeWidth="1.85"
      d="M6 2.5h10a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H8l-5 3v-4.2a4 4 0 0 1-1-2.8v-7a4 4 0 0 1 4-4ZM11 6.5v7M7.5 10h7"
    />
  ),
  more: (
    <g fill="currentColor" stroke="none">
      <circle cx="3.5" cy="11" r="2" />
      <circle cx="11" cy="11" r="2" />
      <circle cx="18.5" cy="11" r="2" />
    </g>
  ),
  saved: <path d="m3.5 11.5 4.7 4.7L18.5 6" strokeWidth="2.4" />,
};

export function StudioPhoneIcon({
  name,
  size = name === "saved" ? 18 : 22,
}: {
  name: PhoneIcon;
  size?: number;
}): ReactElement {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 22 22"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {glyphs[name]}
    </svg>
  );
}
