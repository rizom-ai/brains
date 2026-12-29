/**
 * The changelog generator `.changeset/config.json` names, for both release
 * lanes. It writes the lines `@changesets/changelog-github` writes, links and
 * thanks included, but looks commits up in small requests.
 *
 * Upstream puts every lookup of a version step into one GraphQL request and
 * repeats a commit for each package it touches. Leaving prerelease mode writes
 * an entry for every changeset of the cycle, and GitHub refuses that request.
 *
 * The Changesets CLI imports this file in Node, not Bun: it can only use
 * syntax Node can strip, and import what Node can resolve.
 */
import { setTimeout as wait } from "node:timers/promises";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import upstream from "@changesets/changelog-github";
import DataLoader from "dataloader";

/**
 * GitHub answered 100 commits in about 5 seconds and refused 500. Its limit
 * is on the time a query takes, so this stays well below what succeeded.
 */
export const COMMITS_PER_REQUEST = 50;
const RETRY_DELAYS_MS = [2_000, 5_000, 15_000];

type ChangelogFunctions = typeof upstream;
type ReleaseLine = ChangelogFunctions["getReleaseLine"];
type DependencyReleaseLine = ChangelogFunctions["getDependencyReleaseLine"];

export type Fetch = (
  url: string,
  init: { method: string; headers: Record<string, string>; body: string },
) => Promise<Response>;

export interface ChangelogDependencies {
  fetch?: Fetch;
  sleep?: (ms: number) => Promise<unknown>;
  env?: Record<string, string | undefined>;
}

/** The Markdown links a changelog line opens with. */
interface CommitLinks {
  commit: string;
  pull: string | undefined;
  user: string | undefined;
}

const userSchema = z.object({ login: z.string(), url: z.string() });
const commitSchema = z.object({
  commitUrl: z.string(),
  associatedPullRequests: z.object({
    nodes: z.array(
      z.object({
        number: z.number(),
        url: z.string(),
        mergedAt: z.string().nullable(),
        author: userSchema.nullable(),
      }),
    ),
  }),
  author: z.object({ user: userSchema.nullable() }).nullable(),
});
type Commit = z.output<typeof commitSchema>;

const responseSchema = z.object({
  errors: z.array(z.unknown()).optional(),
  data: z
    .object({
      repository: z.record(z.string(), commitSchema.nullable()).nullable(),
    })
    .nullish(),
});

const optionsSchema = z.object({
  repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/u, "must be owner/name"),
});

/**
 * A summary may name its own pull request, commit or author. Upstream reads
 * those, so it writes such a line itself, lookup included.
 */
const summaryOverride =
  /^\s*(?:(?:pr|pull|pull\s+request):\s*#?\d|(?:commit|author|user):\s*\S)/imu;

/** GitHub could not answer this time; the same request may succeed. */
class TransientFailure extends Error {}

export function createChangelogFunctions({
  fetch = globalThis.fetch,
  sleep = wait,
  env = process.env,
}: ChangelogDependencies = {}): ChangelogFunctions {
  const loaders = new Map<string, DataLoader<string, CommitLinks>>();

  const linksFor = async (
    commit: string,
    options: unknown,
  ): Promise<CommitLinks> => {
    const { repo } = optionsSchema.parse(options);
    const loader =
      loaders.get(repo) ?? createCommitLoader(repo, { fetch, sleep, env });
    loaders.set(repo, loader);
    return loader.load(commit);
  };

  const getReleaseLine: ReleaseLine = async (changeset, type, options) => {
    const { commit, ...unlinked } = changeset;
    if (commit === undefined || summaryOverride.test(changeset.summary))
      return upstream.getReleaseLine(changeset, type, options);
    const [links, line] = await Promise.all([
      linksFor(commit, options),
      upstream.getReleaseLine(unlinked, type, options),
    ]);
    const prefix = [
      links.pull,
      links.commit,
      links.user && `Thanks ${links.user}!`,
    ].filter(Boolean);
    return line.replace("- ", () => `- ${prefix.join(" ")} - `);
  };

  const getDependencyReleaseLine: DependencyReleaseLine = async (
    changesets,
    dependencies,
    options,
  ) => {
    const line = await upstream.getDependencyReleaseLine(
      [],
      dependencies,
      options,
    );
    if (line === "") return line;
    const links = await Promise.all(
      changesets.flatMap(({ commit }) =>
        commit === undefined ? [] : [linksFor(commit, options)],
      ),
    );
    return line.replace(
      "[]",
      () => `[${links.map(({ commit }) => commit).join(", ")}]`,
    );
  };

  return { getReleaseLine, getDependencyReleaseLine };
}

/**
 * Looks each commit up once, one bounded request at a time. A request that
 * fails for good fails those queued behind it without sending them.
 */
function createCommitLoader(
  repo: string,
  { fetch, sleep, env }: Required<ChangelogDependencies>,
): DataLoader<string, CommitLinks> {
  let previous: Promise<unknown> = Promise.resolve();
  let requests = 0;

  const request = async (commits: string[]): Promise<CommitLinks[]> => {
    requests += 1;
    const label = `GitHub changelog lookup ${requests} (${commits.length} commits, ${commits[0]} to ${commits.at(-1)})`;
    const token = env["GITHUB_TOKEN"];
    if (!token)
      throw new Error(
        `${label} needs a GITHUB_TOKEN that can read ${repo} to link pull requests and authors.`,
      );
    const attempt = async (retries: readonly number[]): Promise<Commit[]> => {
      try {
        return await fetchCommits(commits, {
          fetch,
          repo,
          token,
          url: env["GITHUB_GRAPHQL_URL"] ?? "https://api.github.com/graphql",
        });
      } catch (error) {
        const reason = getErrorMessage(error);
        const [delay, ...later] = retries;
        if (!(error instanceof TransientFailure) || delay === undefined)
          throw new Error(
            `${label} failed after ${RETRY_DELAYS_MS.length - retries.length + 1} attempt(s): ${reason}`,
            { cause: error },
          );
        console.warn(`${label}: ${reason}; retrying in ${delay / 1_000}s`);
        await sleep(delay);
        return attempt(later);
      }
    };
    const found = await attempt(RETRY_DELAYS_MS);
    return found.map((commit, index) => commitLinks(commits[index], commit));
  };

  return new DataLoader<string, CommitLinks>(
    (commits) => {
      const turn = previous.then(() => request(commits));
      previous = turn;
      return turn;
    },
    { maxBatchSize: COMMITS_PER_REQUEST },
  );
}

async function fetchCommits(
  commits: readonly string[],
  {
    fetch,
    repo,
    token,
    url,
  }: { fetch: Fetch; repo: string; token: string; url: string },
): Promise<Commit[]> {
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Token ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ query: commitQuery(repo, commits) }),
  }).catch((error: unknown) => {
    throw new TransientFailure(`the request failed: ${String(error)}`);
  });
  // GitHub gives up on a slow query with 499 or a gateway error.
  if (response.status === 499 || response.status >= 500)
    throw new TransientFailure(`HTTP ${response.status}`);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const body: unknown = await response.json().catch((error: unknown) => {
    throw new TransientFailure(`the answer was cut off: ${String(error)}`);
  });
  const { data, errors } = responseSchema.parse(body);
  if (errors !== undefined || !data?.repository)
    throw new Error(`GitHub returned ${JSON.stringify(errors ?? body)}`);
  const { repository } = data;
  return commits.map((commit) => {
    const found = repository[`a${commit}`];
    if (!found) throw new Error(`${repo} on GitHub has no commit ${commit}`);
    return found;
  });
}

function commitQuery(repo: string, commits: readonly string[]): string {
  const [owner, name] = repo.split("/");
  const lookups = commits.map(
    (commit) =>
      `a${commit}: object(expression: ${JSON.stringify(commit)}) { ...links }`,
  );
  return `query {
  repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {
    ${lookups.join("\n    ")}
  }
}
fragment links on Commit {
  commitUrl
  associatedPullRequests(first: 50) {
    nodes { number url mergedAt author { login url } }
  }
  author { user { login url } }
}`;
}

/** As upstream chooses: the pull request merged first, and its author. */
function commitLinks(sha: string | undefined, commit: Commit): CommitLinks {
  const [pull] = commit.associatedPullRequests.nodes
    .slice()
    .sort((a, b) => mergeTime(a.mergedAt) - mergeTime(b.mergedAt));
  const user = pull ? pull.author : commit.author?.user;
  return {
    commit: `[\`${sha?.slice(0, 7)}\`](${commit.commitUrl})`,
    pull: pull && `[#${pull.number}](${pull.url})`,
    user: user ? `[@${user.login}](${user.url})` : undefined,
  };
}

function mergeTime(mergedAt: string | null): number {
  return mergedAt === null ? Number.MAX_VALUE : Date.parse(mergedAt);
}

const changelogFunctions: ReturnType<typeof createChangelogFunctions> =
  createChangelogFunctions();
export default changelogFunctions;
