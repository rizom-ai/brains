/** @jsxImportSource react */
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@brains/app-ui-react";
import { useState, type ReactElement, type ReactNode } from "react";
import type {
  RecordSharingPanel,
  RecordSharingRequest,
} from "../../src/record-sharing";
import type { EntitySummary } from "./api";
import { useStudioApi } from "./studio-api-context";
import {
  accountClass as cx,
  accountStyles as s,
} from "./studio-account.styles";
import { AccountRow, AccountRows } from "./account/account-primitives";
import { entityTitle, errorMessage } from "./ui-utils";

/**
 * Whether a record is shared with additional readers: what its sharing panel
 * last reported for this version of the record, else what it loaded with. A
 * newer version starts again from what it loaded with.
 */
export function useSharingState(
  record: object | undefined,
  loadedAudience: string | undefined,
): { additional: boolean; setAdditional: (additional: boolean) => void } {
  const [reported, setReported] = useState<{
    record: object;
    additional: boolean;
  }>();
  return {
    additional:
      reported && reported.record === record
        ? reported.additional
        : Boolean(loadedAudience),
    setAdditional: (additional): void => {
      if (record) setReported({ record, additional });
    },
  };
}

/** A save refused over additional readers: confirm it once access is reviewed. */
export function AudienceReviewDialog({
  titleId,
  confirmLabel,
  onCancel,
  onConfirm,
  children,
}: {
  titleId: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  children: ReactNode;
}): ReactElement {
  return (
    <ConfirmDialog
      title="Review access before saving"
      titleId={titleId}
      mark="!"
      cancelLabel="Keep editing"
      confirmLabel={confirmLabel}
      confirmVariant="danger"
      pending={false}
      onCancel={onCancel}
      onConfirm={onConfirm}
    >
      {children}
    </ConfirmDialog>
  );
}

export function RecordSharing({
  entity,
  dirty,
  onChange,
}: {
  entity: EntitySummary & { contentHash: string };
  dirty: boolean;
  onChange: (shared: boolean) => void;
}): ReactElement {
  const api = useStudioApi();
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<RecordSharingPanel>();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState<RecordSharingRequest>();
  const [notice, setNotice] = useState<string | ReactElement>();
  const target = {
    entityType: entity.entityType,
    id: entity.id,
    contentHash: entity.contentHash,
  };
  // The type's own name and form come with the prepared panel.
  const file = panel?.file ?? false;
  const noun = panel?.label.toLowerCase() ?? "item";
  const isPublic =
    (panel?.visibility ?? entity.frontmatter["visibility"]) === "public";
  async function send(input: RecordSharingRequest): Promise<void> {
    setBusy(true);
    setError(undefined);
    setNotice(undefined);
    try {
      const updated = await api.manageRecordSharing(input);
      setPanel(updated);
      setSelected("");
      setRetry(undefined);
      onChange(updated.additional);
      if (
        input.action === "grant" &&
        updated.readers.some(
          (reader) => reader.grantId === updated.changedGrantId,
        )
      )
        setNotice(
          updated.notified ? (
            "Shared. A private notice was sent."
          ) : (
            <>
              {updated.notified === false
                ? "Shared, not notified."
                : "Already shared. No new notice was sent."}{" "}
              Send the reader this sign-in link:{" "}
              <a href={api.sharedWithMeHref()}>Library → Shared with me</a>.
            </>
          ),
        );
      if (input.action === "revoke")
        setNotice("Individual access removed. Access by role is unchanged.");
    } catch (error) {
      setError(errorMessage(error));
      setRetry(input);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={dirty || busy}
        title={dirty ? "Save your edits before sharing" : "Manage read access"}
        onClick={() => {
          setOpen(true);
          setPanel(undefined);
          setRetry(undefined);
          void send({ ...target, action: "prepare" });
        }}
      >
        Share
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              Share “{panel?.title ?? entityTitle(entity)}”
            </DialogTitle>
            <DialogDescription>
              {isPublic
                ? `Anyone can read this ${noun}. Removing individual access does not make it private.`
                : file
                  ? "Readers can see the title and download this file as stored, including any details saved inside it, such as its author or location. Removing access cannot recall downloaded copies. Replacing the file ends sharing."
                  : `Readers can see this ${noun} and future edits. They cannot edit it or grant access to anyone else.`}
            </DialogDescription>
          </DialogHeader>
          {busy && <p role="status">Checking access…</p>}
          {error && <p role="alert">{error}</p>}
          {retry && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => void send(retry)}
            >
              Try again
            </Button>
          )}
          {panel && !retry && (
            <>
              {!isPublic &&
                (panel.candidates.length ? (
                  <div className={cx("", s.inline)}>
                    <select
                      aria-label="Reader"
                      className={cx("", s.picker)}
                      disabled={busy}
                      value={selected}
                      onChange={(event) =>
                        setSelected(event.currentTarget.value)
                      }
                    >
                      <option value="">Choose a reader…</option>
                      {panel.candidates.map((person) => (
                        <option key={person.personId} value={person.personId}>
                          {person.name} · {person.role}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      disabled={busy || !selected}
                      onClick={() =>
                        void send({
                          ...target,
                          action: "grant",
                          confirmation: panel.confirmation,
                          operationId: crypto.randomUUID(),
                          personId: selected,
                        })
                      }
                    >
                      Share · Can read
                    </Button>
                  </div>
                ) : (
                  <p className={cx("", s.intro)}>
                    No other active accounts need access.
                  </p>
                ))}
              {!isPublic && (
                <p className={cx("", s.note)}>
                  Not listed? Invite them as Public in Administration →
                  Invitations. Share here after they set up a passkey.
                </p>
              )}
              {panel.readers.length > 0 && (
                <AccountRows>
                  {panel.readers.map((person) => (
                    <AccountRow
                      key={person.grantId}
                      name={person.name}
                      detail={`Can read · ${person.role}`}
                      action={
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Remove access for ${person.name}`}
                          onClick={() =>
                            void send({
                              ...target,
                              action: "revoke",
                              confirmation: panel.confirmation,
                              operationId: crypto.randomUUID(),
                              grantId: person.grantId,
                            })
                          }
                        >
                          Remove
                        </Button>
                      }
                    />
                  ))}
                </AccountRows>
              )}
            </>
          )}
          {notice && (
            <p role="status" className={cx("", s.note)}>
              {notice}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
