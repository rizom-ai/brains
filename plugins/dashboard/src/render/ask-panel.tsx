/** @jsxImportSource react */
import type { JSX } from "react";
import {
  ASK_BOX_ATTRIBUTE,
  ASK_NAME_ATTRIBUTE,
  ASK_STYLED_ATTRIBUTE,
} from "@brains/contracts";

/** A local, editable suggestion. Only continuing to Ask engages Web Chat. */
export function QuestionDraft({ askHref }: { askHref: string }): JSX.Element {
  return (
    <dialog className="reading-draft" aria-labelledby="draft-title">
      <div className="draft-inner">
        <div className="reading-label">
          Unsent draft
          <button type="button" data-close-draft="" aria-label="Close draft">
            ×
          </button>
        </div>
        <h2 id="draft-title">
          Ask about <span />
        </h2>
        <label htmlFor="reading-question">Your question</label>
        <textarea id="reading-question" rows={4} />
        <div className="draft-controls">
          <a className="reading-ask" href={askHref}>
            Open Ask →
          </a>
          <button type="button" data-copy-draft="">
            Copy
          </button>
        </div>
        <p role="status" />
        <button type="button" data-close-draft="">
          ← Keep reading
        </button>
      </div>
    </dialog>
  );
}

/** Opening the invitation, not visiting the page, starts guest admission. */
export function AskPanel({ title }: { title: string }): JSX.Element {
  return (
    <details className="dashboard-ask">
      <summary>
        Close conversation <span aria-hidden="true">×</span>
      </summary>
      <div
        id="ask"
        data-guest-dashboard=""
        {...{
          [ASK_STYLED_ATTRIBUTE]: "",
          [ASK_BOX_ATTRIBUTE]: "",
          [ASK_NAME_ATTRIBUTE]: title,
        }}
      >
        <p>Chat is unavailable until the public Ask interface is loaded.</p>
        <noscript>
          JavaScript is needed to ask a question. No question has been sent.
        </noscript>
      </div>
      <link rel="stylesheet" href="/ask/assets/dashboard.css" />
      <script type="module" src="/ask/assets/dashboard.js" />
    </details>
  );
}
