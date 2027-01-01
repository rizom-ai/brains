/** @jsxImportSource react */
import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import * as stylex from "@stylexjs/stylex";
import { saveStyles as s } from "./studio-save.styles";
import { StudioStatus } from "./studio-status";
import type { GitSyncState } from "./api";
import { Button, ConfirmDialog } from "@brains/app-ui-react";
import { saveUnderWay } from "./editor-save-machine";
import { STUDIO_SAVE_REASON_ID } from "./editor-save-rule";
import type { SaveState } from "./editor-workflow";

export function SaveStateNotice(props: {
  state: SaveState;
  onRevealField?: (field: HTMLElement) => void;
  conflictActions?: ReactNode;
}): ReactElement | null {
  const { state } = props;
  const summary = useRef<HTMLDivElement>(null);
  const firstField = (): HTMLElement | undefined =>
    summary.current
      ?.closest("form")
      ?.querySelector<HTMLElement>("[data-studio-invalid-field]") ?? undefined;
  const [hasField, setHasField] = useState(false);
  // A conflict card can fold to its title, so it never stays over the fields
  // being compared.
  const [folded, setFolded] = useState(false);
  // A field underneath the notice must still scroll into view on Tab.
  const conflict = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const card = conflict.current;
    const form = card?.closest("form");
    if (!card || !form) return;
    const observer = new window.ResizeObserver(() => {
      // Keep the same 12px gap above the card as below it.
      form.style.setProperty(
        "--studio-conflict-space",
        `${card.offsetHeight + 24}px`,
      );
    });
    observer.observe(card);
    return (): void => {
      observer.disconnect();
      form.style.removeProperty("--studio-conflict-space");
    };
  }, [state.kind]);
  useLayoutEffect(() => {
    if (state.kind === "error" && state.issues?.length) {
      const first = firstField();
      setHasField(Boolean(first));
      if (!first) summary.current?.focus();
    }
  }, [state]);
  if (state.kind === "saved") {
    return state.noop ? (
      <StudioStatus tone="good" save>
        No changes — already saved.
      </StudioStatus>
    ) : (
      <StudioStatus tone="good" save>
        Saved.
      </StudioStatus>
    );
  }
  if (state.kind === "conflict") {
    return (
      <section
        {...stylex.props(s.conflict)}
        role="alert"
        ref={conflict}
        data-studio-conflict=""
      >
        <div {...stylex.props(s.conflictHead)}>
          <h4 {...stylex.props(s.conflictTitle)}>
            This entry changed elsewhere
          </h4>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={!folded}
            onClick={() => setFolded(!folded)}
          >
            {folded ? "Show" : "Hide"}
          </Button>
        </div>
        {!folded && (
          <>
            <p {...stylex.props(s.conflictCopy)}>{state.message}</p>
            {props.conflictActions}
          </>
        )}
      </section>
    );
  }
  if (state.kind === "error" || state.kind === "unconfirmed") {
    const unconfirmed = state.kind === "unconfirmed";
    const issues = unconfirmed ? undefined : state.issues;
    return (
      <div
        {...stylex.props(s.validationSummary)}
        ref={summary}
        id={issues?.length ? STUDIO_SAVE_REASON_ID : undefined}
        tabIndex={-1}
        role="group"
        data-save-unconfirmed={unconfirmed ? true : undefined}
        aria-label={unconfirmed ? "Save not confirmed" : "Save failed"}
      >
        {issues?.length ? (
          <div {...stylex.props(s.validationActions)}>
            <StudioStatus tone="error">
              {issues.length === 1
                ? "Not saved."
                : `Not saved. Review ${issues.length} errors.`}{" "}
              Your edits are still here.
            </StudioStatus>
            {hasField && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const field = firstField();
                  if (!field) return;
                  props.onRevealField?.(field);
                  requestAnimationFrame(() => {
                    if (field.isConnected)
                      (
                        field.querySelector<HTMLElement>(
                          '[aria-invalid="true"]:not(:disabled)',
                        ) ?? field
                      ).focus();
                  });
                }}
              >
                {issues.length === 1 ? "Review field" : "Review first field"}
              </Button>
            )}
          </div>
        ) : (
          <StudioStatus tone="error" save>
            {state.message}
          </StudioStatus>
        )}
        {issues && issues.length > 0 && (!hasField || issues.length > 1) && (
          <details open={!hasField}>
            <summary>Review last save errors ({issues.length})</summary>
            <div
              {...stylex.props(s.validationDetails)}
              tabIndex={0}
              role="region"
              aria-label="Save validation errors"
            >
              <p>
                Correct the affected fields, then save again. Fields that are
                read-only here must be corrected through their owning tool.
              </p>
              <ul>
                {issues.map((issue, index) => (
                  <li key={index}>
                    {issue.path.length ? `${issue.path.join(".")}: ` : ""}
                    {issue.message}
                  </li>
                ))}
              </ul>
            </div>
          </details>
        )}
      </div>
    );
  }
  return null;
}

export function editorSaveLabel(
  state: SaveState,
  dirty: boolean,
  mode: "create" | "first-save" | "edit" = "edit",
): string {
  if (saveUnderWay(state.kind)) return "Saving…";
  if (state.kind === "conflict") return "Conflict — your changes are not saved";
  if (state.kind === "unconfirmed") return "Save not confirmed";
  if (state.kind === "error") return "Save failed — your changes are not saved";
  // Stored, whatever the form was opened as.
  if (state.kind === "unread") return dirty ? "Unsaved changes" : "Saved";
  if (mode === "create") return "Not created yet";
  if (mode === "first-save") return "Not saved yet";
  return dirty ? "Unsaved changes" : "Saved";
}

export type StationState = "pending" | "active" | "done";

export interface PipelineView {
  db: StationState;
  exported: StationState;
  committed: StationState;
  /** Short ref of the latest commit, for the "last write" readout. */
  commitRef: string | null;
}

/** Derive the entity db → file export → git commit instrument state. */
export function derivePipeline(args: {
  save: SaveState;
  git: GitSyncState | null;
  baselineCommit: string | null;
}): PipelineView {
  const { save, git, baselineCommit } = args;
  const commitRef = git?.lastCommit ? git.lastCommit.slice(0, 7) : null;

  if (saveUnderWay(save.kind)) {
    return {
      db: "active",
      exported: "pending",
      committed: "pending",
      commitRef,
    };
  }
  if (save.kind !== "saved") {
    return {
      db: "pending",
      exported: "pending",
      committed: "pending",
      commitRef,
    };
  }
  if (save.noop) {
    return { db: "done", exported: "done", committed: "done", commitRef };
  }
  if (!git) {
    return { db: "done", exported: "done", committed: "pending", commitRef };
  }
  if (git.hasChanges) {
    return { db: "done", exported: "done", committed: "active", commitRef };
  }
  if (git.lastCommit !== baselineCommit) {
    return { db: "done", exported: "done", committed: "done", commitRef };
  }
  return { db: "done", exported: "active", committed: "pending", commitRef };
}

function Station(props: { state: StationState; label: string }): ReactElement {
  return (
    <span
      {...stylex.props(
        s.station,
        props.state === "done" && s.done,
        props.state === "active" && s.active,
      )}
      data-studio-station={props.state}
    >
      <span
        {...stylex.props(
          s.dot,
          props.state === "done" && s.doneDot,
          props.state === "active" && s.activeDot,
        )}
      />
      {props.label}
    </span>
  );
}

function Track(props: { flowing: boolean }): ReactElement {
  return (
    <span
      {...stylex.props(s.track)}
      data-studio-flowing={props.flowing ? "" : undefined}
      aria-hidden="true"
    >
      <span {...stylex.props(s.flow, props.flowing && s.flowing)} />
    </span>
  );
}

/** The save-pipeline instrument strip: single-writer thesis as UI. */
export function PipelineStations(props: {
  view: PipelineView;
  gitConfigured: boolean;
}): ReactElement {
  const { view, gitConfigured } = props;
  return (
    <span {...stylex.props(s.wrap)}>
      <span {...stylex.props(s.stations)}>
        <Station state={view.db} label="entity db" />
        <Track flowing={view.db === "done" && view.exported === "active"} />
        <Station state={view.exported} label="exported to file" />
        {gitConfigured ? (
          <>
            <Track
              flowing={view.exported === "done" && view.committed === "active"}
            />
            <Station state={view.committed} label="committed" />
          </>
        ) : (
          <span {...stylex.props(s.station, s.noGit)}>no git remote</span>
        )}
      </span>
      {view.commitRef && (
        <span {...stylex.props(s.ref)}>
          last write <b {...stylex.props(s.refValue)}>{view.commitRef}</b>
        </span>
      )}
    </span>
  );
}

export function DeleteDialog(props: {
  /** What the entry is called, as its heading shows it. */
  title: string;
  deleting?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}): ReactElement {
  return (
    <ConfirmDialog
      mark="⌫"
      title="Delete this entry?"
      titleId="delete-title"
      cancelLabel="Keep entry"
      confirmLabel={props.deleting ? "Deleting…" : "Delete entry"}
      pending={props.deleting === true}
      confirmVariant="danger"
      onCancel={props.onCancel}
      onConfirm={props.onConfirm}
    >
      <p>
        This removes “{props.title}” and its file. Earlier versions stay in the
        content history.
      </p>
    </ConfirmDialog>
  );
}
