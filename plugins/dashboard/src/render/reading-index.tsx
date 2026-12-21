/** @jsxImportSource react */
import { stripMarkdown } from "@brains/utils/markdown";
import type { JSX } from "react";
import type { Collection, Reading } from "./explorer-data";
import { Glyph } from "./public-header";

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
      data-peer-id={id === "peers" ? item.id : undefined}
      tabIndex={-1}
    >
      <div>
        <a className="brain-back" href="#overview">
          ← Canopy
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
          <div className="brain-example" key={i}>
            <p>{text}</p>
            <button hidden type="button">
              Copy question
            </button>
          </div>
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
        <a className="brain-option" data-threads-link="" href="#threads" hidden>
          Follow a word
        </a>
      </div>
    </article>
  );
}

export function ReadingIndex({ collection, askHref }: IndexProps): JSX.Element {
  const { id, label, items } = collection;
  return (
    <>
      <section
        id={id}
        className="brain-screen brain-collection"
        data-collection={id}
        data-label={label}
        tabIndex={-1}
      >
        <div>
          <a href="#overview" className="brain-back">
            ← Canopy
          </a>
          <h2>
            {label} <sup>{items.length}</sup>
          </h2>
          {items.length > 6 && (
            <input
              type="search"
              placeholder={`Find ${label.toLowerCase()}…`}
              aria-label={`Find ${label.toLowerCase()}`}
            />
          )}
        </div>
        <div className="brain-results">
          {items.map((item, index) => (
            <a key={index} className="brain-option" href={`#${id}-${index}`}>
              <Glyph name={symbols[id]} />
              <span>{item.title}</span>
              {item.work && <small>{item.description}</small>}
            </a>
          ))}
          <p hidden role="status">
            No matches. Try a shorter search.
          </p>
        </div>
      </section>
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
