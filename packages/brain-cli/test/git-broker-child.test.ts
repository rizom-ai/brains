import { describe, expect, it, mock } from "bun:test";
import { EventEmitter } from "node:events";
import { waitUntil } from "@brains/test-utils";
import { runGitBrokerChild } from "../src/lib/git-broker-child";
import { GIT_BROKER_SOCKET_ENV } from "../src/lib/process-supervisor";

/**
 * Give the child's start-up its turn of the loop.
 *
 * A yield, not a wait: `runGitBrokerChild` registers its handlers in an
 * already-resolved promise chain, so one turn is enough and no duration would
 * make it more certain.
 */
async function letRegistrationSettle(): Promise<void> {
  await Bun.sleep(0);
}

/**
 * The broker child's contract with its supervisor: it is told where to listen,
 * it reports ready once it is, and it stops only when asked.
 */

const CONFIG = {
  brain: "brain",
  plugins: { "directory-sync": { git: { repo: "rizom-ai/content" } } },
};

function createProcess(env: NodeJS.ProcessEnv): EventEmitter & {
  env: NodeJS.ProcessEnv;
  send: ReturnType<typeof mock>;
} {
  return Object.assign(new EventEmitter(), {
    env,
    send: mock((_message: unknown) => {}),
  });
}

describe("git broker child", () => {
  it("refuses to run without a supervisor-assigned socket", async () => {
    const startHost = mock(async () => ({
      stop: async (): Promise<void> => {},
    }));

    const result = await runGitBrokerChild("/brain", CONFIG, {
      processImpl: createProcess({}),
      startHost,
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(GIT_BROKER_SOCKET_ENV);
    // Guessing a socket path would be guessing at ownership.
    expect(startHost).not.toHaveBeenCalled();
  });

  it("never reports ready when it cannot own the checkout", async () => {
    const processImpl = createProcess({
      [GIT_BROKER_SOCKET_ENV]: "/run/brain/git-broker.sock",
    });

    const result = await runGitBrokerChild("/brain", CONFIG, {
      processImpl,
      startHost: async () => {
        throw new Error("A live Git broker already owns that socket");
      },
    });

    expect(result).toEqual({
      success: false,
      message:
        "Git broker failed to start: A live Git broker already owns that socket",
      exitCode: 1,
    });
    expect(processImpl.send).not.toHaveBeenCalled();
  });

  it("resolves broker credential environment references before host startup", async () => {
    const processImpl = createProcess({
      [GIT_BROKER_SOCKET_ENV]: "/run/brain/git-broker.sock",
      GIT_SYNC_TOKEN: "test-token-not-a-secret",
    });
    const startHost = mock(async () => ({
      stop: async (): Promise<void> => {},
    }));
    const running = runGitBrokerChild(
      "/brain",
      {
        plugins: {
          "directory-sync": {
            git: {
              repo: "rizom-ai/content",
              authToken: "${GIT_SYNC_TOKEN}",
            },
          },
        },
      },
      { processImpl, startHost },
    );
    await letRegistrationSettle();

    expect(startHost).toHaveBeenCalledWith(
      expect.objectContaining({
        pluginConfig: {
          git: {
            repo: "rizom-ai/content",
            authToken: "test-token-not-a-secret",
          },
        },
      }),
    );

    processImpl.emit("SIGTERM");
    expect(await running).toEqual({ success: true });
  });

  it("doesn't take a remote named by an unset variable for a brain without one", async () => {
    const processImpl = createProcess({
      [GIT_BROKER_SOCKET_ENV]: "/run/brain/git-broker.sock",
    });
    const startHost = mock(async () => ({
      stop: async (): Promise<void> => {},
    }));

    const result = await runGitBrokerChild(
      "/brain",
      {
        plugins: {
          "directory-sync": { git: { gitUrl: "${CONTENT_REMOTE}" } },
        },
      },
      { processImpl, startHost },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("environment variable");
    expect(startHost).not.toHaveBeenCalled();
  });

  it("reads what Studio connected only where brain.yaml names no repository", async () => {
    const reads = async (
      git?: Record<string, string>,
      ownerGit: unknown = { repositories: ["example/notes"] },
    ): Promise<boolean> => {
      const processImpl = createProcess({
        [GIT_BROKER_SOCKET_ENV]: "/run/brain/git-broker.sock",
      });
      const readers: unknown[] = [];
      const running = runGitBrokerChild(
        "/brain",
        {
          plugins: {
            "directory-sync": {
              ...(ownerGit ? { ownerGit } : {}),
              ...(git && { git }),
            },
          },
        },
        {
          processImpl,
          startHost: async ({ ownerGit }) => {
            readers.push(ownerGit);
            return { stop: async (): Promise<void> => {} };
          },
        },
      );
      await waitUntil(() => readers.length > 0, "the broker host");
      await letRegistrationSettle();
      processImpl.emit("SIGTERM");
      await running;
      return readers[0] !== undefined;
    };
    expect(await reads()).toBe(true);
    expect(await reads(undefined, null)).toBe(true);
    // Settings for the commits name no repository.
    expect(await reads({ authorName: "Brain" })).toBe(true);
    expect(await reads({ repo: "operator/content" })).toBe(false);
    expect(await reads({ gitUrl: "https://git.example/content.git" })).toBe(
      false,
    );
  });

  it("never takes a list that is missing for a free choice", async () => {
    const startHost = mock(async () => ({
      stop: async (): Promise<void> => {},
    }));
    const result = await runGitBrokerChild(
      "/brain",
      { plugins: { "directory-sync": { ownerGit: "${APPROVED}" } } },
      {
        processImpl: createProcess({
          [GIT_BROKER_SOCKET_ENV]: "/run/brain/git-broker.sock",
        }),
        startHost,
      },
    );
    expect(result.success).toBe(false);
    expect(result.message).toContain("plugins.directory-sync.ownerGit");
    expect(startHost).not.toHaveBeenCalled();
  });

  it("reports ready to its supervisor and stops only on request", async () => {
    const stop = mock(async () => {});
    const startHost = mock(async () => ({
      stop,
    }));
    const processImpl = createProcess({
      [GIT_BROKER_SOCKET_ENV]: "/run/brain/git-broker.sock",
    });

    const running = runGitBrokerChild("/brain", CONFIG, {
      processImpl,
      startHost,
    });
    await letRegistrationSettle();

    expect(startHost).toHaveBeenCalledWith(
      expect.objectContaining({
        socketPath: "/run/brain/git-broker.sock",
        // The socket may live outside the instance, so the runtime dir is
        // named rather than recovered from the socket's location.
        runtimeDir: "/brain/.brain-runtime",
        cwd: "/brain",
        pluginConfig: { git: { repo: "rizom-ai/content" } },
      }),
    );
    expect(processImpl.send).toHaveBeenCalledWith({ type: "broker-ready" });
    // Ready is the only thing it reports, and it takes no instructions over
    // IPC: stopping is a signal, and nothing else is asked of it.
    expect(processImpl.listenerCount("message")).toBe(0);
    expect(stop).not.toHaveBeenCalled();

    processImpl.emit("SIGTERM");
    expect(await running).toEqual({ success: true });
    expect(stop).toHaveBeenCalledTimes(1);
  });
});
