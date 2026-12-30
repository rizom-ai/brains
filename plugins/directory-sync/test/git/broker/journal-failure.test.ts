import { afterEach, describe, expect, it } from "bun:test";
import { access, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { BrokerConnection } from "../../../src/lib/broker/client";
import { connectGitSync } from "../../../src/lib/broker/connect";
import {
  GitBrokerServer,
  type GitBrokerJournal,
} from "../../../src/lib/broker/server";
import { getGitRemoteFingerprint } from "../../../src/lib/git-options";

const LINUX = process.platform === "linux";

let scratch: string | undefined;
let broker: GitBrokerServer | undefined;

async function pathExists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

class FailingJournal implements GitBrokerJournal {
  readonly ambiguous = [];
  readonly evidenceComplete = true;
  readonly inheritedGeneration = false;
  #failure: "start" | "settled" | undefined;

  constructor(failure: "start" | "settled") {
    this.#failure = failure;
  }

  recover(): void {
    this.#failure = undefined;
  }

  fail(failure: "start" | "settled"): void {
    this.#failure = failure;
  }

  recordStart(): Promise<void> {
    return this.#failure === "start"
      ? Promise.reject(new Error("journal start write failed"))
      : Promise.resolve();
  }

  recordSettled(): Promise<void> {
    return this.#failure === "settled"
      ? Promise.reject(new Error("journal settled write failed"))
      : Promise.resolve();
  }
}

async function start(failure: "start" | "settled"): Promise<{
  checkout: string;
  connection: BrokerConnection;
  journal: FailingJournal;
}> {
  scratch = await mkdtemp(join(tmpdir(), "broker-journal-failure-"));
  const checkout = join(scratch, "checkout");
  const remoteFingerprint = getGitRemoteFingerprint("");
  const journal = new FailingJournal(failure);
  broker = await GitBrokerServer.start({
    runtimeDir: join(scratch, "runtime"),
    journal,
    resolveCheckout: (path) =>
      path === checkout
        ? {
            logger: createSilentLogger(),
            dataDir: checkout,
            branch: "main",
            remoteUrl: "",
            remoteFingerprint,
            timeoutMs: 30_000,
            authorName: "Test",
            authorEmail: "test@example.com",
          }
        : undefined,
  });
  const connection = await BrokerConnection.connect(broker.socketPath);
  await connection.registerCheckout({
    checkoutPath: checkout,
    branch: "main",
    remoteFingerprint,
  });
  return { checkout, connection, journal };
}

afterEach(async () => {
  await broker?.stop();
  broker = undefined;
  if (scratch) await rm(scratch, { recursive: true, force: true });
  scratch = undefined;
});

describe.skipIf(!LINUX)("a broker journal write failure", () => {
  it("keeps changes held when another comes while a role reconciles the first", async () => {
    const { checkout, connection, journal } = await start("settled");
    await connection
      .execute(checkout, { name: "initialize" })
      .catch(() => undefined);
    journal.recover();
    const gitSync = await connectGitSync({
      socketPath: broker?.socketPath ?? "",
      checkoutPath: checkout,
      branch: "main",
      remoteUrl: "",
      logger: createSilentLogger(),
    });

    const reopened = await gitSync
      .reopenAdmission(async () => {
        // Another process asks for something while this one reconciles.
        journal.fail("settled");
        await connection
          .execute(checkout, { name: "get-status" })
          .catch(() => undefined);
        journal.recover();
      })
      .then(
        () => "reopened",
        (error: unknown) => String(error),
      );

    expect(reopened).toContain("while it was being reconciled");
    expect(await gitSync.admitsMutations()).toBe(false);

    await gitSync.reopenAdmission(async () => {});
    expect(await gitSync.admitsMutations()).toBe(true);
    await gitSync.cleanup();
    connection.close();
  });

  it("answers the caller and executes nothing when start is not durable", async () => {
    const { checkout, connection } = await start("start");

    const failure = await connection
      .executeWithId("req_journalstart1", checkout, { name: "initialize" })
      .then(
        () => undefined,
        (error: unknown) => String(error),
      );

    expect(failure).toContain("journal start write failed");
    expect(await pathExists(join(checkout, ".git"))).toBe(false);
    const status = await connection.status();
    expect(status.admitsMutations).toBe(false);
    expect(status.recoveryPending).toBe(true);
    connection.close();
  });

  it("answers ambiguously and closes admission when settlement is not durable", async () => {
    const { checkout, connection } = await start("settled");

    const failure = await connection
      .executeWithId("req_journalsettle", checkout, { name: "initialize" })
      .then(
        () => undefined,
        (error: unknown) => String(error),
      );

    expect(failure).toContain("journal settled write failed");
    expect(await pathExists(join(checkout, ".git"))).toBe(true);
    const status = await connection.status();
    expect(status.admitsMutations).toBe(false);
    expect(status.recoveryPending).toBe(true);
    connection.close();
  });
});
