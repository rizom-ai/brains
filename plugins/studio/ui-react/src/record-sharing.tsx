/** @jsxImportSource react */
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  useAction,
} from "@brains/app-ui-react";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import type {
  RecordSharingPanel,
  RecordSharingRequest,
} from "../../src/record-sharing";
import type { EntitySummary } from "./api";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";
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

function memberCount(members: readonly string[]): string {
  return members.length === 1 ? "1 member" : `${members.length} members`;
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

/** A request that got no answer may have been carried out. Sent again, it is
 * the same operation. */
interface FailedRequest {
  text: string;
  request: RecordSharingRequest;
}
const RETRY = "retry";

export function RecordSharing({
  entity,
  dirty,
  onChange,
  onWritten,
}: {
  entity: EntitySummary & { contentHash: string };
  dirty: boolean;
  onChange: (shared: boolean) => void;
  /** The panel closed over a newer version than `entity`: a record names its
   * groups, so sharing with one writes it. */
  onWritten: () => void;
}): ReactElement {
  const api = useStudioApi();
  const [open, setOpen] = useState(false);
  /** `open` as it is when an answer comes. */
  const isShown = useRef(false);
  const show = (next: boolean): void => {
    isShown.current = next;
    setOpen(next);
  };
  /** Who may read it, as the last answered request reported. */
  const [panel, setPanel] = useState<RecordSharingPanel>();
  const [selected, setSelected] = useState("");
  /** Ends with what to tell, or with the request to send again as it was. */
  const sending = useAction<string | ReactElement, FailedRequest>();
  const busy = sending.running;
  const { failure } = sending;
  const isRetrying =
    sending.state.kind === "running" && sending.state.what === RETRY;
  const target = {
    entityType: entity.entityType,
    id: entity.id,
    contentHash: panel?.contentHash ?? entity.contentHash,
  };
  // The type's own name and form come with the prepared panel.
  const file = panel?.file ?? false;
  const noun = panel?.label.toLowerCase() ?? "item";
  const isPublic =
    (panel?.visibility ?? entity.frontmatter["visibility"]) === "public";
  const chosenGroup = panel?.groups.find(
    (group) => `group:${group.groupId}` === selected,
  );
  const send = (input: RecordSharingRequest, what?: string): Promise<boolean> =>
    sending.run(
      async () => {
        const updated = await api.sharing.manageRecordSharing(input);
        setPanel(updated);
        setSelected("");
        onChange(updated.additional);
        // Closed before the answer came: closing could not tell of it.
        if (!isShown.current && updated.contentHash !== entity.contentHash)
          onWritten();
        const done = noticeOf(input, updated);
        return done ? { done } : undefined;
      },
      {
        failed: (cause) => ({ text: errorMessage(cause), request: input }),
        what,
      },
    );
  function noticeOf(
    input: RecordSharingRequest,
    updated: RecordSharingPanel,
  ): string | ReactElement | undefined {
    const group = updated.groupReaders.find(
      (reader) => reader.grantId === updated.changedGrantId,
    );
    if (input.action === "grant-group" && group)
      return updated.notified ? (
        `Shared with ${group.name}. Members with a verified channel were sent a private notice.`
      ) : (
        <>
          {updated.notified === false
            ? `Shared with ${group.name}, no one notified.`
            : "Already shared. No new notice was sent."}{" "}
          Send its members this sign-in link:{" "}
          <a href={api.sharing.sharedWithMeHref()}>Library → Shared with me</a>.
        </>
      );
    if (
      input.action === "grant" &&
      updated.readers.some(
        (reader) => reader.grantId === updated.changedGrantId,
      )
    )
      return updated.notified ? (
        "Shared. A private notice was sent."
      ) : (
        <>
          {updated.notified === false
            ? "Shared, not notified."
            : "Already shared. No new notice was sent."}{" "}
          Send the reader this sign-in link:{" "}
          <a href={api.sharing.sharedWithMeHref()}>Library → Shared with me</a>.
        </>
      );
    if (input.action === "revoke") {
      const ended = panel?.groupReaders.find(
        (reader) => reader.grantId === input.grantId,
      );
      return ended
        ? `${ended.name} no longer reads this. Individual access and access by role are unchanged.`
        : "Individual access removed. Access by role is unchanged.";
    }
    return undefined;
  }
  return (
    <>
      <Button
        type="button"
        variant="outline"
        disabled={dirty || busy}
        title={dirty ? "Save your edits before sharing" : "Manage read access"}
        onClick={() => {
          show(true);
          setPanel(undefined);
          void send({ ...target, action: "prepare" });
        }}
      >
        Share
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          show(next);
          if (!next && target.contentHash !== entity.contentHash) onWritten();
        }}
      >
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
          {busy && <StudioStatus tone="busy">Checking access…</StudioStatus>}
          {failure && <StudioStatus tone="error">{failure.text}</StudioStatus>}
          {(failure ?? isRetrying) && (
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => failure && void send(failure.request, RETRY)}
            >
              Try again
            </Button>
          )}
          {panel && !failure && !isRetrying && (
            <>
              {!isPublic &&
                (panel.candidates.length || panel.groups.length ? (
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
                      {panel.groups.length > 0 && (
                        <optgroup label="Groups">
                          {panel.groups.map((group) => (
                            <option
                              key={group.groupId}
                              value={`group:${group.groupId}`}
                            >
                              {group.name} · {memberCount(group.members)}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {panel.candidates.length > 0 && (
                        <optgroup label="People">
                          {panel.candidates.map((person) => (
                            <option
                              key={person.personId}
                              value={`person:${person.personId}`}
                            >
                              {person.name} · {person.role}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>
                    <Button
                      type="button"
                      disabled={busy || !selected}
                      onClick={() => {
                        const confirmed = {
                          ...target,
                          confirmation: panel.confirmation,
                          operationId: crypto.randomUUID(),
                        };
                        void send(
                          chosenGroup
                            ? {
                                ...confirmed,
                                action: "grant-group",
                                groupId: chosenGroup.groupId,
                              }
                            : {
                                ...confirmed,
                                action: "grant",
                                personId: selected.slice("person:".length),
                              },
                        );
                      }}
                    >
                      Share · Can read
                    </Button>
                  </div>
                ) : (
                  <p className={cx("", s.intro)}>
                    No other active accounts need access.
                  </p>
                ))}
              {chosenGroup && (
                <p role="status" className={cx("", s.note)}>
                  {chosenGroup.members.length
                    ? `In ${chosenGroup.name} now: ${chosenGroup.members.join(", ")}.`
                    : `No one is in ${chosenGroup.name} yet.`}{" "}
                  Anyone added to {chosenGroup.name} later can read this too.
                </p>
              )}
              {!isPublic && (
                <p className={cx("", s.note)}>
                  Not listed? Invite them as Public in Settings → People →
                  Invitations. Share here after they set up a passkey.
                </p>
              )}
              {(panel.readers.length > 0 || panel.groupReaders.length > 0) && (
                <AccountRows>
                  {panel.groupReaders.map((group) => (
                    <AccountRow
                      key={group.grantId}
                      name={group.name}
                      detail={`Group · Can read · ${group.members.join(", ") || "no members yet"}`}
                      action={
                        <Button
                          type="button"
                          variant="ghost"
                          disabled={busy}
                          aria-label={`Remove access for ${group.name}`}
                          onClick={() =>
                            void send({
                              ...target,
                              action: "revoke",
                              confirmation: panel.confirmation,
                              operationId: crypto.randomUUID(),
                              grantId: group.grantId,
                            })
                          }
                        >
                          Remove
                        </Button>
                      }
                    />
                  ))}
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
          {sending.state.kind === "done" && (
            <StudioStatus tone="good">{sending.state.said}</StudioStatus>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
