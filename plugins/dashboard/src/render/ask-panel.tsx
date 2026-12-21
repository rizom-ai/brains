/** @jsxImportSource react */
import type { JSX } from "react";
import {
  ASK_BOX_ATTRIBUTE,
  ASK_NAME_ATTRIBUTE,
  ASK_STYLED_ATTRIBUTE,
} from "@brains/contracts";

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
