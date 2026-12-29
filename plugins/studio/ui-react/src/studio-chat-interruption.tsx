/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import type { InterruptedResponse } from "./chat-turn-machine";
import type { StudioChatDraft } from "./studio-chat-drafts";

const INTERRUPTION_LABELS: Record<
  InterruptedResponse["kind"] | "unconfirmed",
  string
> = {
  unconfirmed: "Earlier message not confirmed",
  stopped: "Stopped",
  disconnected: "Connection lost",
  failed: "Response failed",
};

/**
 * Why a response ended early, and — when the request can be sent again — a
 * way to put it back in the composer for review rather than resending it.
 */
export function StudioChatInterruption(props: {
  interrupted:
    | InterruptedResponse
    | { kind: "unconfirmed"; detail?: never; retry?: never };
  recovery?: StudioChatDraft | undefined;
  /** The composer holds text or uploads a restored request would replace. */
  draftPending: boolean;
  /** Restoring waits while a response is sending or an upload runs. */
  restoreBlocked: boolean;
  onRestore: (retry: NonNullable<InterruptedResponse["retry"]>) => void;
}): ReactElement {
  const { interrupted } = props;
  const retry = interrupted.retry ?? props.recovery;
  return (
    <section
      className={chatClass("studio-chat-interruption", chatLayout.empty)}
      role={interrupted.kind === "stopped" ? "status" : "alert"}
      aria-atomic="true"
    >
      <strong>{INTERRUPTION_LABELS[interrupted.kind]}</strong>
      {interrupted.kind !== "unconfirmed" && (
        <p>
          Any received text is kept here. Stopping the response does not undo
          completed actions; the server may still be working.
        </p>
      )}
      {interrupted.detail && <p>{interrupted.detail}</p>}
      {retry && (
        <>
          <p>
            Sending again may repeat completed actions. Review the request
            before sending.
          </p>
          <Button
            type="button"
            variant="ghost"
            disabled={props.restoreBlocked || props.draftPending}
            onClick={() => {
              if (props.restoreBlocked || props.draftPending) return;
              props.onRestore(retry);
            }}
          >
            Review retry in composer
          </Button>
          {props.draftPending && (
            <p>
              Your composer draft is unchanged. Send or clear it before
              restoring this request.
            </p>
          )}
        </>
      )}
    </section>
  );
}
