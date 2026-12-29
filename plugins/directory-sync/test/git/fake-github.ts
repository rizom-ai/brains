import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import type { GitHubHost } from "../../src/lib/github-repository";
import { runGit } from "./real-git";

/**
 * GitHub, as the brain meets it: real bare repositories on disk, and an HTTP
 * API that answers about them. Handed to the broker and the plugin in place
 * of the real addresses.
 */
export interface FakeGitHub {
  host: GitHubHost;
  /** Create a repository, private and empty, that `token` can write to. */
  create(repo: string, metadata?: Record<string, unknown>): Promise<void>;
  /** What the API says about a repository, besides what it holds. */
  describe(repo: string, metadata: Record<string, unknown>): void;
  /** Whether the API answers at all. */
  reachable: boolean;
  /** Called with each API path, before it is answered. */
  onRequest: ((path: string) => Promise<void> | void) | undefined;
  requests: string[];
  id(repo: string): number;
  git(repo: string, ...args: string[]): Promise<string>;
  stop(): Promise<void>;
}

export const TOKEN = "fixture_only";

export function fakeGitHub(root: string): FakeGitHub {
  // Found once: a test may put another `git` first in the path.
  const executable = Bun.which("git") ?? "git";
  const known = new Map<string, Record<string, unknown>>();
  const path = (repo: string): string => join(root, "github", `${repo}.git`);
  const git = async (repo: string, ...args: string[]): Promise<string> =>
    (await runGit(args, path(repo), undefined, executable)).trim();
  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch: async (request): Promise<Response> => {
      const url = new URL(request.url);
      const asked = `${url.pathname.replace("/repos/", "")}${url.search}`;
      github.requests.push(asked);
      await github.onRequest?.(asked);
      if (!github.reachable) return new Response("down", { status: 503 });
      if (request.headers.get("authorization") !== `Bearer ${TOKEN}`)
        return new Response("no", { status: 401 });
      const [owner, name, rest] = url.pathname
        .replace("/repos/", "")
        .split("/");
      const repo = `${owner}/${name}`;
      const metadata = known.get(repo);
      if (!metadata) return new Response("no", { status: 404 });
      if (rest !== "branches") return Response.json(metadata);
      const heads = await git(
        repo,
        "for-each-ref",
        "--format=%(refname:short)",
        "refs/heads",
      );
      return Response.json(
        heads
          .split("\n")
          .filter(Boolean)
          .map((branch) => ({ name: branch })),
      );
    },
  });
  const github: FakeGitHub = {
    host: {
      api: `http://127.0.0.1:${server.port}`,
      git: `file://${join(root, "github")}`,
      protocol: "file",
    },
    reachable: true,
    onRequest: undefined,
    requests: [],
    id: (repo) => Number(known.get(repo)?.["id"]),
    git,
    describe: (repo, metadata) => {
      known.set(repo, { ...known.get(repo), ...metadata });
    },
    create: async (repo, metadata = {}): Promise<void> => {
      mkdirSync(dirname(path(repo)), { recursive: true });
      await runGit(
        ["init", "--bare", "--initial-branch=main", path(repo)],
        "/",
      );
      known.set(repo, {
        id: 42 + known.size,
        full_name: repo,
        private: true,
        visibility: "private",
        archived: false,
        disabled: false,
        fork: false,
        permissions: { push: true },
        ...metadata,
      });
    },
    stop: () => server.stop(true),
  };
  return github;
}
