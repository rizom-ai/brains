/** @jsxImportSource react */
import { ConfirmDialog } from "@brains/app-ui-react";
import type { ReactElement } from "react";

/** Asked before leaving Chat with work in it that is not finished. */
export function StudioChatLeaveDialog(props: {
  /** The canvas holds edits that have not synced. */
  dirtyCanvas: boolean | undefined;
  dirtyForm: boolean;
  onStay: () => void;
  onLeave: () => void;
}): ReactElement {
  return (
    <ConfirmDialog
      mark="↩"
      title={
        props.dirtyForm
          ? "Discard unsaved changes on this page?"
          : "Leave this conversation?"
      }
      titleId="chat-navigation-title"
      cancelLabel={props.dirtyForm ? "Keep editing" : "Stay"}
      confirmLabel={props.dirtyForm ? "Discard and continue" : "Leave"}
      confirmVariant="danger"
      onCancel={props.onStay}
      onConfirm={props.onLeave}
    >
      <p>
        {props.dirtyCanvas && (
          <strong>
            Your canvas hasn’t synced. Leaving may lose these edits.{" "}
          </strong>
        )}
        {props.dirtyForm
          ? "Leaving discards your unsaved changes on the page."
          : "Leaving stops the reply here. Completed actions stay in effect and background jobs keep running."}{" "}
        You can resume your Chat draft in this tab. Its text can also sync to
        your account.
      </p>
    </ConfirmDialog>
  );
}
