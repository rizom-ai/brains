import {
  defineStateMachine,
  stepped,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { SharedChatView } from "../../../src/shared-chat";

export type PrivateChatState =
  | { kind: "loading" }
  /** Shown. A question that got no answer is kept, and may be asked again. */
  | { kind: "open"; view: SharedChatView; problem?: string }
  /** Something was asked for. The transcript is still checked meanwhile. */
  | { kind: "working"; view: SharedChatView }
  /** The person may no longer read it, so nothing of it is kept. */
  | { kind: "ended"; problem: string };

export const privateChatMachine: StateMachine<
  PrivateChatState["kind"],
  "show" | "work" | "check" | "finish" | "end" | "hide"
> = defineStateMachine({
  name: "private chat",
  initial: ["loading"],
  states: ["loading", "open", "working", "ended"],
  steps: {
    /** Read, also again after it ended: access can come back. */
    show: { from: ["loading", "open", "ended"], to: "open" },
    work: { from: ["open"], to: "working" },
    /** Checked while something else is pending. */
    check: { from: ["working"], to: "working" },
    finish: { from: ["working"], to: "open" },
    end: { from: ["loading", "open", "working", "ended"], to: "ended" },
    /** The page is away: what it showed is dropped until it is back. */
    hide: { from: ["open", "working"], to: "loading" },
  },
});

const move = (
  chat: PrivateChatState,
  step: Parameters<typeof privateChatMachine.next>[1],
  next: PrivateChatState,
): PrivateChatState => stepped(privateChatMachine, chat, step, next);

/** Something was asked for. */
export const working = (chat: PrivateChatState): PrivateChatState =>
  chat.kind === "open"
    ? move(chat, "work", { kind: "working", view: chat.view })
    : chat;

/** What was asked for is over, with or without an answer. */
export const finished =
  (problem?: string) =>
  (chat: PrivateChatState): PrivateChatState =>
    chat.kind === "working"
      ? move(chat, "finish", {
          kind: "open",
          view: chat.view,
          ...(problem && { problem }),
        })
      : chat;

/** The conversation as the server has it now. */
export const shown =
  (view: SharedChatView) =>
  (chat: PrivateChatState): PrivateChatState =>
    chat.kind === "working"
      ? move(chat, "check", { kind: "working", view })
      : move(chat, "show", { kind: "open", view });

export const ended =
  (problem: string) =>
  (chat: PrivateChatState): PrivateChatState =>
    move(chat, "end", { kind: "ended", problem });

export const hidden = (chat: PrivateChatState): PrivateChatState =>
  move(chat, "hide", { kind: "loading" });
