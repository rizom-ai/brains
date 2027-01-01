/** @jsxImportSource react */
import { Button, type ActionState } from "@brains/app-ui-react";
import type { ReactElement, ReactNode } from "react";
import { headStyles } from "./studio-page-head.styles";
import { editorClassName } from "./studio-editor.styles";
import { saveStyles as s } from "./studio-save.styles";

/** Store an action's outcome with its copy; never infer state from wording. */
export interface StudioFeedback {
  tone: "busy" | "error" | "good" | "info";
  text: string;
}

/** Page replacements use the page inset. Inside a page, a section supplies
 * only vertical space; feedback beside a field needs neither. */
export function StudioStatus(props: {
  children: ReactNode;
  /** Static hints stay silent. Use info for a neutral change of state. */
  tone?: StudioFeedback["tone"] | undefined;
  id?: string;
  placement?: "page" | "section";
  onRetry?: (() => void) | undefined;
  retryLabel?: string;
  retrying?: boolean;
  save?: boolean;
  inline?: boolean;
  className?: string | undefined;
}): ReactElement {
  const Element = props.inline ? "span" : "p";
  const error = props.tone === "error";
  const busy = props.tone === "busy";
  return (
    <Element
      id={props.id}
      data-studio-status={props.tone ?? "neutral"}
      role={
        error ? "alert" : props.tone || props.placement ? "status" : undefined
      }
      className={editorClassName(
        props.className ?? "",
        s.status,
        props.placement === "page" && headStyles.inset,
        props.placement === "section" && s.section,
        props.inline && s.inline,
        error && s.error,
        props.tone === "good" && s.good,
        props.save && s.saveStatus,
        !!props.onRetry && s.recovery,
      )}
    >
      {busy && (
        <span aria-hidden="true" className={editorClassName("", s.busy)} />
      )}
      {props.onRetry ? (
        <>
          <span>{props.children}</span>
          <Button
            type="button"
            variant="outline"
            disabled={props.retrying}
            onClick={props.onRetry}
          >
            {props.retryLabel ?? "Retry"}
          </Button>
        </>
      ) : (
        props.children
      )}
    </Element>
  );
}

const ACTION_TONES = {
  running: "busy",
  done: "good",
  failed: "error",
} as const;

/** What an action says about itself, in the tone of its declared state. */
export function StudioActionStatus(props: {
  state: ActionState;
  /** What to say while it runs, when the action itself says nothing. */
  busy?: string;
  inline?: boolean;
}): ReactElement | null {
  const { state } = props;
  if (state.kind === "resting") return null;
  const said = state.said ?? props.busy;
  return said ? (
    <StudioStatus
      tone={ACTION_TONES[state.kind]}
      {...(props.inline && { inline: true })}
    >
      {said}
    </StudioStatus>
  ) : null;
}
