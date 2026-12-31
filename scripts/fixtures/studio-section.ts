import type {
  ComposedSection,
  SectionEntry,
  SectionPage,
} from "../../plugins/studio/src/section-contract";

const NOW = "2026-07-11T10:00:00.000Z";
const entry = (
  id: string,
  title: string,
  typeLabel: string,
  more: Partial<SectionEntry> = {},
): SectionEntry => ({
  id,
  entityType: "posts",
  typeLabel,
  title,
  href: `/studio/entities/posts/${id}`,
  ...more,
});

const LIBRARY: SectionEntry[] = [
  "A console that travels well",
  "What the harbor taught us about slow software",
  "Field notes from the public garden",
  "Reading together, a year on",
  "Trust and identity in small groups",
  "Why the archive keeps its mistakes",
].map((title, index) =>
  entry(
    `field-${index}`,
    title,
    index % 2 === 0 ? "Field note" : "Newsletter",
    {
      at: `2026-07-${String(11 - index).padStart(2, "0")}T08:00:00.000Z`,
    },
  ),
);

const PAGES: Record<ComposedSection, Omit<SectionPage, "now">> = {
  work: {
    bands: [
      {
        id: "due",
        title: "Due",
        empty: "Nothing is due in the next two weeks.",
        entries: [
          entry("partner-update", "Send the partner update", "Task", {
            due: { label: "Due", day: "2026-07-09", overdue: true },
          }),
          entry(
            "harbor-grant",
            "Harbor program for shared archives",
            "Opportunity",
            {
              due: { label: "Deadline", day: "2026-07-18", overdue: false },
            },
          ),
        ],
      },
      {
        id: "moved",
        title: "Moved lately",
        empty: "Nothing has moved yet.",
        entries: [
          entry("harbor", "Harbor walk", "Project", {
            at: "2026-07-11T09:00:00.000Z",
          }),
        ],
      },
    ],
    states: {},
    next: null,
  },
  library: {
    bands: [
      {
        id: "entries",
        title: "Newest",
        empty: "Nothing has been written yet.",
        entries: LIBRARY,
      },
    ],
    states: {},
    next: 30,
  },
  publish: {
    bands: [
      {
        id: "queued",
        title: "On its way",
        empty: "Nothing is waiting to go out.",
        entries: [
          entry("field-notes", "Field notes", "Field note", { failed: true }),
          entry("summer-letter", "The summer letter", "Newsletter"),
        ],
      },
      {
        id: "published",
        title: "Went out",
        empty: "Nothing has been published yet.",
        entries: LIBRARY.slice(2, 5),
      },
    ],
    states: {
      "content-pipeline:publishing": { label: "1 failed", tone: "error" },
      "site-builder:site": { label: "Up to date", tone: "good" },
    },
    next: null,
  },
  brain: { bands: [], states: {}, next: null },
  settings: {
    bands: [],
    states: {
      "directory-sync:sync": { label: "Needs attention", tone: "warn" },
    },
    next: null,
  },
};

/** What a section's own page reads from the server. */
export function sectionFixture(id: ComposedSection): SectionPage {
  return { now: NOW, ...PAGES[id] };
}
