/** @jsxImportSource react */
import type { JSX } from "react";
import { inline } from "../foundation/inline";

export interface Entry {
  when: string;
  title: string;
  text: string;
  note: string;
  href: string | null;
}

/** Entries under each other, the date on the left; a link says where it leads. */
export function EntryList({ entries }: { entries: Entry[] }): JSX.Element {
  return (
    <ul className="act-list">
      {entries.map((entry) => (
        <li key={entry.when + entry.title}>
          <span className="act-when">{entry.when}</span>
          <div>
            <h3>
              {entry.href ? (
                <a href={entry.href}>
                  {entry.title} {entry.href.startsWith("/") ? "→" : "↗"}
                </a>
              ) : (
                entry.title
              )}
            </h3>
            {entry.text && <p>{inline(entry.text)}</p>}
            {entry.note && <p className="act-note">{inline(entry.note)}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}
