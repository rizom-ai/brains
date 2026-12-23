/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import { ChatAnswer } from "./studio-chat-document";
import { StudioChatAttachment } from "./studio-chat-attachment";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import {
  isPeerMessageTool,
  type ChatCard,
  type ChatClient,
  type ChatHistoryMessage,
} from "@brains/contracts/chat";
import { useState, type ReactElement, type ReactNode } from "react";
import { isRecord } from "@brains/utils/is-record";
import {
  type StudioChatApproval,
  type ChatActivityEvent,
} from "./chat-workspace-model";
import { ChatActivity } from "./studio-chat-activity";
import { EntryPreview, SavedResult } from "./studio-chat-result";
import { ChatPreview } from "./studio-chat-preview";
import { StudioMarkdown, useStudioLinkNavigation } from "./studio-markdown";
import { getStudioRouterBasePath } from "./studio-router";
import { isPlainLinkClick } from "./link-click";
import {
  splitProposals,
  type Proposal,
  type ProposalField,
} from "./chat-proposals";
import { linkCitedTitles, sourceHref } from "./chat-mentions";
import { parseEntryAddress } from "@brains/utils/entry-address";
import { openOtherBrainEntry, studioCopyHref } from "./entry-link-open";
import { useStudioApi } from "./studio-api-context";
import type { ChatSuggestedAction } from "./studio-chat-contracts";

export function ChatEmptyState(props: {
  /** Ways to start, from what this brain can do; each fills the composer. */
  starters?: readonly string[] | undefined;
  onStart?: ((prompt: string) => void) | undefined;
}): ReactElement {
  const starters = props.onStart ? (props.starters ?? []) : [];
  return (
    <section
      className={chatClass(
        "studio-chat-empty",
        chatLayout.empty,
        chatLayout.emptyConversation,
      )}
      aria-label="New conversation"
    >
      <h2 className={chatClass("", chatLayout.reviewTitle)}>
        What’s on your mind?
      </h2>
      <p className={chatClass("", chatLayout.cardText)}>
        No messages yet. Your draft stays in the composer until you send it.
      </p>
      {starters.length > 0 && (
        <div
          data-studio-chat-starters=""
          className={chatClass("studio-chat-actions", chatLayout.actions)}
          aria-label="Ways to start"
        >
          {starters.map((starter) => (
            <button
              type="button"
              key={starter}
              onClick={() => props.onStart?.(starter)}
            >
              {starter}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

/** What a turn beside an open entry does with the text an answer proposes. */
export interface ChatTurnProposals {
  fields: readonly ProposalField[];
  onApply: (proposal: Proposal) => void;
  onTryAnother: (proposal: Proposal) => void;
}

export function ChatTurn(props: {
  disabled: boolean;
  message: ChatHistoryMessage;
  activity?: readonly ChatActivityEvent[] | undefined;
  menu?: ReactNode;
  client: ChatClient;
  onAction: (action: ChatSuggestedAction) => Promise<void>;
  onApproval: (
    approval: StudioChatApproval,
    approved: boolean,
  ) => Promise<void>;
  /** Who answered, where it is not this brain's Chat ("City Pulse"). */
  speaker?: string | undefined;
  /** On the Chat page, your brain's answers read in the manuscript face. */
  reading?: "manuscript" | undefined;
  /**
   * Beside an open entry, text an answer proposes for one of its fields is a
   * card that applies it to the draft, instead of a code block.
   */
  proposals?: ChatTurnProposals | undefined;
  resolvedApprovals?: ReadonlySet<ChatCard>;
  context?: ReactNode;
  onRevise?: ((title: string) => void) | undefined;
}): ReactElement {
  const sources = citedSources(props.message.cards);
  const activity =
    props.activity ??
    props.message.toolCalls?.map(
      ({ toolName, ok, code }): ChatActivityEvent => ({
        type: "data-status",
        data: {
          toolName,
          status: ok ? "tool-completed" : "tool-failed",
          ...(code ? { error: code } : {}),
        },
      }),
    );
  const cards = props.message.cards?.filter((card) => card.kind !== "sources");
  const split =
    props.proposals && props.message.role === "assistant"
      ? splitProposals(props.message.content, props.proposals.fields)
      : { prose: props.message.content, proposals: [] };
  const turn = (
    <article
      className={chatClass(
        "studio-chat-turn",
        chatLayout.turn,
        props.message.role === "user" && chatLayout.userTurn,
      )}
      data-role={props.message.role}
      data-chat-turn={props.message.id}
      tabIndex={-1}
    >
      <span className={chatClass("studio-chat-turn-label", chatLayout.speaker)}>
        {props.message.role === "assistant" &&
          (props.speaker ?? "Brain") === "Your brain" && (
            <svg
              aria-hidden="true"
              viewBox="0 0 36 36"
              width="28"
              height="28"
              className={chatClass("", chatLayout.avatar)}
            >
              <circle cx="18" cy="18" r="3.5" fill="currentColor" />
              {Array.from({ length: 11 }, (_, index) => (
                <path
                  key={index}
                  transform={`rotate(${(index * 360) / 11} 18 18)`}
                  d={`M18 13l${index % 2 ? 1 : -1} -${index % 3 ? 6 : 4}`}
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              ))}
            </svg>
          )}
        {props.message.role === "user"
          ? (props.message.author ?? "You")
          : (props.speaker ?? "Brain")}
        {props.menu}
      </span>
      <div
        className={chatClass(
          "studio-chat-turn-body",
          chatLayout.turnBody,
          props.message.role === "user" && chatLayout.userBody,
          props.message.role === "assistant" &&
            props.reading === "manuscript" &&
            chatLayout.answer,
        )}
      >
        {activity && <ChatActivity events={activity} live={false} />}
        {split.proposals.map((proposal) => (
          <section
            key={proposal.field}
            className={chatClass("studio-chat-proposal", chatLayout.card)}
            aria-label={`Proposed ${proposal.label.toLowerCase()}`}
            data-studio-chat-proposal={proposal.field}
          >
            <p className={chatClass("", chatLayout.kicker)}>{proposal.label}</p>
            <blockquote className={chatClass("", chatLayout.cardText)}>
              {proposal.text}
            </blockquote>
            <div
              className={chatClass("studio-chat-actions", chatLayout.actions)}
            >
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={props.disabled}
                onClick={() => props.proposals?.onApply(proposal)}
              >
                {proposal.field === "selection"
                  ? "Replace selection"
                  : `Apply to ${proposal.label.toLowerCase()}`}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={props.disabled}
                onClick={() => props.proposals?.onTryAnother(proposal)}
              >
                Try another
              </Button>
            </div>
          </section>
        ))}
        {split.prose ? (
          props.message.role === "assistant" ? (
            <StudioMarkdown
              className={chatClass("studio-chat-prose", chatLayout.cards)}
              presentation="chat"
              sources={sources}
            >
              {linkCitedTitles(split.prose, sources, getStudioRouterBasePath())}
            </StudioMarkdown>
          ) : (
            <p className={chatClass("studio-chat-text", chatLayout.paragraph)}>
              {props.message.content}
            </p>
          )
        ) : null}
        {props.message.attachments?.map((attachment) => (
          <p
            className={chatClass("studio-chat-upload", chatLayout.upload)}
            key={`${attachment.filename}-${attachment.createdAt}`}
          >
            {attachment.filename}
          </p>
        ))}
        {props.context}
        {sources.length > 0 && (
          <Footnotes sources={sources} answer={split.prose} />
        )}
        {props.message.onlyYou && props.message.role === "assistant" && (
          <p
            className={chatClass(
              "studio-chat-only-you",
              chatLayout.sessionNote,
            )}
          >
            Only you see this question and its answer.
          </p>
        )}
        {cards?.length ? (
          <div className={chatClass("studio-chat-cards", chatLayout.cards)}>
            {cards.map((card) => (
              <MessageCard
                card={card}
                resolved={props.resolvedApprovals?.has(card) ?? false}
                client={props.client}
                disabled={props.disabled}
                key={`${card.kind}-${card.id}`}
                onAction={props.onAction}
                onApproval={props.onApproval}
                onRevise={props.onRevise}
              />
            ))}
          </div>
        ) : null}
      </div>
    </article>
  );
  return (
    <ChatAnswer.Provider
      value={props.message.role === "assistant" ? props.message.content : ""}
    >
      {turn}
    </ChatAnswer.Provider>
  );
}

function MessageCard(props: {
  disabled: boolean;
  card: Exclude<ChatCard, { kind: "sources" }>;
  resolved: boolean;
  onRevise?: ((title: string) => void) | undefined;
  client: ChatClient;
  onAction: (action: ChatSuggestedAction) => Promise<void>;
  onApproval: (
    approval: StudioChatApproval,
    approved: boolean,
  ) => Promise<void>;
}): ReactElement | null {
  const { card } = props;
  if (card.kind === "actions") {
    return (
      <section className={chatClass("studio-chat-card", chatLayout.card)}>
        <span
          className={chatClass("studio-chat-card-kicker", chatLayout.kicker)}
        >
          Actions
        </span>
        {card.title ? <strong>{card.title}</strong> : null}
        <div
          className={chatClass("studio-chat-card-actions", chatLayout.actions)}
        >
          {card.actions.map((action) => (
            <button
              className={chatClass(
                "studio-chat-card-action",
                chatLayout.button,
              )}
              type="button"
              key={action.id}
              disabled={props.disabled}
              onClick={() => void props.onAction(action)}
            >
              {action.label}
            </button>
          ))}
        </div>
      </section>
    );
  }
  if (card.kind === "attachment") {
    return <StudioChatAttachment card={card} client={props.client} />;
  }
  const pending = card.state === "approval-requested" && !props.resolved;
  const approval: StudioChatApproval = {
    approvalId: card.id,
    playbookLabel: card.playbookLabel,
    toolCallId: card.toolCallId ?? card.id,
    toolName: card.toolName,
    ...(card.input ? { input: card.input } : {}),
    ...(card.summary ? { title: card.summary } : {}),
  };
  if (pending)
    return (
      <ApprovalCard
        approval={approval}
        preview={card.preview}
        disabled={props.disabled}
        onDecision={props.onApproval}
        onRevise={props.onRevise}
      />
    );
  if (isPeerMessageTool(card.toolName)) {
    if (props.resolved) return null;
    return (
      <details className={chatClass("studio-chat-card", chatLayout.card)}>
        <summary>
          {card.state === "output-denied"
            ? "Declined"
            : card.state === "output-available"
              ? "Sent"
              : "Message review"}{" "}
          · {card.summary}
        </summary>
        <pre
          className={chatClass("studio-chat-card-preview", chatLayout.outgoing)}
          dir="auto"
        >
          {card.preview}
        </pre>
      </details>
    );
  }
  return (
    <section className={chatClass("studio-chat-card", chatLayout.card)}>
      <span
        className={chatClass(
          "studio-chat-card-kicker",
          chatLayout.kicker,
          card.state === "output-error" && chatLayout.error,
          card.state === "output-available" && chatLayout.success,
        )}
      >
        {props.resolved
          ? "Proposed action"
          : card.state === "approval-responded"
            ? "Decision received · awaiting result"
            : card.state === "output-available"
              ? "Completed"
              : card.state === "output-denied"
                ? "Declined"
                : "Action failed"}
      </span>
      <strong>{card.summary}</strong>
      {card.state === "output-available" && card.completionSummary && (
        <p>{card.completionSummary}</p>
      )}
      <SavedResult card={card} />
      {card.error !== undefined && <p role="alert">{card.error}</p>}
      {(card.preview !== undefined || card.input !== undefined) && (
        <details>
          <summary>Review exact action</summary>
          <pre
            className={chatClass("studio-chat-card-preview", chatLayout.source)}
          >
            {card.preview ?? JSON.stringify(card.input, null, 2)}
          </pre>
          {card.preview !== undefined && card.input !== undefined && (
            <details>
              <summary>Tool input</summary>
              <pre className={chatClass("", chatLayout.source)}>
                {JSON.stringify(card.input, null, 2)}
              </pre>
            </details>
          )}
          <p className={chatClass("", chatLayout.cardText)}>
            Tool: {card.toolName}
          </p>
        </details>
      )}
      {card.output !== undefined && (
        <details>
          <summary>Action result</summary>
          <pre className={chatClass("", chatLayout.source)}>
            {typeof card.output === "string"
              ? card.output
              : JSON.stringify(card.output, null, 2)}
          </pre>
        </details>
      )}
      {card.state === "output-error" && (
        <p className={chatClass("", chatLayout.cardText)}>
          Check what changed before asking to retry. Completed actions are not
          undone.
        </p>
      )}
    </section>
  );
}

type Footnote = Extract<ChatCard, { kind: "sources" }>["sources"][number];

function Footnotes({
  sources,
  answer,
}: {
  sources: Footnote[];
  answer: string;
}): ReactElement {
  const prose = answer.replace(/\s+/g, " ").toLowerCase();
  return (
    <nav
      className={chatClass("studio-chat-sources", chatLayout.footnotes)}
      aria-label="Sources"
    >
      <span className={chatClass("", chatLayout.kicker)}>Sources</span>
      <ol className={chatClass("", chatLayout.sourceList)}>
        {sources.map((source, index) => {
          const href = sourceHref(source, getStudioRouterBasePath());
          const label = source.title ?? source.source;
          const other = source.address
            ? parseEntryAddress(source.address)?.brain
            : undefined;
          const type =
            source.brain?.name ??
            (other ? `@${other}` : undefined) ??
            source.entityType ??
            source.source;
          const excerpt = source.excerpt?.trim().replace(/\s+/g, " ");
          return (
            <li key={source.id} className={chatClass("", chatLayout.sourceRow)}>
              <sup className={chatClass("", chatLayout.sourceNumber)}>
                {index + 1}
              </sup>
              <div className={chatClass("", chatLayout.sourceBody)}>
                {href ? (
                  <SourceLink href={href}>{label}</SourceLink>
                ) : source.address ? (
                  <SourceAddress address={source.address}>
                    {label}
                  </SourceAddress>
                ) : (
                  label
                )}
                {type !== label && (
                  <span className={chatClass("", chatLayout.sourceType)}>
                    {" "}
                    · {type}
                  </span>
                )}
                {source.entityType &&
                  source.entityId &&
                  !source.brain &&
                  !source.address && (
                    <EntryPreview
                      type={source.entityType}
                      id={source.entityId}
                    />
                  )}
                {excerpt &&
                  excerpt.toLowerCase() !== label.toLowerCase() &&
                  !prose.includes(excerpt.toLowerCase()) && (
                    <SourceExcerpt excerpt={excerpt} title={label} />
                  )}
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function SourceExcerpt({
  excerpt,
  title,
}: {
  excerpt: string;
  title: string;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const long = excerpt.length > 140;
  const preview = excerpt.slice(0, 132).replace(/\s+\S*$/, "");
  return (
    <blockquote dir="auto" className={chatClass("", chatLayout.excerpt)}>
      {long ? (
        <button
          type="button"
          className={chatClass("", chatLayout.excerptToggle)}
          aria-expanded={open}
          aria-label={`Excerpt from ${title}`}
          onClick={() => setOpen(!open)}
        >
          <span>{open ? excerpt : `${preview}…`}</span>
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path d={open ? "M3 10l5-5 5 5" : "M3 6l5 5 5-5"} />
          </svg>
        </button>
      ) : (
        excerpt
      )}
    </blockquote>
  );
}

function approvalLabel(
  toolName: string,
  input: StudioChatApproval["input"],
): string {
  if (isPeerMessageTool(toolName)) return "Send";
  // Service action tools group operations under one name, unlike system tools.
  const operation = toolName.endsWith("_act") ? input?.["action"] : toolName;
  switch (operation) {
    case "system_delete":
    case "delete":
      return "Delete";
    case "system_publish":
    case "publish":
      return "Publish";
    case "system_update":
      return "Apply changes";
    case "system_create":
      return "Create";
    default:
      return "Approve";
  }
}

function PublishImpact({
  input,
}: {
  input: StudioChatApproval["input"];
}): ReactElement {
  const items = input?.["items"];
  const targets =
    Array.isArray(items) && items.length ? items.filter(isRecord) : [input];
  return (
    <div className={chatClass("", chatLayout.impact)}>
      <strong>
        Publishing can make this content visible outside your library.
      </strong>
      {targets.map((item, index) => {
        const destination = [
          item?.["destination"],
          item?.["platform"],
          item?.["platformId"],
          item?.["url"],
          input?.["platform"],
        ].find((value) => typeof value === "string" && value.trim());
        const audience = [
          item?.["audience"],
          item?.["visibility"],
          input?.["audience"],
        ].find((value) => typeof value === "string" && value.trim());
        const id = item?.["entityId"] ?? item?.["id"];
        // A prepared action can name its actual platform only in its signed
        // summary. Do not infer an audience from a title or a platform name.
        return (
          <div key={index}>
            {typeof id === "string" && <b>{id} · </b>}
            {typeof destination === "string" &&
              `Destination: ${destination} · `}
            {typeof audience === "string"
              ? `Audience: ${audience}`
              : "Verify the audience before publishing."}
          </div>
        );
      })}
    </div>
  );
}

export function ApprovalCard(props: {
  approval: StudioChatApproval;
  preview?: string | undefined;
  onRevise?: ((title: string) => void) | undefined;
  disabled: boolean;
  onDecision?: (
    approval: StudioChatApproval,
    approved: boolean,
  ) => Promise<void>;
}): ReactElement {
  const { toolName, input } = props.approval;
  const peer = isPeerMessageTool(toolName);
  // The live protocol appends previews to the title. Keep the original
  // untouched for approval submission; history supplies a separate preview.
  const [title, ...rest] =
    !peer && props.preview === undefined
      ? (props.approval.title ?? toolName).split("\n\n")
      : [props.approval.title];
  const preview = props.preview ?? rest.join("\n\n");
  const action = approvalLabel(toolName, input);
  const guideSave =
    toolName === "system_create" || toolName === "system_update"
      ? props.approval.playbookLabel
      : undefined;
  const destructive = action === "Delete";
  const target = [input?.["entityType"], input?.["id"]]
    .filter((value) => typeof value === "string" && value)
    .join(" · ");
  const message = props.approval.input?.["message"];
  const canReview = Boolean(
    props.approval.title && typeof message === "string" && message.trim(),
  );
  const confirmButton = (
    <button
      className={chatClass(
        "studio-chat-approval-action",
        chatLayout.button,
        chatLayout.primaryButton,
        chatLayout.confirmButton,
        destructive && chatLayout.deleteButton,
      )}
      data-primary="true"
      type="button"
      disabled={props.disabled || (peer && !canReview)}
      onClick={() => void props.onDecision?.(props.approval, true)}
    >
      {guideSave ? "Save only" : action}
    </button>
  );
  return (
    <section
      tabIndex={-1}
      aria-label={`Approval required: ${title ?? toolName}`}
      className={chatClass(
        "studio-chat-card studio-chat-approval",
        chatLayout.card,
        chatLayout.review,
      )}
    >
      <span
        className={chatClass(
          "studio-chat-card-kicker",
          chatLayout.reviewFlag,
          destructive && chatLayout.error,
        )}
      >
        {destructive ? "Deletion · " : ""}Approval required
      </span>
      <strong className={chatClass("", chatLayout.reviewTitle)}>
        {title ?? toolName}
      </strong>
      {!peer && target && (
        <span className={chatClass("", chatLayout.sourceType)}>{target}</span>
      )}
      {action === "Publish" && <PublishImpact input={input} />}
      {destructive && (
        <strong className={chatClass("", chatLayout.error)}>
          Check the target carefully. You can’t undo deletion from this chat.
        </strong>
      )}
      {!peer && preview && (
        <ChatPreview
          title={title ?? toolName}
          toolName={toolName}
          text={preview}
        />
      )}
      {peer ? (
        canReview && typeof message === "string" ? (
          <pre
            className={chatClass(
              "studio-chat-card-preview",
              chatLayout.outgoing,
            )}
            dir="auto"
          >
            {message}
          </pre>
        ) : (
          <p role="alert">
            Cannot show the full message. Decline and ask again.
          </p>
        )
      ) : (
        props.approval.input !== undefined && (
          <details open={!preview && destructive}>
            <summary className={chatClass("", chatLayout.disclosure)}>
              Review exact action
            </summary>
            <pre className={chatClass("", chatLayout.source)}>
              {JSON.stringify(props.approval.input, null, 2)}
            </pre>
            <p>Tool: {props.approval.toolName}</p>
          </details>
        )
      )}
      {props.onDecision && (
        <div
          className={chatClass(
            "studio-chat-approval-actions",
            chatLayout.actions,
            chatLayout.reviewActions,
          )}
        >
          <button
            className={chatClass(
              "studio-chat-approval-action",
              chatLayout.button,
            )}
            type="button"
            disabled={props.disabled}
            onClick={() => void props.onDecision?.(props.approval, false)}
          >
            {destructive ? "Keep" : guideSave ? "Cancel" : "Decline"}
          </button>
          {props.onRevise && !destructive && (
            <button
              type="button"
              className={chatClass(
                "studio-chat-approval-action",
                chatLayout.button,
              )}
              disabled={props.disabled}
              onClick={() => props.onRevise?.(title ?? toolName)}
            >
              Ask for changes
            </button>
          )}
          {guideSave ? (
            <div className={chatClass("", chatLayout.saveChoices)}>
              <button
                className={chatClass(
                  "studio-chat-approval-action",
                  chatLayout.button,
                  chatLayout.saveForGuide,
                )}
                type="button"
                disabled={props.disabled}
                onClick={() =>
                  void props.onDecision?.(
                    { ...props.approval, forPlaybook: true },
                    true,
                  )
                }
              >
                {guideSave}
              </button>
              {confirmButton}
            </div>
          ) : (
            confirmButton
          )}
        </div>
      )}
    </section>
  );
}

/** The entries an answer drew on, from its sources cards. */
function citedSources(
  cards: ChatHistoryMessage["cards"] | undefined,
): Footnote[] {
  const sources = new Map<string, Footnote>();
  for (const card of cards ?? []) {
    if (card.kind !== "sources") continue;
    for (const source of card.sources) {
      if (!sources.has(source.id)) sources.set(source.id, source);
    }
  }
  return [...sources.values()];
}

/**
 * A source that is another brain's entry with no page given: it opens as a
 * link to that entry opens in the editor, at its page once the brain says
 * where that is.
 */
function SourceAddress(props: {
  address: string;
  children: string;
}): ReactElement {
  const api = useStudioApi();
  return (
    <button
      type="button"
      className={chatClass("", chatLayout.sourceAddress)}
      data-studio-chat-source-address={props.address}
      onClick={() => {
        void openOtherBrainEntry(props.address, {
          openTab: () => window.open("about:blank", "_blank"),
          resolve: (address) => api.resolveEntryLink(address),
          copyHref: studioCopyHref,
        });
      }}
    >
      {props.children}
    </button>
  );
}

/** A Studio entry opens in place, anything else in a new tab. */
function SourceLink(props: { href: string; children: string }): ReactElement {
  const navigate = useStudioLinkNavigation();
  const internal = props.href.startsWith("/");
  return (
    <a
      href={props.href}
      className={chatClass("", chatLayout.sourceAddress)}
      {...(internal ? {} : { target: "_blank", rel: "noopener noreferrer" })}
      onClick={(event) => {
        if (!internal || !navigate || !isPlainLinkClick(event)) return;
        event.preventDefault();
        navigate(props.href);
      }}
    >
      {props.children}
    </a>
  );
}
