import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { ChatUploadResponse } from "@brains/contracts/chat";
import type { StudioChatStreamState } from "./chat-workspace-model";
import { stepped } from "./stepped";

export interface InterruptedResponse {
  kind: "stopped" | "disconnected" | "failed";
  detail?: string;
  retry?: { text: string; uploads: ChatUploadResponse[] };
}

/** One assistant turn, from the question to the answer in the history. */
export type ChatTurn =
  | { kind: "idle" }
  | { kind: "submitting"; stream: StudioChatStreamState }
  | { kind: "streaming"; stream: StudioChatStreamState }
  /** Answered in full; null once the history was read and has the answer. */
  | { kind: "settling"; stream: StudioChatStreamState | null }
  /** Answered, but the history could not be read: what was streamed stays. */
  | { kind: "finished"; stream: StudioChatStreamState }
  | {
      kind: "interrupted";
      stream: StudioChatStreamState;
      interrupted: InterruptedResponse;
    };

const every: readonly ChatTurn["kind"][] = [
  "idle",
  "submitting",
  "streaming",
  "settling",
  "finished",
  "interrupted",
];

export const chatTurnMachine: StateMachine<
  ChatTurn["kind"],
  "submit" | "accept" | "settle" | "finish" | "interrupt" | "reset"
> = defineStateMachine({
  name: "chat turn",
  initial: ["idle"],
  states: every,
  steps: {
    /** A new question supersedes a turn still under way. */
    submit: { from: every, to: "submitting" },
    accept: { from: ["submitting"], to: "streaming" },
    settle: { from: ["streaming", "settling"], to: "settling" },
    finish: { from: ["settling"], to: "finished" },
    interrupt: { from: ["submitting", "streaming"], to: "interrupted" },
    /** The history has the answer, or the conversation was left. */
    reset: { from: every, to: "idle" },
  },
});

export function turnUnderWay(turn: ChatTurn): boolean {
  return ["submitting", "streaming", "settling"].includes(turn.kind);
}

/** The turn with more of its answer; one that ended stays as it is. */
export function withStream(
  turn: ChatTurn,
  stream: StudioChatStreamState,
): ChatTurn {
  return turn.kind === "submitting" || turn.kind === "streaming"
    ? { ...turn, stream }
    : turn;
}

/** A turn whose request is over: what the history does not show yet stays. */
export function endedTurn(turn: ChatTurn): ChatTurn {
  const stream = turn.kind === "settling" ? turn.stream : undefined;
  if (stream === undefined) return turn;
  return stream
    ? stepped(chatTurnMachine, turn, "finish", { kind: "finished", stream })
    : stepped(chatTurnMachine, turn, "reset", { kind: "idle" });
}
