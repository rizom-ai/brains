import { createTempDir } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
import { runProcessOrThrow } from "@brains/utils/run-process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { onboardUser } from "../src/onboard-user";

async function createPilotRepo(files: Record<string, string>): Promise<string> {
  const root = await createTempDir("brains-ops-content-repo-");

  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = join(root, relativePath);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content);
  }

  return root;
}

async function runGit(args: string[], cwd?: string): Promise<string> {
  return (
    await runProcessOrThrow(["git", ...args], cwd === undefined ? {} : { cwd })
  ).trim();
}

async function createBareRemote(): Promise<string> {
  const root = await createTempDir("brains-ops-content-remote-");
  const remotePath = join(root, "remote.git");
  await runGit(["init", "--bare", remotePath]);
  return remotePath;
}

async function populateRemote(
  remotePath: string,
  files: Record<string, string>,
): Promise<void> {
  const worktree = await createTempDir("brains-ops-content-worktree-");
  await runGit(["clone", remotePath, worktree]);
  await runGit(["config", "user.name", "Test User"], worktree);
  await runGit(["config", "user.email", "test@example.com"], worktree);

  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = join(worktree, relativePath);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content);
  }

  await runGit(["add", "."], worktree);
  await runGit(["commit", "-m", "seed"], worktree);
  await runGit(["push", "origin", "HEAD:main"], worktree);
}

async function readRemoteFile(
  remotePath: string,
  filePath: string,
): Promise<string> {
  return runProcessOrThrow([
    "git",
    "--git-dir",
    remotePath,
    "show",
    `main:${filePath}`,
  ]);
}

function getAuthorization(headers: RequestInit["headers"]): string | undefined {
  if (!headers) {
    return undefined;
  }

  if (headers instanceof Headers) {
    return headers.get("Authorization") ?? undefined;
  }

  if (Array.isArray(headers)) {
    return headers.find(([key]) => key === "Authorization")?.[1];
  }

  const value = headers["Authorization"];
  return typeof value === "string" ? value : undefined;
}

const placeholderAnchorProfile = `---
kind: person
name: Your Name Here
description: Replace this with something that actually describes you.
---

(Delete this and write your own. Rover won't judge.)
`;

const baseFiles = {
  "pilot.yaml": `brainVersion: 0.2.0-alpha.11
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: age1testpublickey
`,
  "users/alice.yaml": `handle: alice
discord:
  enabled: false
anchorProfile:
  name: Alice Example
  description: Product strategist and systems thinker.
  website: https://alice.example
  story: |
    Alice uses Rover to collect ideas, links, and research notes.
`,
  "cohorts/canary.yaml": `members:
  - alice
`,
} satisfies Record<string, string>;

describe("content repo seeding", () => {
  it("creates a missing GitHub content repo with the admin token before seeding it with the sync token", async () => {
    const root = await createPilotRepo(baseFiles);
    const fetchCalls: Array<{
      url: string;
      method: string;
      authorization: string | undefined;
    }> = [];
    const commandCalls: Array<{ command: string; args: string[] }> = [];

    await onboardUser(root, "alice", undefined, {
      env: {
        ...process.env,
        GIT_SYNC_TOKEN: "sync-token",
        CONTENT_REPO_ADMIN_TOKEN: "admin-token",
      },
      fetchImpl: async (input, init) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        fetchCalls.push({
          url,
          method,
          authorization: getAuthorization(init?.headers),
        });

        if (
          url === "https://api.github.com/repos/rizom-ai/rover-alice-content" &&
          method === "GET"
        ) {
          return new Response("Not Found", { status: 404 });
        }

        if (
          url === "https://api.github.com/orgs/rizom-ai/repos" &&
          method === "POST"
        ) {
          return new Response(JSON.stringify({ private: true }), {
            status: 201,
            headers: { "content-type": "application/json" },
          });
        }

        throw new Error(`Unexpected fetch: ${method} ${url}`);
      },
      runCommand: async (command, args) => {
        commandCalls.push({ command, args });
      },
    });

    expect(fetchCalls).toEqual([
      {
        url: "https://api.github.com/repos/rizom-ai/rover-alice-content",
        method: "GET",
        authorization: "Bearer admin-token",
      },
      {
        url: "https://api.github.com/orgs/rizom-ai/repos",
        method: "POST",
        authorization: "Bearer admin-token",
      },
    ]);
    expect(commandCalls[0]?.command).toBe("git");
    expect(commandCalls[0]?.args[0]).toBe("clone");
    expect(commandCalls[0]?.args[1]).toBe(
      "https://x-access-token:sync-token@github.com/rizom-ai/rover-alice-content.git",
    );
    expect(typeof commandCalls[0]?.args[2]).toBe("string");
    expect(
      await readFile(join(root, "users/alice/brain.yaml"), "utf8"),
    ).toContain("authToken: ${GIT_SYNC_TOKEN}");
    expect(
      commandCalls.some(
        ({ command, args }) => command === "git" && args[0] === "push",
      ),
    ).toBe(true);
  });

  it("creates, clones and seeds nothing for a user without a content repo", async () => {
    const root = await createPilotRepo({
      ...baseFiles,
      "users/bob.yaml": `handle: bob
contentRepoOverride: false
discord:
  enabled: false
anchorProfile:
  name: Bob Example
`,
      "cohorts/canary.yaml": `members:
  - alice
  - bob
`,
    });

    await onboardUser(root, "bob", undefined, {
      env: { ...process.env, GIT_SYNC_TOKEN: "sync-token" },
      fetchImpl: async (input) => {
        throw new Error(`Unexpected fetch: ${String(input)}`);
      },
      runCommand: async (command) => {
        throw new Error(`Unexpected command: ${command}`);
      },
    });

    expect(
      await readFile(join(root, "users/bob/brain.yaml"), "utf8"),
    ).not.toContain("git:");
    expect(await readFile(join(root, "users/bob/.env"), "utf8")).not.toContain(
      "CONTENT_REPO",
    );
  });

  it("resolves org-qualified contentRepoOverride refs against the override org", async () => {
    const root = await createPilotRepo({
      ...baseFiles,
      "users/bob.yaml": `handle: bob
contentRepoOverride: acme-co/rizom-work-content
discord:
  enabled: false
anchorProfile:
  name: Bob Example
  description: Runs rizom.work.
  website: https://bob.example
  story: |
    Bob uses Rover for the rizom.work site.
`,
      "cohorts/canary.yaml": `members:
  - alice
  - bob
`,
    });
    const fetchCalls: Array<{ url: string; method: string }> = [];
    const commandCalls: Array<{ command: string; args: string[] }> = [];

    await onboardUser(root, "bob", undefined, {
      env: {
        ...process.env,
        GIT_SYNC_TOKEN: "sync-token",
        CONTENT_REPO_ADMIN_TOKEN: "admin-token",
      },
      fetchImpl: async (input, init) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        fetchCalls.push({ url, method });

        if (
          url === "https://api.github.com/repos/acme-co/rizom-work-content" &&
          method === "GET"
        ) {
          return new Response("Not Found", { status: 404 });
        }

        if (
          url === "https://api.github.com/orgs/acme-co/repos" &&
          method === "POST"
        ) {
          return new Response(JSON.stringify({ private: true }), {
            status: 201,
            headers: { "content-type": "application/json" },
          });
        }

        throw new Error(`Unexpected fetch: ${method} ${url}`);
      },
      runCommand: async (command, args) => {
        commandCalls.push({ command, args });
      },
    });

    expect(fetchCalls).toEqual([
      {
        url: "https://api.github.com/repos/acme-co/rizom-work-content",
        method: "GET",
      },
      { url: "https://api.github.com/orgs/acme-co/repos", method: "POST" },
    ]);
    expect(commandCalls[0]?.args[1]).toBe(
      "https://x-access-token:sync-token@github.com/acme-co/rizom-work-content.git",
    );
  });

  it("fails before checking GitHub when the admin token env var is missing", async () => {
    const root = await createPilotRepo(baseFiles);
    const fetchCalls: string[] = [];

    try {
      await onboardUser(root, "alice", undefined, {
        env: {
          ...process.env,
          GIT_SYNC_TOKEN: "sync-token",
          CONTENT_REPO_ADMIN_TOKEN: "",
        },
        fetchImpl: async (input) => {
          fetchCalls.push(String(input));
          return new Response("Unexpected", { status: 500 });
        },
        runCommand: async () => {},
      });
      expect.unreachable("expected onboardUser to fail");
    } catch (error) {
      expect(String(error)).toContain(
        "CONTENT_REPO_ADMIN_TOKEN is required to check or create content repos",
      );
    }

    expect(fetchCalls).toEqual([]);
  });

  it("seeds a generated anchor profile into an empty content repo", async () => {
    const root = await createPilotRepo(baseFiles);
    const remotePath = await createBareRemote();

    await onboardUser(root, "alice", undefined, {
      env: {
        ...process.env,
        GIT_SYNC_TOKEN: "test-token",
      },
      contentRepoRemoteResolver: () => remotePath,
    });

    const content = await readRemoteFile(
      remotePath,
      "anchor-profile/anchor-profile.md",
    );
    expect(content).not.toContain("kind:");
    expect(content).toContain("name: Alice Example");
    expect(content).toContain(
      "description: Product strategist and systems thinker.",
    );
    expect(content).toContain("website: https://alice.example");
    expect(content).toContain(
      "Alice uses Rover to collect ideas, links, and research notes.",
    );
  });

  it("replaces stale placeholder anchor profile content", async () => {
    const root = await createPilotRepo(baseFiles);
    const remotePath = await createBareRemote();
    await populateRemote(remotePath, {
      "anchor-profile/anchor-profile.md": placeholderAnchorProfile,
    });

    await onboardUser(root, "alice", undefined, {
      env: {
        ...process.env,
        GIT_SYNC_TOKEN: "test-token",
      },
      contentRepoRemoteResolver: () => remotePath,
    });

    const content = await readRemoteFile(
      remotePath,
      "anchor-profile/anchor-profile.md",
    );
    expect(content).toContain("name: Alice Example");
    expect(content).not.toContain("Your Name Here");
    expect(content).not.toContain("Delete this and write your own");
  });

  it("preserves an existing human-edited anchor profile", async () => {
    const root = await createPilotRepo(baseFiles);
    const remotePath = await createBareRemote();
    await populateRemote(remotePath, {
      "anchor-profile/anchor-profile.md": `---
kind: person
name: Alice Real
description: Custom profile from content repo.
---

Human-edited story stays.
`,
    });

    await onboardUser(root, "alice", undefined, {
      env: {
        ...process.env,
        GIT_SYNC_TOKEN: "test-token",
      },
      contentRepoRemoteResolver: () => remotePath,
    });

    const content = await readRemoteFile(
      remotePath,
      "anchor-profile/anchor-profile.md",
    );
    expect(content).toContain("name: Alice Real");
    expect(content).toContain("Human-edited story stays.");
    expect(content).not.toContain("Alice Example");
  });
});
