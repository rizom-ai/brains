import type { JSX } from "react";
import {
  ASK_BOX_ATTRIBUTE,
  ASK_BOX_SCRIPT_PATH,
  ASK_FILL_ATTRIBUTE,
  ASK_NAME_ATTRIBUTE,
  ASK_PLACEHOLDER_ATTRIBUTE,
  ASK_READY_ATTRIBUTE,
  ASK_SEND_ATTRIBUTE,
  ASK_STATUS_ATTRIBUTE,
  ASK_STYLED_ATTRIBUTE,
  AskBox,
  AskQuestions,
  type AskBoxProps,
  type AskQuestionsProps,
} from "@rizom/site";

// A page presenting the Ask box: the host, questions to start from, and the
// brain's script, which enables them while guest asking is switched on.
const box: AskBoxProps = { prefix: "ask", placeholder: "Ask a question" };
const questions: AskQuestionsProps = {
  prefix: "ask",
  questions: ["What do you work on?"],
};

export const AskPage = (): JSX.Element => (
  <section>
    <AskBox {...box} />
    <AskQuestions {...questions} />
    <script src={ASK_BOX_SCRIPT_PATH} defer />
  </section>
);

/** The host contract the brain's script reads, as a page may select by it. */
export const hostAttributes: readonly string[] = [
  ASK_BOX_ATTRIBUTE,
  ASK_FILL_ATTRIBUTE,
  ASK_NAME_ATTRIBUTE,
  ASK_PLACEHOLDER_ATTRIBUTE,
  ASK_READY_ATTRIBUTE,
  ASK_SEND_ATTRIBUTE,
  ASK_STATUS_ATTRIBUTE,
  ASK_STYLED_ATTRIBUTE,
];
