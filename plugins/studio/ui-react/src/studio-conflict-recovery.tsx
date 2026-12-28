/** @jsxImportSource react */
import { useEffect, useRef, useState, type ReactElement } from "react";
import * as stylex from "@stylexjs/stylex";
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@brains/app-ui-react";
import { getErrorMessage } from "@brains/utils/error";
import { audienceAcknowledgement, type EntityDetail } from "./api";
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
  const [latest, setLatest] = useState<EntityDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [confirmMine, setConfirmMine] = useState(false);
  /** What saving the kept version does to a public entry, asked before it. */
  const [keptHere, setKeptHere] = useState<string | null>(null);
  const [resolving, setResolving] = useState(false);
  const { conflictId } = props;
  /** Settle the kept version, then reopen on what is stored. */
  const resolve = async (
    action: "apply" | "keep-current",
    keepHere = false,
  ): Promise<void> => {
    if (conflictId === undefined) return;
    setResolving(true);
    setError(null);
    try {
      await api.resolveConflict(conflictId, action, keepHere);
      const stored = await api.fetchEntity(
        props.entity.entityType,
        props.entity.id,
      );
      setConfirm(false);
      setConfirmMine(false);
      setKeptHere(null);
      setOpen(false);
      props.onUseLatest(stored);
    } catch (cause) {
      setConfirm(false);
      setConfirmMine(false);
      setKeptHere(null);
      if (audienceAcknowledgement(cause) !== undefined) {
        setKeptHere(getErrorMessage(cause));
        return;
      }
      setError(
        getErrorMessage(cause, "The conflict could not be resolved") ||
          "The conflict could not be resolved",
      );
    } finally {
      setResolving(false);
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
  useEffect(() => setCopied(false), [localVersion]);
  const copy = async (): Promise<void> => {
    setCopied(false);
    try {
      await navigator.clipboard.writeText(localVersion);
      setCopied(true);
    } catch {
      // Clipboard may be missing or denied; keep a selectable rescue copy.
      setError("Copy unavailable. Select Your version manually.");
      setOpen(true);
    }
  };
  const load = async (): Promise<void> => {
    const generation = ++request.current;
    setLoading(true);
    setLatest(null);
    setError(null);
    try {
      const entity = await api.fetchEntity(
        props.entity.entityType,
        props.entity.id,
      );
      if (request.current === generation) setLatest(entity);
    } catch (cause) {
      if (request.current === generation)
        setError(
          getErrorMessage(cause, "Latest version could not be loaded") ||
            "Latest version could not be loaded",
        );
    } finally {
      if (request.current === generation) setLoading(false);
    }
  };
  return (
    <>
      <div {...stylex.props(styles.actions)}>
        <span ref={trigger}>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setOpen(true);
              void load();
            }}
          >
            Compare changes
          </Button>
        </span>
        <Button type="button" variant="ghost" onClick={() => void copy()}>
          Copy my version
        </Button>
        {/* The two ways out, on the card: each loads the latest version and
            asks before it replaces anything. */}
        {conflictId !== undefined && (
          <Button
            type="button"
            variant="ghost"
            disabled={loading || resolving}
            onClick={() => {
              void load();
              setConfirmMine(true);
            }}
          >
            Keep mine
          </Button>
        )}
        <Button
          type="button"
          disabled={loading || resolving}
          onClick={() => {
            void load();
            setConfirm(true);
          }}
        >
          Use latest version
        </Button>
      </div>
      {copied && (
        <StudioStatus>
          Version copied, including properties and body.
        </StudioStatus>
      )}
      <Dialog
        open={open}
        onOpenChange={(value) => {
          setOpen(value);
          if (!value) {
            setConfirm(false);
            request.current += 1;
            setLoading(false);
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
              onClick={() => void load()}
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
                onClick={() => setConfirmMine(true)}
              >
                Save my version
              </Button>
            )}
            <Button
              type="button"
              disabled={!latest || loading || error !== null}
              onClick={() => setConfirm(true)}
            >
              Use latest version
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {confirm && latest && (
        <ConfirmDialog
          title="Replace your local draft?"
          titleId="replace-conflicted-draft"
          mark="↩"
          cancelLabel="Keep my draft"
          confirmLabel="Replace with latest"
          onCancel={() => setConfirm(false)}
          onConfirm={() => {
            // With a kept version, taking the latest also drops it.
            if (conflictId !== undefined) {
              void resolve("keep-current");
              return;
            }
            props.onUseLatest(latest);
            setConfirm(false);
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
      {confirmMine && latest && (
        <ConfirmDialog
          title="Save your version over the latest?"
          titleId="apply-kept-version"
          mark="↑"
          cancelLabel="Not now"
          confirmLabel="Save over latest"
          onCancel={() => setConfirmMine(false)}
          onConfirm={() => void resolve("apply")}
        >
          <p>
            This replaces the latest saved version with the version you tried to
            save. The latest version's changes are overwritten.
          </p>
        </ConfirmDialog>
      )}
      {keptHere !== null && (
        <ConfirmDialog
          title="Take this entry off the site?"
          titleId="apply-kept-here"
          mark="↑"
          cancelLabel="Not now"
          confirmLabel="Save anyway"
          onCancel={() => setKeptHere(null)}
          onConfirm={() => void resolve("apply", true)}
        >
          <p>{keptHere}</p>
        </ConfirmDialog>
      )}
    </>
  );
}
