/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type { ReactElement } from "react";
import type { Proposal, ProposalField } from "./chat-proposals";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

/** What a turn beside an open entry does with the text an answer holds. */
export interface ChatTurnProposals {
  fields: readonly ProposalField[];
  /** A field as it stands in the open text. */
  read: (field: string) => string;
  onApply: (proposal: Proposal) => void;
  onTryAnother: (proposal: Proposal) => void;
  /** Present once the answer's changes are in the text: takes them out again. */
  onUndo?: (() => void) | undefined;
}

/** What applying a text does, in the words of its button. */
function applies(
  { field, label, from }: Proposal,
  read: ChatTurnProposals["read"],
): string {
  if (field === "selection") return "Replace selection";
  return field === "body" && from === undefined && read("body").trim()
    ? "Replace the whole text"
    : `Apply to ${label.toLowerCase()}`;
}

/** Text an answer proposes for a field: the person puts it there, or asks again. */
export function ProposedText(props: {
  proposal: Proposal;
  disabled: boolean;
  proposals: ChatTurnProposals;
}): ReactElement {
  const { proposal, proposals, disabled } = props;
  const label = proposal.label.toLowerCase();
  return (
    <section
      className={chatClass("studio-chat-proposal", chatLayout.card)}
      aria-label={`Proposed ${label}`}
      data-studio-chat-proposal={proposal.field}
    >
      <p className={chatClass("", chatLayout.kicker)}>{proposal.label}</p>
      <blockquote className={chatClass("", chatLayout.cardText)}>
        {proposal.text || `Takes out: ${proposal.from ?? ""}`}
      </blockquote>
      <div className={chatClass("studio-chat-actions", chatLayout.actions)}>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={disabled}
          onClick={() => proposals.onApply(proposal)}
        >
          {applies(proposal, proposals.read)}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={() => proposals.onTryAnother(proposal)}
        >
          Try another
        </Button>
      </div>
    </section>
  );
}

/** The most of a change repeated here: the text itself is beside it. */
const SHOWN = 400;

function changed({ kind, field, label, text, from }: Proposal): string {
  if (!text) return `Taken out: ${from ?? label}`;
  if (kind === "change" && field === "body") return "The whole text is new.";
  return text.length > SHOWN ? `${text.slice(0, SHOWN).trimEnd()}…` : text;
}

/** What an answer changed in the open text, with the way back. */
export function ChangedText(props: {
  changes: readonly Proposal[];
  disabled: boolean;
  onUndo?: (() => void) | undefined;
}): ReactElement {
  return (
    <section
      className={chatClass("studio-chat-proposal", chatLayout.card)}
      aria-label="Changed in the text"
      data-studio-chat-changed=""
    >
      {props.changes.map((change, index) => (
        <div key={index}>
          <p className={chatClass("", chatLayout.kicker)}>
            {change.field === "selection" ? "Body" : change.label} changed
          </p>
          <blockquote className={chatClass("", chatLayout.cardText)}>
            {changed(change)}
          </blockquote>
        </div>
      ))}
      {props.onUndo && (
        <div className={chatClass("studio-chat-actions", chatLayout.actions)}>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={props.disabled}
            onClick={props.onUndo}
          >
            Undo
          </Button>
        </div>
      )}
    </section>
  );
}
