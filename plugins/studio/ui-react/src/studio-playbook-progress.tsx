/** @jsxImportSource react */
import { useState, type ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
import type { PlaybookProgress } from "@brains/contracts/chat";
import type { ChatSuggestedAction } from "./studio-chat-contracts";
import { chatClass, chatLayout as layout } from "./studio-chat-layout.styles";

export function StudioPlaybookProgress({
  progress,
  busy,
  onAction,
}: {
  progress: PlaybookProgress;
  busy: boolean;
  onAction: (action: ChatSuggestedAction) => Promise<void>;
}): ReactElement | null {
  const [hidden, setHidden] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { steps, completed, linear, currentState, runId } = progress;
  const index = steps.findIndex((step) => step.id === currentState);
  const current = steps[index];
  if (hidden || (!completed && !current)) return null;
  function send(event: string, label: string): void {
    void onAction({
      type: "event",
      event,
      fromState: currentState,
      runId,
      id: `${runId}:${event}`,
      label,
    });
  }
  return (
    <section
      className={chatClass("studio-playbook", layout.guide)}
      aria-label="Playbook progress"
    >
      <div className={chatClass("", layout.guideRow)}>
        <button
          type="button"
          className={chatClass("", layout.guideToggle)}
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <span
            className={chatClass("", layout.guideCopy)}
            aria-live="polite"
            aria-atomic="true"
          >
            <span className={chatClass("", layout.guideLabel)}>
              {progress.title}
            </span>
            <span className={chatClass("", layout.guideTitle)}>
              {completed ? (
                "✓ Complete"
              ) : (
                <>
                  {linear && `${index + 1} / ${steps.length} · `}
                  {current?.title}
                  {current?.optional && " · Optional"}
                </>
              )}
            </span>
          </span>
          <span aria-hidden="true">{expanded ? "▴" : "▾"}</span>
        </button>
        {progress.canSkip && !completed && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => send("SKIP", "Skip")}
          >
            Skip
          </Button>
        )}
        {completed ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setHidden(true)}
          >
            Dismiss
          </Button>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => send("EXIT_PLAYBOOK", "Exit playbook")}
          >
            Exit
          </Button>
        )}
      </div>
      {linear && (
        <div className={chatClass("", layout.guideTrack)} aria-hidden="true">
          {steps.map((step) => (
            <span
              key={step.id}
              className={chatClass(
                "",
                layout.guideSegment,
                step.skipped
                  ? layout.guideSkipped
                  : step.done
                    ? layout.guideDone
                    : step.id === currentState
                      ? layout.guideActive
                      : null,
              )}
            />
          ))}
        </div>
      )}
      {expanded && (
        <ol className={chatClass("", layout.guideList)}>
          {steps.map((step) => {
            const active = !completed && step.id === currentState;
            return (
              <li
                key={step.id}
                aria-current={active ? "step" : undefined}
                className={chatClass(
                  "",
                  layout.guideItem,
                  active ? layout.guideCurrent : null,
                )}
              >
                <span aria-hidden="true">
                  {active ? "●" : step.skipped ? "–" : step.done ? "✓" : "○"}
                </span>
                <span>
                  {step.title}
                  {step.optional && !step.done ? " · Optional" : ""}
                </span>
                <span className={chatClass("", layout.guideLabel)}>
                  {active
                    ? "Now"
                    : step.skipped
                      ? "Skipped"
                      : step.done
                        ? "Done"
                        : ""}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
