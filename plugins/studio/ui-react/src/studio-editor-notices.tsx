/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import type { EntityDetail } from "./api-types";
import { editorClassName as editorClass } from "./studio-editor.styles";
import { headStyles } from "./studio-page-head.styles";
import { StudioStatus } from "./studio-status";

/** What to know before editing: frozen, superseded, or read by others too. */
export function StudioEditorNotices(props: {
  entity: EntityDetail;
  /** Shared with readers beyond its audience. */
  additional: boolean;
  openEntity: (entityId: string, entityType: string) => void;
}): ReactElement {
  const { entity, additional, openEntity } = props;
  const { replacement } = entity;
  return (
    <>
      {entity.frozen && (
        <StudioStatus className={editorClass("", headStyles.inset)}>
          Frozen · Make a copy to edit this entry.
        </StudioStatus>
      )}
      {entity.superseded && (
        <StudioStatus className={editorClass("", headStyles.inset)}>
          Superseded · Kept as history.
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
      {(entity.audienceUnknown === true || additional) && (
        <StudioStatus className={editorClass("", headStyles.inset)}>
          {entity.audienceUnknown
            ? "Could not verify who else can read this item."
            : "Shared with additional readers · They will see your edits."}
        </StudioStatus>
      )}
    </>
  );
}
