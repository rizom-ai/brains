/** @jsxImportSource react */
import type { ReactElement } from "react";
import { Streamdown } from "streamdown";
import { ASK_SOURCE_ATTRIBUTE, answeredBy } from "@brains/contracts";
import {
  getGuestDisplayCards,
  RELATED_READING_ID,
  type ChatCard,
  type ChatHistoryMessage,
} from "@brains/contracts/chat";
import { SourcesPart } from "./ai-elements/data-parts";

/** The same safe Markdown subset for authored welcome copy and public replies. */
export function GuestMarkdown({
  children,
}: {
  children: string;
}): ReactElement {
  return (
    <Streamdown
      className="web-chat-markdown-response"
      mode="static"
      controls={false}
      skipHtml
      plugins={{}}
      allowedElements={[
        "p",
        "a",
        "strong",
        "em",
        "ul",
        "ol",
        "li",
        "blockquote",
        "pre",
        "code",
        "h1",
        "h2",
        "h3",
        "h4",
        "hr",
        "br",
      ]}
      components={{
        a: ({ href, children }): ReactElement => (
          <a
            href={
              href && /^(https?:\/\/|\/[^/])/i.test(href) ? href : undefined
            }
            rel="noopener noreferrer"
            target="_blank"
          >
            {children}
          </a>
        ),
      }}
    >
      {children}
    </Streamdown>
  );
}

/** An answer's sources as links to what it drew on, each marked for its host
 * with its key and, when it came from another brain, that brain. */
function SourceLinks({
  card,
  owner,
}: {
  card: Extract<ChatCard, { kind: "sources" }>;
  owner: string;
}): ReactElement {
  const brains = card.sources.flatMap((source) =>
    source.brain ? [source.brain.name] : [],
  );
  return (
    <ul
      className="brain-box-sources"
      aria-label={
        brains.length ? `Sources, ${answeredBy(owner, brains)}` : "Sources"
      }
    >
      {brains.length > 0 && (
        <li className="brain-box-answered-by">{answeredBy(owner, brains)}</li>
      )}
      {card.sources.map((source) => (
        <li
          key={source.id}
          {...{ [ASK_SOURCE_ATTRIBUTE]: source.id }}
          {...(source.brain ? { "data-ask-brain": source.brain.name } : {})}
        >
          <span className="brain-box-source-mark" aria-hidden="true" />
          {source.brain && source.brain.name !== source.title ? (
            <b className="brain-box-source-brain">{source.brain.name}</b>
          ) : !source.brain && source.entityType === "agent" ? (
            <span className="brain-box-source-brain">Profile</span>
          ) : null}
          {source.url ? (
            <a href={source.url} target="_blank" rel="noopener noreferrer">
              {source.title}
            </a>
          ) : (
            <span>{source.title}</span>
          )}
        </li>
      ))}
    </ul>
  );
}

export function GuestTranscript({
  messages,
  assistantLabel = "Brain",
  sourceLinks = false,
  afterAnswer,
}: {
  afterAnswer?: (index: number) => ReactElement | null;
  messages: ChatHistoryMessage[];
  /** Who answers, e.g. the site owner's name. */
  assistantLabel?: string;
  /** List sources as links rather than a collapsed card. */
  sourceLinks?: boolean;
}): ReactElement {
  return (
    <section className="guest-messages" aria-label="Conversation">
      {messages.map((message, index) => (
        <article
          key={message.id}
          className={`guest-message guest-${message.role}`}
        >
          <h2>{message.role === "user" ? "You" : assistantLabel}</h2>
          {message.role === "user" ? (
            <p>{message.content}</p>
          ) : (
            <GuestMarkdown>{message.content}</GuestMarkdown>
          )}
          {message.role === "assistant" && message.askedBefore && (
            <p className="brain-box-asked-before">Asked before</p>
          )}
          {message.role === "assistant" &&
            getGuestDisplayCards(message.cards).map((card) =>
              card.id === RELATED_READING_ID ? (
                <details
                  key={card.id}
                  className="web-chat-sources-card brain-box-reading"
                >
                  <summary className="web-chat-sources-summary">
                    {card.title}
                  </summary>
                  <ul className="brain-box-sources">
                    {card.sources.map((item) => (
                      <li key={item.id}>
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {item.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                </details>
              ) : sourceLinks ? (
                <SourceLinks key={card.id} card={card} owner={assistantLabel} />
              ) : (
                <SourcesPart key={card.id} data={card} openInNewTab />
              ),
            )}
          {message.role === "assistant" && afterAnswer?.(index)}
        </article>
      ))}
    </section>
  );
}
