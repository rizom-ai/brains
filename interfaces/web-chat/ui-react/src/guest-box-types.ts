/** Where the boxed Ask conversation stands, as the box presents it. */
export type GuestBoxState =
  | "connecting"
  | "ready"
  | "sending"
  | "working"
  | "complete"
  | "incomplete"
  | "uncertain"
  /** Turned away for a limit the brain did not name, or gave no end for. */
  | "limit"
  /** This conversation is at its length; a new one is not. */
  | "conversation-limit"
  /** Turned away for something that ends by itself, at a time the brain gave. */
  | "paused"
  /** That time has passed: the visitor can ask again. */
  | "reopened"
  /** The site's allowance is used up; nothing in this tab reopens it. */
  | "closed"
  | "unavailable"
  | "expired"
  | "ended";

/** The site's own words for the box's welcome. */
export interface GuestBoxCopy {
  title: string;
  notice: string;
  inputHint: string;
  topicsLabel: string;
  topics: string[];
}
