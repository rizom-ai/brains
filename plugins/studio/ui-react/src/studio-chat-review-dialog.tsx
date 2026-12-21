/** @jsxImportSource react */
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@brains/app-ui-react";
import { parseConfirmationResponse } from "@brains/utils/confirmation-response";
import type { ReactElement } from "react";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

/**
 * Held back while actions await approval: a message that only says yes or no
 * is pointed at the approval card, and any other message is sent only once
 * the reader agrees it declines every pending action.
 */
export function StudioChatReviewDialog(props: {
  /** The message held back, or null when the dialog is closed. */
  reviewPrompt: string | null;
  sending: boolean;
  uploading: boolean;
  setReviewPrompt: (prompt: string | null) => void;
  submitPrompt: (text: string) => Promise<void>;
}): ReactElement {
  const { reviewPrompt, sending, uploading, setReviewPrompt, submitPrompt } =
    props;
  const decisionText = parseConfirmationResponse(reviewPrompt ?? "");
  return (
    <Dialog
      open={reviewPrompt !== null}
      onOpenChange={(open) => {
        if (!open) setReviewPrompt(null);
      }}
    >
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>
          {decisionText ? "Use the approval card" : "Replace pending requests?"}
        </DialogTitle>
        {decisionText ? (
          <p>
            Use the decision buttons to approve or decline the exact action.
            Your message hasn’t been sent.
          </p>
        ) : (
          <>
            <p>
              Sending this message declines all pending actions you can decide
              in this conversation. A revised action needs fresh approval.
            </p>
            <pre className={chatClass("", chatLayout.source)}>
              {reviewPrompt}
            </pre>
          </>
        )}
        <div className={chatClass("", chatLayout.actions)}>
          <Button
            type="button"
            variant="outline"
            onClick={() => setReviewPrompt(null)}
          >
            Keep editing
          </Button>
          {!decisionText && (
            <Button
              type="button"
              disabled={sending || uploading || reviewPrompt === null}
              onClick={() => {
                const text = reviewPrompt;
                setReviewPrompt(null);
                if (text !== null) void submitPrompt(text);
              }}
            >
              Decline and send
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
