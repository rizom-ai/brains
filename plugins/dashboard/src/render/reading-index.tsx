/** @jsxImportSource react */
import { stripMarkdown } from "@brains/utils/markdown";
import type { JSX } from "react";
import type { Collection, Reading } from "./explorer-data";
import { Glyph } from "./public-header";
import { AnswerExcerpt } from "./masthead";

const symbols = {
  topics: "network",
  skills: "brain",
  questions: "answer",
  peers: "team",
  works: "answer",
} as const;

function sourceHref(value: string | null): string | undefined {
  if (!value || !URL.canParse(value)) return undefined;
  const url = new URL(value);
  return url.protocol === "https:" || url.protocol === "http:"
    ? url.href
    : undefined;
}

function Citations({
  sources,
}: {
  sources: NonNullable<Reading["sources"]>;
}): JSX.Element {
  const names = [...new Set(sources.flatMap(({ brain }) => brain?.name ?? []))];
  return (
    <div className="brain-citations">
      <h3>Cited sources</h3>
      {names.length > 1 && (
        <label hidden>
          Filter by source{" "}
          <select>
            <option value="">All sources</option>
            {names.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      )}
      {sources.map(({ title, url, brain }, index) => {
        const href = sourceHref(url);
        return (
          <div key={index} data-source={brain?.name ?? title}>
            {brain && <small>{brain.name}</small>}
            {href ? (
              <a href={href} rel="noopener noreferrer">
                {title} ↗
              </a>
            ) : (
              <span>{title}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Answer({ text }: { text: string }): JSX.Element {
  const paragraphs = text
    .split(/\n\s*\n|\n(?=\s*(?:[-*+] |\d+\. ))/)
    .map((part, i) => <p key={i}>{stripMarkdown(part)}</p>);
  return (
    <div className="brain-answer">
      {paragraphs.slice(0, 2)}
      {paragraphs.length > 2 && (
        <details>
          <summary>Full answer</summary>
          {paragraphs.slice(2)}
        </details>
      )}
    </div>
  );
}

export function OverviewLink(): JSX.Element {
  return (
    <a href="#overview" className="brain-back">
      ← Overview
    </a>
  );
}

export function SharedWords(): JSX.Element {
  return (
    <section className="brain-screen" id="threads" tabIndex={-1} hidden>
      <a className="brain-back" href="#knowledge">
        ← Knowledge
      </a>
      <h2>Follow a word</h2>
      <details>
        <summary>How matches work</summary>
        <p>
          Each excerpt contains the selected word or its regular plural. A
          shared word doesn’t imply a relationship or endorsement.
        </p>
      </details>
      <div
        className="thread-words"
        aria-label="Words in public records"
        role="group"
      />
      <div className="thread-results" aria-live="polite" />
    </section>
  );
}

function Example({ text }: { text: string }): JSX.Element {
  return (
    <div className="brain-example">
      <p>{text}</p>
      <button hidden type="button">
        Copy question
      </button>
    </div>
  );
}

interface IndexProps {
  collection: Collection;
  askHref: string | undefined;
}
function ReadingPanel({
  item,
  collection,
  index,
  askHref,
}: IndexProps & { item: Reading; index: number }): JSX.Element {
  const { id, label } = collection;
  const url = item.work && sourceHref(item.work.url);
  return (
    <article
      className="brain-screen brain-reading"
      id={`${id}-${index}`}
      data-collection={id}
      data-label={label}
      data-peer-id={id === "peers" ? item.id : undefined}
      tabIndex={-1}
    >
      <div>
        <a
          className="brain-back"
          href={
            id === "topics"
              ? "#knowledge"
              : id === "peers"
                ? "#network"
                : `#${id}`
          }
        >
          ← {id === "topics" ? "Knowledge" : id === "peers" ? "Network" : label}
        </a>
        <div className="brain-byline">
          <Glyph name={symbols[id]} />
          {id === "questions" ? "Published answer" : label}
        </div>
        <h2>{item.title}</h2>
        {item.description &&
          (id === "questions" ? (
            <Answer text={item.description} />
          ) : (
            <p>{item.description}</p>
          ))}
        {!!item.tags?.length && (
          <p className="brain-tags">{item.tags.join(" · ")}</p>
        )}
        {url && (
          <a className="brain-option" href={url} rel="noopener noreferrer">
            Read on the site
          </a>
        )}
        {item.examples?.map((text, i) => (
          <Example key={i} text={text} />
        ))}
        {askHref && (
          <a className="brain-option" href={askHref}>
            Ask a question
          </a>
        )}
      </div>
      <div>
        {!!item.sources?.length && <Citations sources={item.sources} />}
        {!!item.entries?.length && (
          <div className="brain-members">
            <h3>On the map</h3>
            <ul>
              {item.entries.map((title, i) => (
                <li key={i}>{title}</li>
              ))}
            </ul>
          </div>
        )}
        {item.zone && (
          <a
            className="brain-option"
            href="#knowledge"
            data-topic-link={item.zone}
          >
            Show on knowledge map
          </a>
        )}
        {id === "peers" && (
          <a className="brain-option" href="#network">
            Explore network
          </a>
        )}
        <a className="brain-option" href={`#${id}`}>
          All {label.toLowerCase()}
        </a>
        {id === "topics" && (
          <a
            className="brain-option"
            data-threads-link=""
            href="#threads"
            hidden
          >
            Follow a word
          </a>
        )}
      </div>
    </article>
  );
}

export function Directory({
  collection,
  featured,
}: {
  collection: Collection;
  featured?: string | undefined;
}): JSX.Element {
  const { id, label, items } = collection;
  return (
    <section
      className="brain-collection"
      id={id === "topics" || id === "peers" ? id : undefined}
      aria-label={label}
    >
      {items.length > 1 && (
        <input
          type="search"
          placeholder={`Find ${label.toLowerCase()}…`}
          aria-label={`Find ${label.toLowerCase()}`}
        />
      )}
      <div className="brain-results">
        {items.map((item, index) => (
          <a
            key={index}
            className="brain-option"
            href={`#${id}-${index}`}
            data-featured={item.id === featured || undefined}
          >
            <span>
              {item.title}
              {(!!item.work || id === "skills") && item.description && (
                <small>{item.description}</small>
              )}
            </span>
          </a>
        ))}
        <p hidden role="status">
          No matches. Try a shorter search.
        </p>
      </div>
    </section>
  );
}

export function ReadingIndex({
  collection,
  askHref,
  pick,
}: IndexProps & {
  pick: (Reading & { href: string }) | undefined;
}): JSX.Element {
  const { id, label, items } = collection;
  return (
    <>
      {id !== "topics" && id !== "peers" && (
        <section className="brain-screen" id={id} tabIndex={-1}>
          <OverviewLink />
          <h2>
            {label} <sup>{items.length}</sup>
          </h2>
          <div className="brain-split">
            {pick && (
              <div className="brain-feature">
                <h3>
                  {id === "skills"
                    ? "Featured skill"
                    : id === "works"
                      ? "Published work"
                      : "Published answer"}
                </h3>
                <a className="brain-quote" href={pick.href}>
                  {pick.title}
                </a>
                {id === "questions" ? (
                  <AnswerExcerpt item={pick} />
                ) : (
                  <p>{pick.description}</p>
                )}
                {pick.examples?.[0] && (
                  <>
                    <h3>Try asking</h3>
                    <Example text={pick.examples[0]} />
                    {askHref && (
                      <a href={askHref} className="brain-option">
                        Ask a question
                      </a>
                    )}
                  </>
                )}
              </div>
            )}
            {items.length > 1 && (
              <Directory collection={collection} featured={pick?.id} />
            )}
          </div>
        </section>
      )}
      {items.map((item, index) => (
        <ReadingPanel
          key={index}
          item={item}
          collection={collection}
          index={index}
          askHref={askHref}
        />
      ))}
    </>
  );
}
