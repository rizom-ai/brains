import { entityTypeLabel } from "@brains/utils/string-utils";
import type { RecentSiteBuild } from "./site-build-status";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";

/** Operator links follow the running host, not the domain of a future deploy. */
export function siteWorkspaceUrls(
  runtime: Pick<
    ServiceRuntime,
    "preferLocalUrls" | "localSiteUrl" | "siteUrl" | "previewUrl"
  >,
): Pick<ServiceRuntime, "siteUrl" | "previewUrl"> {
  if (!runtime.preferLocalUrls || !runtime.localSiteUrl) {
    return { siteUrl: runtime.siteUrl, previewUrl: runtime.previewUrl };
  }
  const preview = new URL(runtime.localSiteUrl);
  preview.hostname = "preview.localhost";
  return { siteUrl: runtime.localSiteUrl, previewUrl: preview.origin };
}

/** An entry the site may show, as the changes since the live site list it. */
export interface SiteEntryCandidate {
  entityType: string;
  id: string;
  title: string;
  created: string;
  updated: string;
}

export interface SiteChange {
  entityType: string;
  /** What people call the type, as Library names it. */
  typeLabel: string;
  id: string;
  title: string;
  change: "new" | "edited";
}

export interface SiteChanges {
  /** Everything changed since the live site was published. */
  total: number;
  /** The most recent of them, for the page to name. */
  entries: SiteChange[];
}

/** The page names a few changes; the headline counts them all. */
const NAMED_CHANGES = 5;

/**
 * What the next publish would change on the live site: the entries new or
 * edited since it was published, newest first. Before the site is live there
 * is nothing to compare against.
 */
export function siteChanges(
  candidates: readonly SiteEntryCandidate[],
  liveAt: string | undefined,
  /** What the site calls each type ("Field note" for posts). */
  entityDisplay?: Readonly<Record<string, { label?: string | undefined }>>,
): SiteChanges {
  if (liveAt === undefined) return { total: 0, entries: [] };
  const live = Date.parse(liveAt);
  const changed = candidates
    .filter((entry) => Date.parse(entry.updated) > live)
    .sort((a, b) => Date.parse(b.updated) - Date.parse(a.updated));
  return {
    total: changed.length,
    entries: changed.slice(0, NAMED_CHANGES).map((entry) => ({
      entityType: entry.entityType,
      typeLabel: entityTypeLabel(
        entry.entityType,
        entityDisplay?.[entry.entityType],
      ),
      id: entry.id,
      title: entry.title,
      change: Date.parse(entry.created) > live ? "new" : "edited",
    })),
  };
}

/**
 * How the preview stands against the live site, in one sentence, counting
 * the changes a publish would bring.
 */
export function siteHeadline(
  environments: ReadonlyArray<{
    environment: "preview" | "production";
    publishedAt: string | undefined;
  }>,
  changes: number,
): string {
  const at = (name: "preview" | "production"): number | undefined => {
    const published = environments.find(
      (item) => item.environment === name,
    )?.publishedAt;
    return published === undefined ? undefined : Date.parse(published);
  };
  const hasProduction = environments.some(
    (item) => item.environment === "production",
  );
  const hasPreview = environments.some(
    (item) => item.environment === "preview",
  );
  const previewAt = at("preview");
  const liveAt = at("production");
  if (hasProduction && liveAt === undefined)
    return "Your site is not live yet.";
  if (hasPreview && previewAt === undefined)
    return "Build a preview to see your site before it goes live.";
  if (changes > 0)
    return `The preview is ${changes} ${changes === 1 ? "change" : "changes"} ahead of your live site.`;
  if (previewAt !== undefined && liveAt !== undefined && previewAt > liveAt)
    return "The preview was built after the last publication.";
  return hasPreview
    ? "Your site is live. Drafts stay in preview."
    : "Your site is live.";
}

/** A build as the history lists it: what it did, when, and how it went. */
export interface SiteBuildHistoryItem {
  id: string;
  title: string;
  at: string;
  tone: "good" | "error" | "neutral";
  description?: string;
}

/** The builds history shows the latest few. */
const HISTORY_LENGTH = 6;

function buildTitle(build: RecentSiteBuild): string {
  const pages =
    build.routesBuilt === undefined ? "" : ` · ${build.routesBuilt} pages`;
  const live = build.environment === "production";
  switch (build.outcome) {
    case "succeeded":
      return live ? `Published${pages}` : `Preview built${pages}`;
    case "failed":
      return live ? "Publishing failed" : "Preview failed";
    case "cancelled":
      return live ? "Publishing cancelled" : "Preview cancelled";
    case "skipped":
      return live ? "Publishing skipped" : "Preview skipped";
  }
}

/** The latest builds that did something, preview and live together, newest first, in words. */
export function buildHistory(
  builds: readonly RecentSiteBuild[],
): SiteBuildHistoryItem[] {
  return (
    builds
      // A skipped build changed nothing; a run of them would crowd out the rest.
      .filter((build) => build.outcome !== "skipped")
      .sort((a, b) => Date.parse(b.completedAt) - Date.parse(a.completedAt))
      .slice(0, HISTORY_LENGTH)
      .map((build) => ({
        id: build.jobId,
        title: buildTitle(build),
        at: build.completedAt,
        tone:
          build.outcome === "succeeded"
            ? "good"
            : build.outcome === "failed"
              ? "error"
              : "neutral",
        ...(build.outcome === "failed" && build.message
          ? { description: build.message }
          : {}),
      }))
  );
}
