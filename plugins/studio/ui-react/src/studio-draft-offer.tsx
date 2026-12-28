/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import { editorClassName as editorClass } from "./studio-editor.styles";
import { headStyles } from "./studio-page-head.styles";
import { StudioStatus } from "./studio-status";
import type { DraftRecovery } from "./use-draft-recovery";

/** Offers back the unsaved changes this browser kept for the entry. */
export function StudioDraftOffer(props: {
  recovery: DraftRecovery;
  offer: NonNullable<DraftRecovery["offer"]>;
  docked: boolean;
  saving: boolean;
}): ReactElement {
  const { recovery, offer, docked } = props;
  return (
    <div data-studio-draft-offer="">
      <StudioStatus className={editorClass("", !docked && headStyles.inset)}>
        Unsaved changes from{" "}
        <time dateTime={new Date(offer.savedAt).toISOString()}>
          {new Date(offer.savedAt).toLocaleString(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          })}
        </time>{" "}
        were kept in this browser.{" "}
        <Button
          type="button"
          variant="outline"
          disabled={props.saving}
          onClick={recovery.restore}
        >
          Restore
        </Button>{" "}
        <Button type="button" variant="ghost" onClick={recovery.discard}>
          Discard
        </Button>
      </StudioStatus>
    </div>
  );
}
