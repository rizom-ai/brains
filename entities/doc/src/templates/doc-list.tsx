import type { JSX } from "react";
import {
  DocsPageSection,
  DocsPageShell,
  type DocsChrome,
} from "@brains/docs-chrome";
import type { PaginationInfo } from "@brains/sdk/internal/presentation";
import type { DocWithData } from "../schemas/doc";
import type { DocsHero } from "../config";
import { groupDocs, sortDocs } from "./docs-design";
import { DocsChapter, DocsListHero, DocsSectionIndex } from "./docs-components";

export interface DocListProps {
  docs: DocWithData[];
  pagination?: PaginationInfo | null;
  baseUrl: string | null;
  hero?: DocsHero | null | undefined;
  chrome?: DocsChrome | null | undefined;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

function formatLatestUpdate(docs: DocWithData[]): string | undefined {
  const latestTimestamp = docs.reduce((latest, doc) => {
    const timestamp = Date.parse(doc.updated);
    return Number.isFinite(timestamp) && timestamp > latest
      ? timestamp
      : latest;
  }, Number.NEGATIVE_INFINITY);

  if (!Number.isFinite(latestTimestamp)) return undefined;

  const latest = new Date(latestTimestamp);
  return `${MONTH_NAMES[latest.getUTCMonth()]} ${latest.getUTCFullYear()}`;
}

const Hero = ({
  docs,
  hero,
}: {
  docs: DocWithData[];
  hero?: DocsHero | null | undefined;
}): JSX.Element => {
  const sortedDocs = sortDocs(docs);
  const readableDocs = sortedDocs.filter(
    (doc) => doc.metadata.slug !== "index",
  );

  return (
    <DocsListHero
      docsCount={docs.length}
      sectionsCount={groupDocs(sortedDocs).length}
      startDoc={readableDocs[0] ?? sortedDocs[0]}
      updatedLabel={formatLatestUpdate(docs)}
      hero={hero}
    />
  );
};

const Sections = ({
  docs,
  searchable = false,
}: {
  docs: DocWithData[];
  searchable?: boolean;
}): JSX.Element => {
  const groups = groupDocs(sortDocs(docs));

  return (
    <section
      className="grid items-start gap-10 py-12 md:grid-cols-[200px_minmax(0,1fr)] md:gap-20 md:py-20 md:pb-[120px]"
      id="sections"
    >
      <DocsSectionIndex groups={groups} />
      <div>
        {groups.map((group, index) => (
          <DocsChapter
            group={group}
            index={index}
            key={group.section}
            searchable={searchable}
          />
        ))}
      </div>
    </section>
  );
};

/** The page head: the hero's lead describes the docs when there is one. */
function shellProps(hero: DocsHero | null | undefined): {
  title: string;
  description: string;
} {
  return { title: "Documentation", description: hero?.lead ?? "Documentation" };
}

export const DocListTemplate = ({
  docs,
  hero,
  chrome,
}: DocListProps): JSX.Element => (
  <DocsPageShell {...shellProps(hero)} chrome={chrome}>
    <Hero docs={docs} hero={hero} />
    <Sections docs={docs} />
  </DocsPageShell>
);

/**
 * The docs home in two parts, so a site can set sections from other plugins
 * between the hero and the sections: the hero opens the page with the header,
 * the sections continue it.
 */
export const DocHomeHeroTemplate = ({
  docs,
  hero,
  chrome,
}: DocListProps): JSX.Element => (
  <DocsPageShell {...shellProps(hero)} chrome={chrome} continues>
    <Hero docs={docs} hero={hero} />
  </DocsPageShell>
);

/**
 * Only the header, for a docs home whose site draws its own opening below it:
 * the page's head and the configured header, and later parts continue it.
 */
export const DocHomeHeaderTemplate = ({
  hero,
  chrome,
}: DocListProps): JSX.Element => (
  <DocsPageShell {...shellProps(hero)} chrome={chrome} continues bleed>
    {null}
  </DocsPageShell>
);

export const DocHomeSectionsTemplate = ({
  docs,
}: DocListProps): JSX.Element => (
  <DocsPageSection>
    <Sections docs={docs} searchable />
  </DocsPageSection>
);
