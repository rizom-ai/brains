import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { runProcess } from "@brains/utils/run-process";
import { z } from "@brains/utils/zod";
import upstream from "@changesets/changelog-github";
import {
  COMMITS_PER_REQUEST,
  createChangelogFunctions,
  type Fetch,
} from "./changelog-github";

const options = { repo: "rizom-ai/brains" };
const env = { GITHUB_TOKEN: "test-token" };
const repositoryRoot = join(import.meta.dir, "..");

function sha(index: number): string {
  return index.toString(16).padStart(40, "0");
}

function changeset(
  index: number,
  summary = `Change ${index}`,
): Parameters<typeof upstream.getReleaseLine>[0] {
  return { id: `core--${index}`, summary, releases: [], commit: sha(index) };
}

const people = {
  ada: { login: "ada", url: "https://github.com/ada" },
  bob: { login: "bob", url: "https://github.com/bob" },
};

function pull(
  number: number,
  mergedAt: string | null,
  author: (typeof people)["ada"] | null,
): Record<string, unknown> {
  const url = `https://github.com/rizom-ai/brains/pull/${number}`;
  return { number, url, mergedAt, author };
}

/** Commits GitHub knows more about than their link. */
const known: Record<
  string,
  { pulls?: Record<string, unknown>[]; user?: (typeof people)["ada"] | null }
> = {
  // One pull request, whose author is thanked rather than the committer.
  [sha(1)]: { pulls: [pull(11, "2026-01-02T00:00:00Z", people.ada)] },
  // Pushed without a pull request.
  [sha(2)]: {},
  // Unmerged, merged later and merged first: the first merge counts.
  [sha(3)]: {
    pulls: [
      pull(31, null, people.bob),
      pull(32, "2026-03-02T00:00:00Z", people.bob),
      pull(33, "2026-03-01T00:00:00Z", people.ada),
    ],
  },
  // A deleted account.
  [sha(4)]: { pulls: [pull(41, "2026-01-02T00:00:00Z", null)] },
  // A commit whose email belongs to no account.
  [sha(5)]: { user: null },
};

function commitNode(commit: string): Record<string, unknown> {
  const { pulls = [], user = people.bob } = known[commit] ?? {};
  return {
    commitUrl: `https://github.com/rizom-ai/brains/commit/${commit}`,
    associatedPullRequests: { nodes: pulls },
    author: { user },
  };
}

function lookedUp(body: string): string[] {
  const { query } = z.object({ query: z.string() }).parse(JSON.parse(body));
  return [...query.matchAll(/\ba([0-9a-f]{40}): object/gu)].flatMap(
    ([, commit]) => commit ?? [],
  );
}

/** Answers as GitHub does: a query for too many commits is given up on. */
function answer(body: string): Response {
  const commits = lookedUp(body);
  if (commits.length > 100) return new Response("", { status: 499 });
  const repository = Object.fromEntries(
    commits.map((commit) => [`a${commit}`, commitNode(commit)]),
  );
  // Upstream names the repository a0.
  return Response.json({ data: { repository, a0: repository } });
}

interface FakeGitHub {
  fetch: Fetch;
  requests: string[][];
  mostAtOnce: () => number;
}

function fakeGitHub(
  respond: (body: string, request: number) => Response | Promise<Response> = (
    body,
  ) => answer(body),
): FakeGitHub {
  const requests: string[][] = [];
  let open = 0;
  let most = 0;
  return {
    requests,
    mostAtOnce: () => most,
    fetch: async (_url, { body }): Promise<Response> => {
      requests.push(lookedUp(body));
      open += 1;
      most = Math.max(most, open);
      await Bun.sleep(0);
      open -= 1;
      return respond(body, requests.length);
    },
  };
}

function recordedSleep(): {
  waits: number[];
  sleep: (ms: number) => Promise<void>;
} {
  const waits: number[] = [];
  return {
    waits,
    sleep: async (ms): Promise<void> => {
      waits.push(ms);
    },
  };
}

async function failure(work: Promise<unknown>): Promise<string> {
  return work.then(
    () => "succeeded",
    (error: unknown) => getErrorMessage(error),
  );
}

function range(length: number, start = 0): number[] {
  return Array.from({ length }, (_, index) => start + index);
}

describe("changelog lookups", () => {
  test("a prerelease exit's worth of commits goes out in small requests, one at a time", async () => {
    const github = fakeGitHub();
    const functions = createChangelogFunctions({ fetch: github.fetch, env });
    const changesets = range(2_256).map((index) => changeset(index));

    // Every package lists the same changesets, as the fixed core group does.
    const packages = await Promise.all(
      range(3).flatMap(() => [
        Promise.all(
          changesets.map((each) =>
            functions.getReleaseLine(each, "patch", options),
          ),
        ),
        functions.getDependencyReleaseLine(changesets, [dependency], options),
      ]),
    );

    expect(packages).toHaveLength(6);
    expect(github.requests).toHaveLength(
      Math.ceil(changesets.length / COMMITS_PER_REQUEST),
    );
    expect(
      Math.max(...github.requests.map((commits) => commits.length)),
    ).toBeLessThanOrEqual(COMMITS_PER_REQUEST);
    expect(github.requests.flat()).toEqual(range(2_256).map(sha));
    expect(github.mostAtOnce()).toBe(1);
  });

  test("a single changeset is one request", async () => {
    const github = fakeGitHub();
    const functions = createChangelogFunctions({ fetch: github.fetch, env });

    await functions.getReleaseLine(changeset(1), "patch", options);
    await functions.getReleaseLine(changeset(1), "patch", options);

    expect(github.requests).toEqual([[sha(1)]]);
  });

  test.each([
    ["499", async (): Promise<Response> => new Response("", { status: 499 })],
    ["502", async (): Promise<Response> => new Response("", { status: 502 })],
    ["a cut-off answer", async (): Promise<Response> => new Response("{")],
    [
      "a dropped connection",
      async (): Promise<Response> => {
        throw new Error("socket hang up");
      },
    ],
  ])("%s is retried and then succeeds", async (_name, fail) => {
    const github = fakeGitHub((body, request) =>
      request < 3 ? fail() : answer(body),
    );
    const { sleep, waits } = recordedSleep();
    const functions = createChangelogFunctions({
      fetch: github.fetch,
      sleep,
      env,
    });

    expect(
      await functions.getReleaseLine(changeset(2), "patch", options),
    ).toContain("Change 2");
    expect(github.requests).toHaveLength(3);
    expect(waits).toEqual([2_000, 5_000]);
  });

  test("a request GitHub keeps refusing names its commits and stops the ones behind it", async () => {
    const github = fakeGitHub((body, request) =>
      request === 1 ? answer(body) : new Response("", { status: 502 }),
    );
    const { sleep, waits } = recordedSleep();
    const functions = createChangelogFunctions({
      fetch: github.fetch,
      sleep,
      env,
    });

    const message = await failure(
      functions.getDependencyReleaseLine(
        range(COMMITS_PER_REQUEST * 4).map((index) => changeset(index)),
        [dependency],
        options,
      ),
    );

    expect(message).toBe(
      `GitHub changelog lookup 2 (${COMMITS_PER_REQUEST} commits, ${sha(COMMITS_PER_REQUEST)} to ${sha(COMMITS_PER_REQUEST * 2 - 1)}) failed after 4 attempt(s): HTTP 502`,
    );
    expect(waits).toEqual([2_000, 5_000, 15_000]);
    expect(github.requests).toHaveLength(5);
  });

  test.each([
    [
      "a refused token",
      (): Response => new Response("", { status: 401 }),
      "HTTP 401",
    ],
    [
      "a GraphQL error",
      (): Response => Response.json({ errors: [{ message: "no such field" }] }),
      "no such field",
    ],
    [
      "a commit GitHub does not have",
      (): Response =>
        Response.json({ data: { repository: { [`a${sha(2)}`]: null } } }),
      `rizom-ai/brains on GitHub has no commit ${sha(2)}`,
    ],
  ])("%s fails at once", async (_name, respond, reason) => {
    const github = fakeGitHub(respond);
    const functions = createChangelogFunctions({ fetch: github.fetch, env });

    expect(
      await failure(functions.getReleaseLine(changeset(2), "patch", options)),
    ).toContain(reason);
    expect(github.requests).toHaveLength(1);
  });

  test("a missing token is named before anything is requested", async () => {
    const github = fakeGitHub();
    const functions = createChangelogFunctions({
      fetch: github.fetch,
      env: {},
    });

    expect(
      await failure(functions.getReleaseLine(changeset(1), "patch", options)),
    ).toContain("GITHUB_TOKEN");
    expect(github.requests).toHaveLength(0);
  });
});

const dependency: Parameters<
  typeof upstream.getDependencyReleaseLine
>[1][number] = {
  name: "@brains/utils",
  type: "patch",
  oldVersion: "0.2.0-alpha.1",
  newVersion: "0.2.0-alpha.2",
  changesets: [],
  packageJson: { name: "@brains/utils", version: "0.2.0-alpha.1" },
  dir: "shared/utils",
};

describe("changelog lines", () => {
  // Upstream reads its GitHub address and token from the environment only.
  const variables = ["GITHUB_GRAPHQL_URL", "GITHUB_TOKEN"] as const;
  let before: (string | undefined)[];
  let server: ReturnType<typeof Bun.serve>;

  beforeEach(() => {
    before = variables.map((name) => process.env[name]);
    server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      fetch: async (request) => answer(await request.text()),
    });
    process.env["GITHUB_GRAPHQL_URL"] = server.url.href;
    process.env["GITHUB_TOKEN"] = "test-token";
  });

  afterEach(async () => {
    variables.forEach((name, index) => {
      const value = before[index];
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    });
    await server.stop(true);
  });

  const changesets = [
    ...range(5, 1).map((index) => changeset(index)),
    changeset(
      6,
      "Fixes #12, see [#13](https://example.com).\n\n- one $& \n- two",
    ),
    changeset(7, ""),
    changeset(8, "commit: 0000000000000000000000000000000000000001\n\nNamed"),
    changeset(9, "author: @carol\nWritten by someone else"),
    { id: "core--uncommitted", summary: "Not committed", releases: [] },
  ];

  test.each(changesets.map((each) => [each.id, each] as const))(
    "%s reads as upstream writes it",
    async (_id, each) => {
      const line = await createChangelogFunctions().getReleaseLine(
        each,
        "patch",
        options,
      );
      expect(line).toBe(await upstream.getReleaseLine(each, "patch", options));
    },
  );

  test("updated dependencies read as upstream writes them", async () => {
    const functions = createChangelogFunctions();
    const lines = async (
      generator: typeof upstream,
    ): Promise<readonly string[]> =>
      Promise.all([
        generator.getDependencyReleaseLine(changesets, [dependency], options),
        generator.getDependencyReleaseLine([], [dependency], options),
        generator.getDependencyReleaseLine(changesets, [], options),
      ]);
    expect(await lines(functions)).toEqual([...(await lines(upstream))]);
  });

  test("a line links its pull request and commit and thanks the author", async () => {
    expect(
      await createChangelogFunctions().getReleaseLine(
        changeset(3),
        "patch",
        options,
      ),
    ).toBe(
      `\n\n- [#33](https://github.com/rizom-ai/brains/pull/33) [\`0000000\`](https://github.com/rizom-ai/brains/commit/${sha(3)}) Thanks [@ada](https://github.com/ada)! - Change 3\n`,
    );
  });
});

// The Changesets CLI resolves the generator from .changeset and imports it in
// Node, which cannot load everything Bun can.
test("Node loads the generator the Changesets config names", async () => {
  const { changelog } = z
    .object({ changelog: z.tuple([z.string(), z.unknown()]) })
    .parse(
      await Bun.file(join(repositoryRoot, ".changeset/config.json")).json(),
    );
  const result = await runProcess(
    [
      "node",
      "--input-type=module",
      "--eval",
      "const { default: generator } = await import(process.argv[1]); console.log(Object.keys(generator).sort().join());",
      join(repositoryRoot, ".changeset", changelog[0]),
    ],
    { cwd: repositoryRoot },
  );
  expect(result.stdout.trim()).toBe("getDependencyReleaseLine,getReleaseLine");
});
