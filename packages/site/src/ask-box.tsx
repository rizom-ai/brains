/** @jsxImportSource react */
import type { JSX } from "react";

/**
 * The guest Ask box as a site presents it. The brain's Web Chat serves the
 * script at ASK_BOX_SCRIPT_PATH only while the owner has guest asking
 * switched on; it enables the box, mounts the conversation in it on
 * engagement and never sends on its own. Without it the box stays disabled.
 *
 * Published, so these are a copy of the host contract in @brains/contracts
 * (ask-box), held equal by its parity test.
 */
export const ASK_BOX_ATTRIBUTE = "data-ask-box";
export const ASK_SEND_ATTRIBUTE = "data-ask-send";
export const ASK_STATUS_ATTRIBUTE = "data-ask-status";
export const ASK_READY_ATTRIBUTE = "data-ask-ready";
export const ASK_STYLED_ATTRIBUTE = "data-ask-styled";
export const ASK_NAME_ATTRIBUTE = "data-ask-name";
export const ASK_PLACEHOLDER_ATTRIBUTE = "data-ask-placeholder";
export const ASK_FILL_ATTRIBUTE = "data-ask-fill";
export const ASK_BOX_SCRIPT_PATH = "/ask/assets/box.js";

export interface AskBoxProps {
  /** The class prefix the page frames and themes the box by. */
  prefix: string;
  /** Whose brain the box speaks for; without it the box answers in the brain's own name. */
  name?: string | undefined;
  /** The field's prompt, shown in the box before and after it mounts. */
  placeholder?: string | undefined;
}

/**
 * The box's host: a disabled field and send button with a status line, which
 * the script enables. Web Chat styles the mounted box; the page themes it
 * through `--ask-*` tokens and frames it through the class prefix.
 */
export function AskBox({
  prefix,
  name,
  placeholder,
}: AskBoxProps): JSX.Element {
  return (
    <div
      className={`${prefix}__ask`}
      {...{
        [ASK_BOX_ATTRIBUTE]: "",
        [ASK_STYLED_ATTRIBUTE]: "",
        ...(name ? { [ASK_NAME_ATTRIBUTE]: name } : {}),
        ...(placeholder ? { [ASK_PLACEHOLDER_ATTRIBUTE]: placeholder } : {}),
      }}
    >
      <p
        className={`${prefix}__ask-status`}
        role="status"
        {...{ [ASK_STATUS_ATTRIBUTE]: "" }}
      />
      <div className={`${prefix}__composer`}>
        <textarea
          rows={1}
          disabled
          aria-label="Your question"
          placeholder={placeholder}
        />
        <button
          type="button"
          className={`${prefix}__send`}
          disabled
          aria-label="Send question"
          {...{ [ASK_SEND_ATTRIBUTE]: "" }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
          </svg>
        </button>
      </div>
    </div>
  );
}

export interface AskQuestionsProps {
  /** The class prefix the page styles the list by. */
  prefix: string;
  questions: readonly string[];
  /** What the list is, for a screen reader. */
  label?: string | undefined;
}

/**
 * Questions a visitor may start from. A click puts one in the box's draft and
 * opens the box; the visitor still sends it. They do nothing while the box is
 * not live, so a page may hide them until the box carries ASK_READY_ATTRIBUTE.
 */
export function AskQuestions({
  prefix,
  questions,
  label = "Questions to start from",
}: AskQuestionsProps): JSX.Element | null {
  if (questions.length === 0) return null;
  return (
    <ul className={`${prefix}__questions`} aria-label={label}>
      {questions.map((question) => (
        <li key={question}>
          <button type="button" {...{ [ASK_FILL_ATTRIBUTE]: question }}>
            {question}
          </button>
        </li>
      ))}
    </ul>
  );
}
