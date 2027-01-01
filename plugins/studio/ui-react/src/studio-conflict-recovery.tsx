/** @jsxImportSource react */
import { stepped } from "@brains/utils/state-machine";
import { useEffect, useRef, useState, type ReactElement } from "react";
import * as stylex from "@stylexjs/stylex";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogTitle,
  useAction,
} from "@brains/app-ui-react";
import { getErrorMessage } from "@brains/utils/error";
import { audienceAcknowledgement, type EntityDetail } from "./api";
import {
  conflictRecoveryMachine,
  type ConfirmingRecovery,
  type ConflictRecovery,
  type RecoveryWay,
} from "./conflict-recovery-machine";
import { useStudioApi } from "./studio-api-context";
import { StudioStatus } from "./studio-status";

import { recoveryStyles as styles } from "./studio-recovery.styles";

/** A lossless rescue copy, including metadata that isn't part of a raw body. */
export function rescueVersion(
  frontmatter: Record<string, unknown>,
  body: string,
): string {
  return JSON.stringify({ frontmatter, body }, null, 2);
}

export function StudioConflictRecovery(props: {
  entity: EntityDetail;
  draft: Record<string, unknown>;
  body: string;
  /**
   * The conflict the server keeps this refused save in. With one, the
   * comparison can settle it: save the kept version over the latest, or
   * take the latest and drop the kept version.
   */
  conflictId?: string;
  onUseLatest: (entity: EntityDetail) => void;
}): ReactElement {
  const api = useStudioApi();
  const [open, setOpen] = useState(false);
  const [recovery, setRecovery] = useState<ConflictRecovery>({
    kind: "resting",
    latest: null,
    error: null,
  });
  const copying = useAction();
  const { clear: clearCopy } = copying;
  const { conflictId } = props;
  const loading = recovery.kind === "loading";
  const resolving = recovery.kind === "resolving";
  /** The question on screen, there until what was answered is done. */
  const asked =
    recovery.kind === "resolving"
      ? recovery.asked
      : recovery.kind === "resting" || recovery.kind === "loading"
        ? null
        : recovery;
  const latest = asked
    ? asked.latest
    : recovery.kind === "resting"
      ? recovery.latest
      : null;
  const refused = recovery.kind === "resting" ? recovery.error : null;
  const error = copying.failure ?? refused;
  const move = (
    step: Parameters<typeof conflictRecoveryMachine.next>[1],
    next: ConflictRecovery,
  ): void =>
    setRecovery((current) =>
      stepped(conflictRecoveryMachine, current, step, next),
    );
  const rest = (refusal: string | null = null): void =>
    move("rest", { kind: "resting", latest, error: refusal });
  /** Settle the kept version, then reopen on what is stored. */
  const resolve = async (
    question: ConfirmingRecovery,
    action: "apply" | "keep-current",
    keepHere = false,
  ): Promise<void> => {
    if (
      conflictId === undefined ||
      !conflictRecoveryMachine.can(recovery.kind, "resolve")
    )
      return;
    const generation = ++request.current;
    move("resolve", { kind: "resolving", asked: question });
    try {
      await api.resolveConflict(conflictId, action, keepHere);
      const stored = await api.fetchEntity(
        props.entity.entityType,
        props.entity.id,
      );
      if (request.current !== generation) return;
      rest();
      setOpen(false);
      props.onUseLatest(stored);
    } catch (cause) {
      if (request.current !== generation) return;
      if (audienceAcknowledgement(cause) !== undefined) {
        move("askKeptHere", {
          kind: "confirming-kept-here",
          latest: question.latest,
          message: getErrorMessage(cause),
        });
        return;
      }
      rest(
        getErrorMessage(cause, "The conflict could not be resolved") ||
          "The conflict could not be resolved",
      );
      // The card has no room for why; the comparison shows it.
      setOpen(true);
    }
  };
  const request = useRef(0);
  const trigger = useRef<HTMLSpanElement | null>(null);
  useEffect(
    () => (): void => {
      request.current += 1;
    },
    [],
  );
  const localVersion = rescueVersion(props.draft, props.body);
  useEffect(clearCopy, [localVersion, clearCopy]);
  const copyMine = (): Promise<boolean> => {
    const failed = "Copy unavailable. Select Your version manually.";
    return copying.run(
      async () => {
        try {
          await navigator.clipboard.writeText(localVersion);
        } catch {
          // Clipboard may be missing or denied; keep a selectable rescue copy.
          setOpen(true);
          return { failed };
        }
        return { done: "Version copied, including properties and body." };
      },
      { failed },
    );
  };
  const load = async (way: RecoveryWay): Promise<void> => {
    const generation = ++request.current;
    if (copying.failure) clearCopy();
    move("load", { kind: "loading", way });
    try {
      const entity = await api.fetchEntity(
        props.entity.entityType,
        props.entity.id,
      );
      if (request.current !== generation) return;
      if (way === "latest")
        move("askLatest", { kind: "confirming-latest", latest: entity });
      else if (way === "mine")
        move("askMine", { kind: "confirming-mine", latest: entity });
      else move("rest", { kind: "resting", latest: entity, error: null });
    } catch (cause) {
      if (request.current !== generation) return;
      move("rest", {
        kind: "resting",
        latest: null,
        error:
          getErrorMessage(cause, "Latest version could not be loaded") ||
          "Latest version could not be loaded",
      });
      // The comparison says why, and can try again.
      setOpen(true);
    }
  };
  return (
    <>
      <div {...stylex.props(styles.actions)}>
        <span ref={trigger}>
          <Button
            type="button"
            onClick={() => {
              setOpen(true);
              void load("compare");
            }}
          >
            Compare changes
          </Button>
        </span>
        <Button type="button" variant="ghost" onClick={() => void copyMine()}>
          Copy my version
        </Button>
        {/* The two ways out, on the card: each loads the latest version and
            asks before it replaces anything. */}
        {conflictId !== undefined && (
          <Button
            type="button"
            variant="ghost"
            disabled={loading || resolving}
            onClick={() => void load("mine")}
          >
            Keep mine
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          disabled={loading || resolving}
          onClick={() => void load("latest")}
        >
          Replace my draft with latest…
        </Button>
      </div>
      {copying.state.kind === "done" && (
        <StudioStatus>{copying.state.said}</StudioStatus>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value && !resolving) {
            request.current += 1;
            rest();
          }
        }}
      >
        <DialogContent
          aria-describedby="conflict-comparison-description"
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            trigger.current?.querySelector("button")?.focus();
          }}
        >
          <DialogTitle>Compare changes</DialogTitle>
          <p id="conflict-comparison-description">
            Your draft is unchanged. Review both versions before choosing to
            replace it.
          </p>
          {conflictId !== undefined && (
            <p>Admins can also review this conflict in their Inbox.</p>
          )}
          {error && <StudioStatus tone="error">{error}</StudioStatus>}
          <div {...stylex.props(styles.versions)}>
            <label>
              Your version
              <textarea
                {...stylex.props(styles.version)}
                readOnly
                value={localVersion}
              />
            </label>
            <label>
              Latest saved version
              <textarea
                {...stylex.props(styles.version)}
                readOnly
                value={
                  latest
                    ? rescueVersion(latest.frontmatter, latest.body)
                    : "Not loaded"
                }
              />
            </label>
          </div>
          <div {...stylex.props(styles.actions)}>
            <Button
              type="button"
              variant="ghost"
              disabled={loading}
              onClick={() => void load("compare")}
            >
              {loading ? "Loading latest…" : "Retry latest"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Keep editing my version
            </Button>
            {conflictId !== undefined && (
              <Button
                type="button"
                variant="ghost"
                disabled={!latest || loading || resolving}
                onClick={() => {
                  if (latest)
                    move("askMine", { kind: "confirming-mine", latest });
                }}
              >
                Save my version
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              disabled={!latest || loading || error !== null}
              onClick={() => {
                if (latest)
                  move("askLatest", { kind: "confirming-latest", latest });
              }}
            >
              Replace my draft with latest…
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {asked?.kind === "confirming-latest" && (
        <ConfirmDialog
          title="Replace your local draft?"
          titleId="replace-conflicted-draft"
          mark="↩"
          cancelLabel="Keep my draft"
          confirmLabel="Replace with latest"
          pending={resolving}
          onCancel={() => rest()}
          onConfirm={() => {
            // With a kept version, taking the latest also drops it.
            if (conflictId !== undefined) {
              void resolve(asked, "keep-current");
              return;
            }
            props.onUseLatest(asked.latest);
            rest();
            setOpen(false);
          }}
        >
          <p>
            This discards your local edits. Copy your version first if you want
            to keep it.{" "}
            {conflictId !== undefined
              ? "This also dismisses the conflict without changing the saved entry."
              : "Nothing is written to the server."}
          </p>
        </ConfirmDialog>
      )}
      {asked?.kind === "confirming-mine" && (
        <ConfirmDialog
          title="Save your version over the latest?"
          titleId="apply-kept-version"
          mark="↑"
          cancelLabel="Not now"
          confirmLabel="Save over latest"
          pending={resolving}
          onCancel={() => rest()}
          onConfirm={() => void resolve(asked, "apply")}
        >
          <p>
            This replaces the latest saved version with the version you tried to
            save. The latest version's changes are overwritten.
          </p>
        </ConfirmDialog>
      )}
      {asked?.kind === "confirming-kept-here" && (
        <ConfirmDialog
          title="Take this entry off the site?"
          titleId="apply-kept-here"
          mark="↑"
          cancelLabel="Not now"
          confirmLabel="Save anyway"
          pending={resolving}
          onCancel={() => rest()}
          onConfirm={() => void resolve(asked, "apply", true)}
        >
          <p>{asked.message}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
