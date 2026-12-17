import { z } from "@brains/utils/zod";
import { RegistryNotReady, untilPublished } from "./registry-propagation";

/** The prerelease tag changesets publishes to once latest is the stable line's. */
const PRE_TAG = "alpha";

/** Dist-tags settle with the publish; a wrong tag past this is wrong. */
const DIST_TAG_DEADLINE_MS = 5 * 60_000;

const isStable = (version: string): boolean => !version.includes("-");

export interface PublishedTags {
  versions: readonly string[];
  distTags: Readonly<Record<string, string>>;
}

/**
 * What is wrong with a package's dist-tags after `published` went out, if
 * anything. `latest` is what `npm install` gives everyone:
 *
 * - a stable release takes it;
 * - before any stable release, the prerelease line owns it;
 * - after one, a prerelease leaves it on the stable line and takes the pre tag.
 */
export function distTagProblem(
  published: string,
  { versions, distTags }: PublishedTags,
): string | undefined {
  const latest = distTags["latest"];
  if (isStable(published))
    return latest === published
      ? undefined
      : `latest is ${latest ?? "unset"}, not the stable release ${published}`;
  if (!versions.some(isStable))
    return latest === published
      ? undefined
      : `latest is ${latest ?? "unset"}, not ${published}; with no stable release, the prerelease line owns latest`;
  if (latest === undefined || !isStable(latest))
    return `latest is ${latest ?? "unset"}, but a stable release exists: a prerelease must not take latest from it`;
  return distTags[PRE_TAG] === published
    ? undefined
    : `${PRE_TAG} is ${distTags[PRE_TAG] ?? "unset"}, not ${published}`;
}

const packumentSchema = z.object({
  versions: z.record(z.string(), z.unknown()),
  "dist-tags": z.record(z.string(), z.string()),
});

interface Dependencies {
  fetch?: (input: string | URL | Request) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  deadlineMs?: number;
}

/**
 * Fails unless the registry tags `target` as distTagProblem requires. Tags
 * still as they were before the publish are waited out for a few minutes.
 */
export async function verifyDistTags(
  target: { name: string; version: string },
  dependencies: Dependencies = {},
): Promise<void> {
  const fetcher = dependencies.fetch ?? fetch;
  const label = `${target.name}@${target.version}`;
  const url = `https://registry.npmjs.org/${encodeURIComponent(target.name)}`;
  try {
    await untilPublished(
      async () => {
        const response = await fetcher(url).catch((error: unknown) => {
          throw new RegistryNotReady(`Cannot fetch ${url}`, { cause: error });
        });
        if (!response.ok)
          throw new RegistryNotReady(`HTTP ${response.status} from ${url}`);
        const packument = packumentSchema.parse(await response.json());
        const problem = distTagProblem(target.version, {
          versions: Object.keys(packument.versions),
          distTags: packument["dist-tags"],
        });
        if (problem) throw new RegistryNotReady(`${label}: ${problem}`);
      },
      {
        deadlineMs: dependencies.deadlineMs ?? DIST_TAG_DEADLINE_MS,
        ...(dependencies.sleep ? { sleep: dependencies.sleep } : {}),
        ...(dependencies.now ? { now: dependencies.now } : {}),
      },
    );
  } catch (error) {
    if (error instanceof RegistryNotReady)
      throw new Error(`Wrong dist-tags for ${label}: ${error.message}`, {
        cause: error,
      });
    throw error;
  }
}
