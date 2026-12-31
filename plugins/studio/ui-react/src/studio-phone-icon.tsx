/** @jsxImportSource react */
import type { ReactElement } from "react";

// A common 22px drawing box. The two isolated strokes of the chevron
// need a little more weight than the enclosed conversation bubble.
type PhoneIcon =
  | "microphone"
  | "menu"
  | "back"
  | "next"
  | "down"
  | "filters"
  | "compact"
  | "search"
  | "pin"
  | "ask"
  | "create"
  | "send"
  | "latest"
  | "chat"
  | "more"
  | "profile"
  | "notifications"
  | "system"
  | "paper"
  | "instrument"
  | "security"
  | "identities"
  | "apps"
  | "saved";
const glyphs: Record<PhoneIcon, ReactElement> = {
  menu: <path d="M3 5.5h16M3 11h16M3 16.5h16" />,
  microphone: (
    <>
      <rect x="8" y="2" width="6" height="12" rx="3" />
      <path d="M4 10a7 7 0 0 0 14 0M11 17v3M8 20h6" />
    </>
  ),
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
  pin: <path d="M7.5 3h7M8.5 3v6l-3 3.5h11L13.5 9V3M11 12.5V20" />,
  ask: (
    <>
      <rect x="4" y="9.5" width="14" height="9.5" rx="2.5" />
      <path d="M7 9.5V7a4 4 0 0 1 8 0v2.5" />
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
  profile: (
    <>
      <circle cx="11" cy="6.5" r="4" />
      <path d="M3.5 19a7.5 6 0 0 1 15 0" />
    </>
  ),
  notifications: (
    <path d="M4.5 9a6.5 6.5 0 1 1 13 0c0 3 1 4.5 2 6.5h-17c1-2 2-3.5 2-6.5Zm4 10a4 4 0 0 0 5 0" />
  ),
  system: (
    <>
      <circle cx="11" cy="11" r="8.5" />
      <path fill="currentColor" stroke="none" d="M11 2.5a8.5 8.5 0 0 1 0 17Z" />
    </>
  ),
  paper: (
    <>
      <circle cx="11" cy="11" r="4" />
      <path d="M11 1v2m0 16v2M1 11h2m16 0h2M4 4l1.5 1.5m11 11L18 18M4 18l1.5-1.5m11-11L18 4" />
    </>
  ),
  instrument: <path d="M20 13A9 9 0 0 1 9 2a9 9 0 1 0 11 11Z" />,
  security: (
    <path d="M11 2 3.5 5v5c0 4 3 7.5 7.5 10 4.5-2.5 7.5-6 7.5-10V5ZM8 10.5l2 2L14 8.5" />
  ),
  identities: (
    <path d="m9 7 3.5-3.5a4.25 4.25 0 0 1 6 6L15 13m-2 2-3.5 3.5a4.25 4.25 0 0 1-6-6L7 9m1 5 6-6" />
  ),
  apps: (
    <>
      <rect x="12" y="7" width="8" height="13" rx="1.5" />
      <path d="M8 15H3.5A1.5 1.5 0 0 1 2 13.5v-9A1.5 1.5 0 0 1 3.5 3H16M6 19h2m8-2h.1" />
    </>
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
