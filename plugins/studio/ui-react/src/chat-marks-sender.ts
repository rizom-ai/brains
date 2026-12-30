import {
  ChatApiError,
  type ChatClient,
  type ChatContinuity,
} from "@brains/contracts/chat";
import { marksSendingMachine, type MarksSending } from "./chat-marks-machine";
import type { ChatMark, UnsentMarks } from "./chat-marks-unsent";
import { ChatRecovery } from "./chat-recovery";

export interface ChatMarksSenderInput {
  owner: string;
  unsent: UnsentMarks;
  sync: ChatClient["syncChat"];
  /** What the brain has, once it knows every mark made here. */
  show: (kept: ChatContinuity) => void;
}

/** Tells the brain what a person marked, while Chat is open. */
export class ChatMarksSender {
  private state: MarksSending = "resting";
  private readonly recovery = new ChatRecovery();
  private readonly input: ChatMarksSenderInput;

  constructor(input: ChatMarksSenderInput) {
    this.input = input;
  }

  mark(mark: ChatMark): void {
    this.input.unsent.add(mark);
    void this.send();
  }

  /** Send what waits, and read what the brain has. */
  look = (): void => {
    this.recovery.reset();
    void this.send();
  };

  stop(): void {
    this.step("stop");
    this.recovery.reset();
  }

  private async send(): Promise<void> {
    if (!this.step("send")) return;
    try {
      await this.sendAll();
      this.step("rest");
    } catch (cause) {
      const again =
        this.state === "sending" &&
        this.recovery.schedule(cause, () => void this.send());
      this.step(again ? "wait" : "rest");
    }
  }

  private async sendAll(): Promise<void> {
    const { owner, unsent, sync, show } = this.input;
    const mark = unsent.first();
    const kept = await sync({ ...mark, expectedUserId: owner }).catch(
      (cause: unknown) => {
        if (mark && isNeverTaken(cause)) return undefined;
        throw cause;
      },
    );
    if (mark) unsent.sent(mark);
    if (this.state !== "sending") return;
    this.recovery.reset();
    if (kept && !unsent.first()) show(kept);
    else await this.sendAll();
  }

  private step(step: Parameters<typeof marksSendingMachine.next>[1]): boolean {
    const next = marksSendingMachine.next(this.state, step);
    if (next) this.state = next;
    return next !== undefined;
  }
}

/** The brain cannot read it, so it must not hold up the ones after it. */
function isNeverTaken(cause: unknown): boolean {
  return cause instanceof ChatApiError && cause.status === 400;
}
