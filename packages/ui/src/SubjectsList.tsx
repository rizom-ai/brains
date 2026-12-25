import type { JSX } from "react";

export interface SubjectsListProps {
  /** List of subject labels to render. */
  subjects: string[];
  /** A subject's page. A subject without one is shown as text. */
  hrefFor?: (subject: string) => string | undefined;
}

const ROW_CLS = "flex items-baseline gap-[1.1rem] py-[0.95rem] text-theme";

/**
 * Numbered editorial list of subjects (topics, expertise, …) — mono caps
 * indices on the left, Fraunces italic name on the right. Two columns on
 * sm+ widths, single column below. Replaces the pill-chip pattern used in
 * earlier About sections.
 */
export const SubjectsList = ({
  subjects,
  hrefFor,
}: SubjectsListProps): JSX.Element => (
  <ul className="grid grid-cols-1 sm:grid-cols-2 sm:gap-x-10 max-w-[40rem] border-t border-rule-strong list-none p-0 mt-8">
    {subjects.map((subject, i) => {
      const href = hrefFor?.(subject);
      const row = (
        <>
          <span className="font-mono text-[0.66rem] font-medium tracking-[0.18em] text-theme-light min-w-[1.6rem] transition-colors">
            {String(i + 1).padStart(2, "0")}
          </span>
          <span className="font-heading italic font-normal text-[1.05rem] tracking-[-0.005em] [font-variation-settings:'opsz'_24,'SOFT'_60]">
            {subject}
          </span>
        </>
      );
      return (
        <li key={subject} className="border-b border-rule">
          {href ? (
            <a
              href={href}
              className={`${ROW_CLS} transition-[color,padding-left] duration-200 hover:text-accent-text hover:pl-[0.4rem]`}
            >
              {row}
            </a>
          ) : (
            <div className={ROW_CLS}>{row}</div>
          )}
        </li>
      );
    })}
  </ul>
);
