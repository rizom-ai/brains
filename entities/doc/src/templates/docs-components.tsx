import type { JSX } from "react";
import { docsClasses } from "@brains/docs-chrome";
import { markdownSections } from "@brains/utils/markdown";
import type { DocWithData } from "../schemas/doc";
import type { DocsHero } from "../config";
import {
  type GroupedDocs,
  hrefFor,
  romanNumeral,
  sectionId,
} from "./docs-design";

interface DocsListHeroProps {
  docsCount: number;
  sectionsCount: number;
  startDoc?: DocWithData | undefined;
  updatedLabel?: string | undefined;
  /** The configured opening copy; plain "Documentation" without it. */
  hero?: DocsHero | null | undefined;
}

const defaultHero: DocsHero = {
  label: null,
  title: "Documentation",
  accent: null,
  lead: null,
};

export const DocsListHero = ({
  docsCount,
  sectionsCount,
  startDoc,
  updatedLabel,
  hero: configured,
}: DocsListHeroProps): JSX.Element => {
  const hero = configured ?? defaultHero;
  return (
    <section className="docs-opening border-b border-[var(--docs-text)] py-14 md:py-24 md:pb-[72px]">
      {hero.label && (
        <p className={`${docsClasses.label} mb-8`}>{hero.label}</p>
      )}
      <h1
        className={`${docsClasses.display} m-0 max-w-[16ch] text-5xl leading-[1.05] tracking-[-0.02em] md:text-7xl`}
      >
        {hero.title}
        {hero.accent && (
          <>
            {" "}
            <em className="text-[var(--docs-accent)]">{hero.accent}</em>
          </>
        )}
      </h1>
      {hero.lead && (
        <p className="mt-8 max-w-[52ch] text-lg leading-[1.65] text-[var(--docs-text-muted)]">
          {hero.lead}
        </p>
      )}
      <dl className="mt-10 flex flex-wrap gap-7 docs-font-label text-xs tracking-[0.06em] text-[var(--docs-text-light)] md:mt-14 md:gap-12">
        <div className="flex flex-col">
          <dt className="order-2">Documents</dt>
          <dd className="order-1 m-0 mb-0.5 font-medium text-[var(--docs-text)]">
            {docsCount}
          </dd>
        </div>
        <div className="flex flex-col">
          <dt className="order-2">Sections</dt>
          <dd className="order-1 m-0 mb-0.5 font-medium text-[var(--docs-text)]">
            {sectionsCount}
          </dd>
        </div>
        {updatedLabel && (
          <div className="flex flex-col">
            <dt className="order-2">Updated</dt>
            <dd className="order-1 m-0 mb-0.5 font-medium text-[var(--docs-text)]">
              {updatedLabel}
            </dd>
          </div>
        )}
      </dl>
      <div className="mt-9 flex flex-wrap gap-3.5">
        {startDoc && (
          <a className={docsClasses.primaryButton} href={hrefFor(startDoc)}>
            Start reading
          </a>
        )}
        <a className={docsClasses.button} href="#sections">
          Browse sections
        </a>
      </div>
    </section>
  );
};

export const DocsSectionIndex = ({
  groups,
}: {
  groups: GroupedDocs;
}): JSX.Element => (
  <aside
    className="docs-rail sticky top-8 hidden docs-font-label text-xs tracking-[0.06em] text-[var(--docs-text-light)] min-[861px]:block"
    aria-label="Documentation sections"
  >
    <p className="m-0 mb-3.5 font-medium text-[var(--docs-text)]">Sections</p>
    <ol className="m-0 list-none p-0">
      {groups.map((group, index) => (
        <li
          className="grid grid-cols-[32px_1fr] gap-2 py-1.5"
          key={group.section}
        >
          <span className="docs-font-display text-[var(--docs-text-light)] italic">
            {romanNumeral(index)}.
          </span>
          <a
            className="text-[var(--docs-text-muted)] hover:text-[var(--docs-accent-text)]"
            href={`#${sectionId(index)}`}
          >
            {group.section}
          </a>
        </li>
      ))}
    </ol>
  </aside>
);

export const DocsChapter = ({
  group,
  index,
  searchable,
}: {
  searchable?: boolean;
  group: GroupedDocs[number];
  index: number;
}): JSX.Element => (
  <article className="mb-16 last:mb-0" id={sectionId(index)}>
    <header className="mb-2 grid grid-cols-[36px_auto_1fr] items-baseline gap-x-3 border-b border-[var(--docs-border)] pb-3.5 md:grid-cols-[48px_auto_1fr] md:gap-x-5">
      <span className="text-right docs-font-display text-3xl leading-[1.1] text-[var(--docs-accent)] italic md:text-4xl">
        {romanNumeral(index)}.
      </span>
      <h2
        className={`${docsClasses.display} m-0 text-3xl leading-[1.1] tracking-[-0.015em] md:text-4xl`}
      >
        {group.section}
      </h2>
      <span className="docs-chapter__leader" />
    </header>
    <ol className="m-0 list-none p-0">
      {group.docs.map((doc) => (
        <li
          className="border-b border-[var(--docs-border-light)] last:border-b-0"
          key={doc.id}
          data-sections={
            searchable ? JSON.stringify(markdownSections(doc.body)) : undefined
          }
        >
          <a
            className="group block py-[18px] pl-12 md:pl-[68px]"
            href={hrefFor(doc)}
          >
            <p className="m-0 text-[22px] leading-[1.2] tracking-[-0.005em] transition-colors duration-150 group-hover:text-[var(--docs-accent-text)]">
              {doc.metadata.title}
            </p>
            {doc.metadata.description && (
              <p className="mt-1.5 mb-0 max-w-[70ch] text-sm leading-[1.55] text-[var(--docs-text-muted)]">
                {doc.metadata.description}
              </p>
            )}
          </a>
        </li>
      ))}
    </ol>
  </article>
);

export const DocsBreadcrumb = ({ title }: { title: string }): JSX.Element => (
  <nav
    className="mb-8 flex flex-wrap items-baseline gap-2.5 docs-font-label text-[11px] uppercase tracking-[0.06em] text-[var(--docs-text-light)]"
    aria-label="Breadcrumb"
  >
    <a
      className="text-[var(--docs-text-muted)] hover:text-[var(--docs-accent-text)]"
      href="/"
    >
      Home
    </a>
    <span>/</span>
    <a
      className="text-[var(--docs-text-muted)] hover:text-[var(--docs-accent-text)]"
      href="/docs"
    >
      Docs
    </a>
    <span>/</span>
    <span>{title}</span>
  </nav>
);

interface DocsDetailSidebarProps {
  groups: GroupedDocs;
  activeGroupIndex: number;
  activeSlug: string;
}

export const DocsDetailSidebar = ({
  groups,
  activeGroupIndex,
  activeSlug,
}: DocsDetailSidebarProps): JSX.Element => (
  <aside
    className="docs-detail-rail sticky top-24 hidden max-h-[calc(100vh-120px)] overflow-auto pr-2 min-[861px]:block"
    aria-label="Documentation navigation"
  >
    <nav className="docs-font-label text-xs tracking-[0.06em] text-[var(--docs-text-light)]">
      <p className="m-0 mb-4 border-b border-[var(--docs-text)] pb-3 text-[11px] uppercase tracking-[0.08em] text-[var(--docs-text-light)]">
        Documentation
      </p>
      <ol className="m-0 list-none p-0">
        {groups.map((group, index) => {
          const isActiveGroup = index === activeGroupIndex;
          return (
            <li
              className={isActiveGroup ? "mb-[22px]" : "mb-3.5"}
              key={group.section}
            >
              <a
                className={`mb-2 flex items-baseline gap-2.5 docs-font-label text-[11px] uppercase leading-[1.4] tracking-[0.06em] transition-colors duration-150 hover:text-[var(--docs-text)] ${isActiveGroup ? "text-[var(--docs-text)]" : "text-[var(--docs-text-muted)]"}`}
                href={`/docs#${sectionId(index)}`}
              >
                <span className="docs-font-display text-sm text-[var(--docs-accent-text)] italic">
                  {romanNumeral(index)}.
                </span>{" "}
                {group.section}
              </a>
              {isActiveGroup && (
                <ol className="mt-0.5 list-none p-0">
                  {group.docs.map((item) => {
                    const active = item.metadata.slug === activeSlug;
                    return (
                      <li key={item.id}>
                        <a
                          className={`docs-rail__doc relative block py-1.5 docs-font-body text-sm leading-[1.4] tracking-normal transition-[color,padding-left] duration-150 hover:text-[var(--docs-text)] ${active ? "pl-3.5 font-medium text-[var(--docs-accent-text)]" : "text-[var(--docs-text-muted)]"}`}
                          href={hrefFor(item)}
                          aria-current={active ? "page" : undefined}
                        >
                          {item.metadata.title}
                        </a>
                      </li>
                    );
                  })}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  </aside>
);

interface DocsPagerProps {
  section: string;
  prevDoc: DocWithData | null;
  nextDoc: DocWithData | null;
}

export const DocsPager = ({
  section,
  prevDoc,
  nextDoc,
}: DocsPagerProps): JSX.Element | null => {
  if (!prevDoc && !nextDoc) return null;

  return (
    <nav
      className="mt-12 grid grid-cols-1 gap-5 border-t border-[var(--docs-border)] pt-7 md:grid-cols-2"
      aria-label="Previous and next docs"
    >
      {prevDoc ? (
        <a
          className="group border-t border-[var(--docs-border-light)] pt-[18px] transition-colors duration-150 hover:border-[var(--docs-accent)]"
          data-cross-section={prevDoc.metadata.section !== section || undefined}
          href={hrefFor(prevDoc)}
        >
          <span className="block docs-font-label text-[10.5px] uppercase tracking-[0.22em] text-[var(--docs-text-light)]">
            Previous
          </span>
          <span className="mt-2 block docs-font-display text-[22px] leading-[1.2] text-[var(--docs-heading)] transition-colors duration-150 group-hover:text-[var(--docs-accent-text)]">
            ← {prevDoc.metadata.title}
          </span>
        </a>
      ) : (
        <span />
      )}
      {nextDoc && (
        <a
          className="group border-t border-[var(--docs-border-light)] pt-[18px] text-left transition-colors duration-150 hover:border-[var(--docs-accent)] md:text-right"
          data-cross-section={nextDoc.metadata.section !== section || undefined}
          href={hrefFor(nextDoc)}
        >
          <span className="block docs-font-label text-[10.5px] uppercase tracking-[0.22em] text-[var(--docs-text-light)]">
            Next
          </span>
          <span className="mt-2 block docs-font-display text-[22px] leading-[1.2] text-[var(--docs-heading)] transition-colors duration-150 group-hover:text-[var(--docs-accent-text)]">
            {nextDoc.metadata.title} →
          </span>
        </a>
      )}
    </nav>
  );
};
