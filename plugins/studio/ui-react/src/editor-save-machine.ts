import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";

export type SaveKind =
  | "idle"
  | "saving"
  | "reading"
  | "unread"
  | "unconfirmed"
  | "saved"
  | "conflict"
  | "error";

/**
 * How the open document stands to what is stored. A document opens idle, or
 * saved when its own creation opened it. A save ends only once what it
 * stored is read back: the next save names that version.
 */
export const saveMachine: StateMachine<
  SaveKind,
  | "start"
  | "keepMine"
  | "takeLatest"
  | "land"
  | "loseRead"
  | "settle"
  | "keepTyping"
  | "edit"
  | "doubt"
  | "refuse"
  | "review"
> = defineStateMachine({
  name: "document save",
  initial: ["idle", "saved"],
  states: [
    "idle",
    "saving",
    "reading",
    "unread",
    "unconfirmed",
    "saved",
    "conflict",
    "error",
  ],
  steps: {
    start: {
      from: ["idle", "unconfirmed", "saved", "conflict", "error"],
      to: "saving",
    },
    /** The draft as it is now is saved over the version it was compared with. */
    keepMine: { from: ["conflict"], to: "saving" },
    /** The draft gives way to the stored version; this browser keeps a copy. */
    takeLatest: { from: ["conflict"], to: "idle" },
    /** The write is stored; what it stored is being read back. */
    land: { from: ["saving"], to: "reading" },
    /** That read failed, so the version to save over is not known. */
    loseRead: { from: ["reading"], to: "unread" },
    settle: { from: ["reading", "unread"], to: "saved" },
    /** Read back, with words typed since: they are not saved yet. */
    keepTyping: { from: ["reading", "unread"], to: "idle" },
    /** The draft was changed in a way that answers how the last save ended. */
    edit: {
      from: ["idle", "unconfirmed", "saved", "conflict", "error"],
      to: "idle",
    },
    /** The answer to the write went missing, here or before a reload. */
    doubt: {
      from: ["idle", "saving", "unconfirmed", "saved", "conflict", "error"],
      to: "unconfirmed",
    },
    /** A save, a part of one, or a delete was refused. */
    refuse: {
      from: [
        "idle",
        "saving",
        "reading",
        "unread",
        "unconfirmed",
        "saved",
        "conflict",
        "error",
      ],
      to: "error",
    },
    /** The draft and the stored version both changed. */
    review: {
      from: [
        "idle",
        "saving",
        "reading",
        "unread",
        "unconfirmed",
        "saved",
        "conflict",
        "error",
      ],
      to: "conflict",
    },
  },
});

/** Whether a save is still under way: nothing else may be saved yet. */
export function saveUnderWay(kind: SaveKind): boolean {
  return kind === "saving" || kind === "reading";
}
