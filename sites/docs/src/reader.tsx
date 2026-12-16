/** @jsxImportSource react */
import type { JSX } from "react";
import { askSection } from "./ask";
import {
  defineSection,
  sectionGroup,
  z,
  type SiteSectionGroup,
} from "@rizom/site";

type FilterFields = z.ZodObject<
  Record<"label" | "clear" | "empty", z.ZodString>
>;
const filter: FilterFields = z.object({
  label: z.string(),
  clear: z.string(),
  empty: z.string(),
});

const askLabel = "Ask about this page";
const contents: z.ZodObject<{
  title: z.ZodString;
  filter: FilterFields;
  ask: z.ZodDefault<z.ZodString>;
}> = z.object({ title: z.string(), filter, ask: z.string().default(askLabel) });
const directory: z.ZodObject<{
  title: z.ZodString;
  filter: FilterFields;
  startLabel: z.ZodString;
  startHref: z.ZodString;
}> = z.object({
  title: z.string(),
  filter,
  startLabel: z.string(),
  startHref: z.string().regex(/^\/[a-z][a-z0-9/-]*$/),
});

export const startingContents: z.output<typeof contents> = {
  title: "Contents",
  ask: askLabel,
  filter: {
    label: "Find a heading",
    clear: "Clear",
    empty: "No matching headings. Try a shorter phrase.",
  },
};

export const startingDirectory: z.output<typeof directory> = {
  title: "Reference",
  filter: {
    label: "Find a doc, guide or section",
    clear: "Clear",
    empty: "No matches. Try a shorter phrase or clear the search to browse.",
  },
  startLabel: "Getting Started",
  startHref: "/docs/getting-started",
};

/** Hidden until the page has a list to filter. No remote search or form submission. */
function Filter({ label, clear, empty }: z.output<typeof filter>): JSX.Element {
  return (
    <div className="ds-filter" hidden>
      <label>
        {label}
        <input type="search" name="q" />
      </label>
      <button type="button" hidden>
        {clear}
      </button>
      <p role="status" data-empty={empty} />
    </div>
  );
}

export function readerCopy(copy: unknown): z.output<typeof contents> {
  const parsed = contents.safeParse(copy);
  return parsed.success ? parsed.data : startingContents;
}

export function Contents({ copy }: { copy: unknown }): JSX.Element {
  const words = readerCopy(copy);
  return (
    <>
      <button
        type="button"
        className="ds-cta ds-contents-toggle"
        popoverTarget="ds-contents"
        hidden
      >
        <span>{words.title}</span>
        <svg
          viewBox="0 0 20 20"
          width="20"
          height="20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          aria-hidden="true"
        >
          <path d="M2 5h2m3 0h11M2 10h2m3 0h11M2 15h2m3 0h11" />
        </svg>
      </button>
      <nav id="ds-contents" popover="auto" aria-label={words.title} hidden>
        <Filter {...words.filter} />
        <ol />
      </nav>
    </>
  );
}

function Directory(words: z.output<typeof directory>): JSX.Element {
  return (
    <div className="dh-wrap">
      <header className="ds-directory docs-opening">
        <h1>{words.title}</h1>
        <a href={words.startHref}>
          {words.startLabel} <span aria-hidden="true">→</span>
        </a>
        <Filter {...words.filter} />
      </header>
    </div>
  );
}

export const readerSections: SiteSectionGroup = sectionGroup("reader", {
  ask: askSection,
  directory: defineSection(directory, Directory, {
    title: "Documentation index",
    description: "The title, starting link and filter for the handbook.",
  }),
  contents: defineSection(contents, (): JSX.Element => <></>, {
    title: "Contents menu",
    description: "Navigation within a reference or guide.",
  }),
});
