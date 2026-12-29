/** @jsxImportSource react */
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import { typographyStyles } from "./studio-typography.styles";
import { type ChatCard } from "@brains/contracts/chat";
import { isPlainLinkClick } from "./link-click";
import { type ReactElement } from "react";
import { type StudioChatStreamState } from "./chat-workspace-model";

/** What a conversation is about, the files sent in it and the sources and
 * attachments its replies brought, in the words a person reads them by. */
export function ConversationContext(props: {
  cards: ChatCard[];
  progress: StudioChatStreamState["progress"];
  /** What the conversation was started from: its title, and where to open it
   * when it is an entry. */
  linked?: { title: string; href?: string | undefined } | undefined;
  /** The files sent in the conversation. */
  uploads: readonly { filename: string }[];
  onOpenEntry: (href: string) => void;
}): ReactElement {
  const { linked } = props;
  return (
    <aside
      className={chatClass("studio-chat-context", chatLayout.contextBody)}
      tabIndex={0}
      aria-label="Conversation sources and attachments"
    >
      <div className={chatClass("studio-chat-context-list", chatLayout.cards)}>
        {linked ? (
          <section
            className={chatClass(
              "studio-chat-context-card",
              chatLayout.contextItem,
            )}
          >
            <span
              className={chatClass(
                "studio-chat-context-kicker",
                chatLayout.kicker,
              )}
            >
              About
            </span>
            <h3
              className={chatClass(
                "studio-chat-context-card-title",
                chatLayout.cardHeading,
                typographyStyles.section,
              )}
            >
              {linked.title}
            </h3>
            {linked.href !== undefined ? (
              <a
                href={linked.href}
                className={chatClass(
                  "studio-chat-context-card-text",
                  chatLayout.cardText,
                )}
                onClick={(event) => {
                  if (!isPlainLinkClick(event) || linked.href === undefined)
                    return;
                  event.preventDefault();
                  props.onOpenEntry(linked.href);
                }}
              >
                Open entry
              </a>
            ) : null}
          </section>
        ) : null}
        {props.uploads.length > 0 ? (
          <section
            className={chatClass(
              "studio-chat-context-card",
              chatLayout.contextItem,
            )}
          >
            <span
              className={chatClass(
                "studio-chat-context-kicker",
                chatLayout.kicker,
              )}
            >
              Files sent
            </span>
            <ul>
              {props.uploads.map((upload, index) => (
                <li key={`${upload.filename}-${String(index)}`}>
                  {upload.filename}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {props.cards.length === 0 &&
        props.progress.length === 0 &&
        props.uploads.length === 0 ? (
          <p className={chatClass("studio-chat-empty", chatLayout.empty)}>
            No sources or attachments in this conversation yet.
          </p>
        ) : null}
        {props.cards.map((card, index) => (
          <section
            className={chatClass(
              "studio-chat-context-card",
              chatLayout.contextItem,
            )}
            key={`${card.kind}-${card.id}-${index}`}
          >
            <span
              className={chatClass(
                "studio-chat-context-kicker",
                chatLayout.kicker,
              )}
            >
              {card.kind === "sources" ? "Sources" : "Artifact"}
            </span>
            <h3
              className={chatClass(
                "studio-chat-context-card-title",
                chatLayout.cardHeading,
                typographyStyles.section,
              )}
            >
              {card.kind === "sources"
                ? (card.title ?? `${card.sources.length} consulted`)
                : card.kind === "attachment"
                  ? card.title
                  : "Conversation context"}
            </h3>
            {card.kind === "sources" ? (
              <>
                <ul>
                  {card.sources.slice(0, 5).map((source) => (
                    <li key={source.id}>{source.title ?? source.source}</li>
                  ))}
                </ul>
                {card.sources.length > 5 ? (
                  <p
                    className={chatClass(
                      "studio-chat-context-card-text",
                      chatLayout.cardText,
                    )}
                  >
                    {card.sources.length - 5} more sources in the conversation.
                  </p>
                ) : null}
              </>
            ) : card.kind === "attachment" && card.description ? (
              <p
                className={chatClass(
                  "studio-chat-context-card-text",
                  chatLayout.cardText,
                )}
              >
                {card.description}
              </p>
            ) : null}
          </section>
        ))}
        {props.progress.map((item, index) => (
          <section
            className={chatClass(
              "studio-chat-context-card",
              chatLayout.contextItem,
            )}
            key={`${item.type}-${index}`}
          >
            <span
              className={chatClass(
                "studio-chat-context-kicker",
                chatLayout.kicker,
              )}
            >
              Durable job
            </span>
            <h3
              className={chatClass(
                "studio-chat-context-card-title",
                chatLayout.cardHeading,
                typographyStyles.section,
              )}
            >
              {item.operationTarget ?? item.operationType}
            </h3>
            <p
              className={chatClass(
                "studio-chat-context-card-text",
                chatLayout.cardText,
              )}
            >
              {item.message ?? item.status}
            </p>
          </section>
        ))}
      </div>
    </aside>
  );
}
