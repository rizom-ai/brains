/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import type { EntityDetail } from "./api-types";
import { editorClassName as editorClass } from "./studio-editor.styles";
import { headStyles } from "./studio-page-head.styles";
import { StudioStatus } from "./studio-status";

/** What to know before editing: frozen, superseded, held back from everyone,
 * or read by others too. */
export function StudioEditorNotices(props: {
  entity: EntityDetail;
  /** Shared with readers beyond its audience. */
  additional: boolean;
  /** Whether this person may make an entry of the type public. */
  canPublish: boolean;
  openEntity: (entityId: string, entityType: string) => void;
}): ReactElement {
  const { entity, additional, canPublish, openEntity } = props;
  const { replacement } = entity;
  return (
    <>
      {entity.frozen && (
        <StudioStatus className={editorClass("", headStyles.documentNotice)}>
          Frozen · Make a copy to edit this entry.
        </StudioStatus>
      )}
      {entity.superseded && (
        <StudioStatus className={editorClass("", headStyles.documentNotice)}>
          Superseded · Kept as history.{" "}
          {replacement && (
            <Button
              type="button"
              variant="outline"
              onClick={() => openEntity(replacement.id, replacement.entityType)}
            >
              {replacement.entityType === "refined-note"
                ? "Open refined note"
                : "Open replacement"}
            </Button>
          )}
        </StudioStatus>
      )}
      {entity.heldFromPublic && (
        <StudioStatus className={editorClass("", headStyles.documentNotice)}>
          Not on the site · The brain was to write this entry, so what you write
          in it yourself is not shown to everyone.{" "}
          {canPublish
            ? "To show it, set Visibility to Shared and save, then set it to Public and save again."
            : "An Admin can show it."}
        </StudioStatus>
      )}
      {(entity.audienceUnknown === true || additional) && (
        <StudioStatus className={editorClass("", headStyles.documentNotice)}>
          {entity.audienceUnknown
            ? "Could not verify who else can read this item."
            : "Shared with additional readers · They will see your edits."}
        </StudioStatus>
      )}
    </>
  );
}
