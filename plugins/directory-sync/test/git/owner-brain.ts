import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import type { Logger } from "@brains/utils/logger";
import { connectGitSync } from "../../src/lib/broker/connect";
import type { BrokerGitSync } from "../../src/lib/broker/git-sync-client";
import { startGitBrokerHost } from "../../src/lib/broker/host";
import { gitBrokerSocketPath } from "../../src/lib/broker/server";
import type {
  OwnerGitPerson,
  OwnerGitSetting,
} from "../../src/lib/owner-git-policy";
import { fakeGitHub, TOKEN, type FakeGitHub } from "./fake-github";
import { runGit } from "./real-git";

export const REPO = "example/notes";
export const OTHER = "example/other";
export const DEPLOYED = "operator/content";
/** The person a personal brain belongs to. */
export const ownerPerson: OwnerGitPerson = {
  admin: true,
  owner: true,
  personal: true,
};

/** A brain's Git broker and one role's connection to it. */
export interface OwnerBrain {
  root: string;
  github: FakeGitHub;
  checkout: string;
  /** What Studio saved, as the broker reads it; `unreadable` can't be opened. */
  saved: { setting: OwnerGitSetting | null; unreadable: boolean };
  /** What each user may do now; one who is not there can't be looked up. */
  people: Map<string, OwnerGitPerson>;
  /** Called when the broker looks somebody up. */
  onPerson: (() => void) | undefined;
  /** How often the broker read it. */
  reads(): number;
  sync(): BrokerGitSync;
  write(name: string, text: string): void;
  git(...args: string[]): Promise<string>;
  /** Create a repository on GitHub and save it as connected. */
  connect(repo?: string, branch?: string): Promise<OwnerGitSetting>;
  /** Save another repository to move to, as Studio does. */
  moveTo(repo: string, branch?: string): Promise<OwnerGitSetting>;
  /** Replace the broker, with the operator's list; null for none, false when nothing may be connected. */
  restart(repositories?: string[] | null | false): Promise<void>;
  /** End the broker, as a stop of the brain does. */
  halt(): Promise<void>;
  stop(): Promise<void>;
}

export interface OwnerBrainOptions {
  logger?: Logger;
  /** The operator also configured a repository, which is what counts. */
  deployed?: boolean;
}

/** Start a brain whose operator approved two repositories. */
export async function ownerBrain({
  logger = createSilentLogger(),
  deployed = false,
}: OwnerBrainOptions = {}): Promise<OwnerBrain> {
  const root = mkdtempSync(join(tmpdir(), "owner-git-"));
  const github = fakeGitHub(root);
  const checkout = join(root, "brain-data");
  mkdirSync(checkout);
  const saved: OwnerBrain["saved"] = { setting: null, unreadable: false };
  const people = new Map<string, OwnerGitPerson>([["owner", ownerPerson]]);
  let reads = 0;
  if (deployed) await github.create(DEPLOYED);
  const git = {
    gitUrl: `${github.host.git}/${DEPLOYED}.git`,
    authorName: "Brain",
    authorEmail: "brain@example.com",
  };
  const running: { sync?: BrokerGitSync; stop?: () => Promise<void> } = {};

  const halt = async (): Promise<void> => {
    await running.stop?.();
    delete running.stop;
  };
  const restart = async (
    repositories: string[] | null | false = [REPO, OTHER],
  ): Promise<void> => {
    await halt();
    const socketPath = gitBrokerSocketPath(join(root, "runtime"));
    const owner = await startGitBrokerHost({
      socketPath,
      cwd: root,
      dataDir: "./brain-data",
      pluginConfig: {
        ...(repositories === false && { ownerGit: false }),
        ...(repositories && { ownerGit: { repositories } }),
        ...(deployed && { git }),
      },
      ownerGit: {
        read: async () => {
          reads += 1;
          if (saved.unreadable) throw new Error(`No key for ${TOKEN}`);
          return saved.setting && { ...saved.setting, revision: reads };
        },
        lapse: async ({ config }, lapsed) => {
          // As the sealed setting does: not over a newer revision.
          if (saved.setting?.config === config)
            saved.setting = {
              config: { ...config, approval: { lapsed } },
              paused: true,
            };
        },
        settled: async ({ config }) => {
          if (saved.setting?.config !== config) return;
          const { from: _from, ...rest } = config;
          saved.setting = {
            ...saved.setting,
            config: { ...rest, moved: true },
          };
        },
        person: async (userId) => {
          brain.onPerson?.();
          const person = people.get(userId);
          if (!person) throw new Error("The database is busy");
          return person;
        },
      },
      github: github.host,
      logger,
    });
    const sync = await connectGitSync({
      socketPath,
      checkoutPath: checkout,
      branch: "main",
      remoteUrl: deployed ? git.gitUrl : "",
      logger: createSilentLogger(),
    });
    running.sync = sync;
    running.stop = async (): Promise<void> => {
      await sync.cleanup();
      await owner.stop();
    };
    // A replaced broker holds changes until its role has reconciled.
    await sync.reopenAdmission(async () => {});
    await sync.initialize();
  };

  const brain: OwnerBrain = {
    root,
    github,
    checkout,
    saved,
    people,
    onPerson: undefined,
    reads: () => reads,
    sync: (): BrokerGitSync => {
      if (!running.sync) throw new Error("The brain is not running");
      return running.sync;
    },
    write: (name, text): void => {
      const file = join(checkout, name);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, text);
    },
    git: async (...args) => (await runGit(args, checkout)).trim(),
    connect: async (repo = REPO, branch = "main"): Promise<OwnerGitSetting> => {
      await github.create(repo);
      const setting: OwnerGitSetting = {
        config: {
          repo,
          branch,
          repositoryId: github.id(repo),
          token: TOKEN,
          interval: 5,
          approval: { by: "owner" },
        },
        paused: false,
      };
      saved.setting = setting;
      return setting;
    },
    moveTo: async (repo, branch = "main"): Promise<OwnerGitSetting> => {
      const from = saved.setting?.config;
      const setting = await brain.connect(repo, branch);
      if (!from) return setting;
      setting.config.from = {
        repo: from.repo,
        branch: from.branch,
        repositoryId: from.repositoryId,
        token: from.token,
      };
      return setting;
    },
    restart,
    halt,
    stop: async (): Promise<void> => {
      await running.stop?.();
      await github.stop();
      rmSync(root, { recursive: true, force: true });
    },
  };
  await restart();
  return brain;
}
