/** @jsxImportSource react */
import { Button, ConfirmDialog } from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import { useState, type ReactElement } from "react";
import type { OtherBrainsDisclosure } from "../../src/other-brains";
import { useStudioApi } from "./studio-api-context";
import { fieldStyles as f } from "./studio-fields.styles";
import { StudioStatus } from "./studio-status";
import { errorMessage } from "./ui-utils";

/**
 * Says an entry was written from what other brains shared, which keeps it
 * from every other brain and from public pages, and lets an Admin end that.
 */
export function OtherBrains({
  entity,
  dirty,
  onCleared,
}: {
  entity: OtherBrainsDisclosure & {
    entityType: string;
    id: string;
    contentHash: string;
  };
  dirty: boolean;
  onCleared: () => void;
}): ReactElement | null {
  const api = useStudioApi();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  async function clear(): Promise<void> {
    if (!entity.fromBrains) return;
    setBusy(true);
    setError(undefined);
    try {
      await api.sharing.clearFromBrains({
        entityType: entity.entityType,
        id: entity.id,
        contentHash: entity.contentHash,
        fromBrains: entity.fromBrains,
      });
      onCleared();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
      setAsking(false);
    }
  }
  if (!entity.fromBrains?.length) return null;
  const brains = entity.fromBrains.join(", ");
  return (
    <div {...stylex.props(f.field)}>
      <StudioStatus>
        Written from content {brains} shared with this brain. Other brains and
        public pages cannot read it.
      </StudioStatus>
      {entity.canClearFromBrains && (
        <div {...stylex.props(f.assist)}>
          <Button
            type="button"
            variant="outline"
            size="xs"
            disabled={dirty || busy}
            title={dirty ? "Save your edits first" : undefined}
            onClick={() => setAsking(true)}
          >
            Allow sharing
          </Button>
          {error && (
            <StudioStatus inline tone="error">
              {error}
            </StudioStatus>
          )}
        </div>
      )}
      {asking && (
        <ConfirmDialog
          title="Allow this to be shared?"
          titleId="clear-from-brains"
          mark="!"
          cancelLabel="Keep it here"
          confirmLabel="Allow sharing"
          pending={busy}
          onCancel={() => setAsking(false)}
          onConfirm={() => void clear()}
        >
          <p>
            It may repeat what {brains} shared with this brain only. Its
            visibility alone will then decide which brains and pages read it.
          </p>
        </ConfirmDialog>
      )}
    </div>
  );
}
