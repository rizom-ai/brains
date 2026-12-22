/** @jsxImportSource react */
import type { JSX } from "react";
import type { ReadingLink, ReadingPath } from "./reading-paths";

function Evidence({
  text,
  word,
}: {
  text: string;
  word?: string | undefined;
}): JSX.Element {
  return (
    <span className="reading-excerpt">
      {word
        ? text
            .split(/([\p{L}\p{M}\p{N}]+)/u)
            .map((part, i) =>
              part.toLowerCase() === word ? <mark key={i}>{part}</mark> : part,
            )
        : text}
    </span>
  );
}

function Link({
  item,
  word,
}: {
  item: ReadingLink;
  word?: string | undefined;
}): JSX.Element {
  const internal = item.href.startsWith("#");
  return (
    <a
      className="reading-link"
      href={item.href}
      rel={internal ? undefined : "noopener noreferrer"}
    >
      <span className="reading-label">
        {item.label}
        <span aria-hidden="true">{internal ? "→" : "↗"}</span>
      </span>
      <strong>{item.title}</strong>
      {item.excerpt && <Evidence text={item.excerpt} word={word} />}
    </a>
  );
}

export function ReadingEvidence({
  path,
  host,
  name,
}: {
  path: ReadingPath;
  host: string;
  name: string;
}): JSX.Element {
  const { mapped = [], further = [], shared } = path;
  return (
    <>
      {mapped.length > 0 && (
        <div className="brain-members">
          <h3>On this map</h3>
          {mapped.slice(0, 3).map((item) => (
            <Link key={item.href} item={item} />
          ))}
          {mapped.length > 3 && (
            <details>
              <summary>Show {mapped.length - 3} more from the map</summary>
              {mapped.slice(3).map((item) => (
                <Link key={item.href} item={item} />
              ))}
            </details>
          )}
        </div>
      )}
      {further.length > 0 && (
        <div className="brain-members">
          <h3>Further reading</h3>
          {further.map((item) => (
            <Link key={item.href} item={item} />
          ))}
        </div>
      )}
      {shared && (
        <div className="brain-members">
          <h3>Both mention “{shared.word}”</h3>
          <div className="reading-link">
            <span className="reading-label">{name} · Public skill</span>
            <strong data-peer-skill="">{shared.peer.title}</strong>
            <Evidence text={shared.peer.description} word={shared.word} />
          </div>
          <Link
            item={{ ...shared.local, label: `${host} · ${shared.local.label}` }}
            word={shared.word}
          />
        </div>
      )}
    </>
  );
}
