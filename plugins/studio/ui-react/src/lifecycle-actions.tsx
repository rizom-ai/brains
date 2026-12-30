import { stepped } from "@brains/utils/state-machine";
import { useEffect, useState, type ReactElement } from "react";
import * as stylex from "@stylexjs/stylex";
import { lifecycleStyles as s } from "./studio-lifecycle.styles";
import { typographyStyles } from "./studio-typography.styles";
import { StudioStatus } from "./studio-status";
import type {
  LifecycleStepRequest,
  LifecycleStepResult,
  StudioWorkspaceInfo,
} from "./api";
import { Button, ConfirmDialog, toneText } from "@brains/app-ui-react";
import {
  stepProgressMachine,
  type EntryStep,
  type StepConfirmation,
  type StepProgress,
} from "./lifecycle-step-machine";
import { errorMessage } from "./ui-utils";

/** An entry type's states and steps, as the workspace that moves it declares. */
export type EntryLifecycle = NonNullable<StudioWorkspaceInfo["lifecycle"]>;

/** Asks the open entry to take its primary step, as ⌘K does. */
export const TAKE_PRIMARY_STEP_EVENT = "studio:take-primary-step";

export function StepConfirmationDialog(props: {
  stepLabel: string;
  title: string;
  /** What the step will do, as its workspace prepared it. */
  summary: string;
  confirming: boolean;
  error?: string | null;
  onReview?: (() => void) | undefined;
  unsaved?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}): ReactElement {
  const review = props.error && !props.unsaved ? props.onReview : undefined;
  const reviewLabel = props.confirming ? "Loading…" : "Review again";
  const confirmLabel = props.confirming ? "Working…" : "Confirm";
  return (
    <ConfirmDialog
      mark={props.error ? "!" : "↑"}
      title={
        props.error
          ? `Review ${props.title}`
          : `${props.stepLabel}: ${props.title}?`
      }
      titleId="step-confirm-title"
      actionStyle={s.dialogAction}
      cancelLabel={props.error && props.onReview ? "Close" : "Review again"}
      confirmLabel={props.error ? (review ? reviewLabel : null) : confirmLabel}
      pending={props.confirming}
      confirmVariant="primary"
      onCancel={props.onCancel}
      onConfirm={review ?? props.onConfirm}
    >
      {props.error ? (
        <>
          <StudioStatus tone="error">{props.error}</StudioStatus>
          <p>
            {props.unsaved
              ? "Resolve your unsaved changes before reviewing again."
              : review
                ? "Load the latest saved version to check its status before trying again."
                : "Check the entry’s status before trying again."}
          </p>
        </>
      ) : (
        <p {...stylex.props(s.confirmation)}>{props.summary}</p>
      )}
    </ConfirmDialog>
  );
}

/**
 * Where the saved entry stands on its type's lifecycle, and the steps open
 * from there. The path and the steps are the workspace's declaration; the
 * shell refuses a step the entry's state does not allow.
 */
export function LifecycleActions(props: {
  entityType: string;
  entityId: string;
  title: string;
  lifecycle: EntryLifecycle;
  state: string;
  unsaved: boolean;
  /** Fields its type needs to move on that the saved entry leaves empty. */
  missing?: readonly string[] | undefined;
  needsPublicAccess?: boolean;
  onStep: (request: LifecycleStepRequest) => Promise<LifecycleStepResult>;
  /** Read the latest entry after a prepared confirmation fails. */
  onReview?: () => Promise<void>;
}): ReactElement {
  const [progress, setProgress] = useState<StepProgress>({ kind: "resting" });
  const move = (
    step: Parameters<typeof stepProgressMachine.next>[1],
    next: StepProgress,
  ): void =>
    setProgress((now) => stepped(stepProgressMachine, now, step, next));
  const confirmation = "token" in progress ? progress : undefined;
  const busy =
    progress.kind === "taking" ||
    progress.kind === "confirming" ||
    progress.kind === "reviewing"
      ? progress.step.action
      : null;
  const { lifecycle, state } = props;
  const path = lifecycle.states.filter(
    (candidate) => !candidate.aside || candidate.id === state,
  );
  const at = path.findIndex((candidate) => candidate.id === state);
  const steps = lifecycle.steps.filter((step) => step.from.includes(state));
  // An entry at the start waits for what its type needs before it moves on.
  const missing = state === lifecycle.initial ? (props.missing ?? []) : [];
  const unready = missing.length > 0;
  const disabled = props.unsaved || unready || busy !== null;
  // An entry made private while queued can still go back to drafts.
  const blocked = (step: EntryStep): boolean =>
    !!props.needsPublicAccess && step.to !== lifecycle.initial;

  const take = async (
    step: EntryStep,
    confirmed?: StepConfirmation,
  ): Promise<void> => {
    const begin = confirmed ? "confirm" : "take";
    if (!stepProgressMachine.can(progress.kind, begin)) return;
    move(
      begin,
      confirmed
        ? { ...confirmed, kind: "confirming" }
        : { kind: "taking", step },
    );
    const fail = (error: string): void =>
      confirmed
        ? move("spend", { ...confirmed, kind: "spent", error })
        : move("fail", { kind: "failed", error });
    try {
      const result = await props.onStep(
        stepRequest(props.entityType, props.entityId, step, confirmed),
      );
      if ("needsConfirmation" in result) {
        const { summary, token } = result;
        move("ask", { kind: "asking", step, summary, token });
      } else if (result.success) move("rest", { kind: "resting" });
      else fail(result.error || "The step failed.");
    } catch (stepError: unknown) {
      fail(errorMessage(stepError) || "Could not confirm the result.");
    }
  };

  // A failed confirmation is spent. Review only reads, never repeats the step.
  const review = async (): Promise<void> => {
    if (progress.kind !== "spent" || props.unsaved || !props.onReview) return;
    move("review", { ...progress, kind: "reviewing" });
    try {
      await props.onReview();
      move("rest", { kind: "resting" });
    } catch (readError: unknown) {
      move("spend", {
        ...progress,
        error: `Could not load the latest version. ${errorMessage(readError)}`,
      });
    }
  };

  // ⌘K asks the open entry to take its primary step: the same button.
  const primary = steps.find((step) => step.primary);
  useEffect(() => {
    const takePrimary = (): void => {
      if (!confirmation && !disabled && primary && !blocked(primary))
        void take(primary);
    };
    window.addEventListener(TAKE_PRIMARY_STEP_EVENT, takePrimary);
    return (): void =>
      window.removeEventListener(TAKE_PRIMARY_STEP_EVENT, takePrimary);
  });

  return (
    <section {...stylex.props(s.root)} aria-label="Where this entry stands">
      <ol
        {...stylex.props(s.path, typographyStyles.eyebrow)}
        aria-label={path.map((candidate) => candidate.label).join(", ")}
      >
        {path.map((candidate, index) => {
          const current = candidate.id === state;
          return (
            <li
              key={candidate.id}
              {...stylex.props(
                s.stop,
                index < at && s.passed,
                current && s.current,
                current && toneText(candidate.tone),
              )}
              {...(current ? { "aria-current": "step" as const } : {})}
            >
              <span
                {...stylex.props(s.light, index <= at && s.lit)}
                aria-hidden="true"
              />
              {candidate.label}
            </li>
          );
        })}
      </ol>
      {props.unsaved && (
        <p {...stylex.props(s.copy, toneText("warn"))}>
          Save changes before moving it on.
        </p>
      )}
      {steps.some(blocked) && !props.unsaved && (
        <p {...stylex.props(s.copy, toneText("warn"))}>
          Only public entries can be published. Review Visibility before sharing
          this entry with everyone.
        </p>
      )}
      {unready && (
        <p {...stylex.props(s.copy, toneText("warn"))}>
          {publishRequirementText(missing)}
        </p>
      )}
      {steps.length > 0 && (
        <div {...stylex.props(s.actions)}>
          {steps.map((step) => (
            <Button
              key={step.action}
              type="button"
              variant={step.primary ? "primary" : "ghost"}
              xstyle={[s.button, step.primary && s.primary]}
              disabled={disabled || blocked(step)}
              onClick={() => void take(step)}
            >
              {busy === step.action ? "Working…" : step.label}
            </Button>
          ))}
        </div>
      )}
      {progress.kind === "failed" && (
        <StudioStatus tone="error">{progress.error}</StudioStatus>
      )}
      {confirmation && (
        <StepConfirmationDialog
          stepLabel={confirmation.step.label}
          title={props.title}
          summary={confirmation.summary}
          confirming={busy !== null}
          error={"error" in confirmation ? confirmation.error : null}
          unsaved={props.unsaved}
          onReview={
            confirmation.token && props.onReview
              ? (): void => void review()
              : undefined
          }
          onCancel={() => move("rest", { kind: "resting" })}
          onConfirm={() => void take(confirmation.step, confirmation)}
        />
      )}
    </section>
  );
}

/**
 * The request for a step: once the operator confirmed, it says so, with the
 * prepared token when there is one. A fixed question has none.
 */
export function stepRequest(
  entityType: string,
  entityId: string,
  step: LifecycleStepRequest["step"],
  confirmation?: { token: string },
): LifecycleStepRequest {
  return {
    entityType,
    entityId,
    step,
    ...(confirmation
      ? {
          confirmed: true as const,
          ...(confirmation.token
            ? { confirmationToken: confirmation.token }
            : {}),
        }
      : {}),
  };
}

/** "Add excerpt and author before publishing." */
export function publishRequirementText(missing: readonly string[]): string {
  const names =
    missing.length <= 1
      ? missing.join("")
      : `${missing.slice(0, -1).join(", ")} and ${missing.at(-1) ?? ""}`;
  return `Add ${names} before publishing.`;
}

/** The state an entry's saved fields put it in; empty is the start. */
export function lifecycleStateIn(
  lifecycle: EntryLifecycle,
  fields: Record<string, unknown>,
): string {
  const value = fields[lifecycle.field];
  return typeof value === "string" && value !== "" ? value : lifecycle.initial;
}
