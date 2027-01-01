import {
  generateMarkdownWithFrontmatter,
  parseTypedFrontmatter,
} from "@brains/sdk/internal/entity-runtime";
import { isoWeekOf, type IsoWeek } from "../lib/iso-week";
import {
  trafficSnapshotFrontmatterSchema,
  type TrafficSnapshot,
  type TrafficSnapshotFrontmatter,
  type TrafficSnapshotMetadata,
} from "./schema";

const formatCount = (n: number): string => n.toLocaleString("en");

/** The ISO week a snapshot covers, from its first day. */
function weekOf(frontmatter: TrafficSnapshotFrontmatter): IsoWeek {
  const first = frontmatter.days[0];
  if (!first) throw new Error("A traffic snapshot holds at least one day");
  return isoWeekOf(first.date);
}

/** The body: the week's totals in a sentence, then a row per day. */
function summarize(frontmatter: TrafficSnapshotFrontmatter): string {
  const totals = weekTotals(frontmatter);
  const week = weekOf(frontmatter);
  const rows = frontmatter.days.map(
    (day) =>
      `| ${day.date} | ${formatCount(day.pageviews)}${day.estimated ? " (estimate)" : ""} | ${formatCount(day.visits)} |`,
  );
  return [
    `# Traffic ${week.id}`,
    "",
    `${formatCount(totals.pageviews)} pageviews and ${formatCount(totals.visits)} visits from ${week.start} to ${week.end}.`,
    "",
    "| Date | Pageviews | Visits |",
    "| --- | --- | --- |",
    ...rows,
    "",
  ].join("\n");
}

/** Whether a passage is one `summarize` wrote: the week, its totals, its days. */
export function isSnapshotSummary(passage: string): boolean {
  return (
    /^# Traffic \d{4}-W\d{2}$/u.test(passage) ||
    /^[\d,]+ pageviews and [\d,]+ visits from \S+ to \S+\.$/u.test(passage) ||
    passage.startsWith("| Date | Pageviews | Visits |\n")
  );
}

function weekTotals(frontmatter: TrafficSnapshotFrontmatter): {
  pageviews: number;
  visits: number;
} {
  return frontmatter.days.reduce(
    (sum, day) => ({
      pageviews: sum.pageviews + day.pageviews,
      visits: sum.visits + day.visits,
    }),
    { pageviews: 0, visits: 0 },
  );
}

/**
 * How a traffic snapshot's document is written and read: the per-day
 * numbers in its header, its body rebuilt from them, and the week's title
 * and totals as its metadata. What the capture writes with and the reports
 * and the declared type read with.
 */
export const trafficSnapshotAdapter: {
  /** The snapshot's markdown, its body rebuilt from the numbers. */
  createContent(frontmatter: TrafficSnapshotFrontmatter): string;
  parseContent(content: string): TrafficSnapshotFrontmatter;
  metadataFor(frontmatter: TrafficSnapshotFrontmatter): TrafficSnapshotMetadata;
  fromMarkdown(markdown: string): Partial<TrafficSnapshot>;
} = Object.freeze({
  createContent(frontmatter: TrafficSnapshotFrontmatter): string {
    const parsed = trafficSnapshotFrontmatterSchema.parse(frontmatter);
    return generateMarkdownWithFrontmatter(summarize(parsed), parsed);
  },
  parseContent(content: string): TrafficSnapshotFrontmatter {
    return parseTypedFrontmatter(
      "traffic-snapshot",
      content,
      trafficSnapshotFrontmatterSchema,
    );
  },
  metadataFor(
    frontmatter: TrafficSnapshotFrontmatter,
  ): TrafficSnapshotMetadata {
    return {
      title: `Traffic ${weekOf(frontmatter).id}`,
      ...weekTotals(frontmatter),
    };
  },
  fromMarkdown(markdown: string): Partial<TrafficSnapshot> {
    return {
      entityType: "traffic-snapshot",
      visibility: "restricted",
      content: markdown,
      metadata: trafficSnapshotAdapter.metadataFor(
        trafficSnapshotAdapter.parseContent(markdown),
      ),
    };
  },
});
