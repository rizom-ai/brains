import { describe, expect, it } from "bun:test";
import { matrixEncryptContract } from "@brains/contracts";
import {
  answerContract,
  MessageBus,
  requestContract,
} from "@brains/messaging-service";
import { createSilentLogger } from "@brains/test-utils";
import type { PeerChannel, PeerEvent } from "../src/peer-event-relay";
import {
  answerPeerRequests,
  forwardRequestsToPeer,
} from "../src/peer-request-relay";

const logger = createSilentLogger();

/** The two ends of a supervised brain's line. */
function line(): {
  worker: PeerChannel;
  web: PeerChannel;
  carried: PeerEvent[];
} {
  const carried: PeerEvent[] = [];
  type Listener = (event: PeerEvent) => void;
  const heard = { worker: new Set<Listener>(), web: new Set<Listener>() };
  const end = (mine: Set<Listener>, theirs: Set<Listener>): PeerChannel => ({
    send: (event): void => {
      carried.push(event);
      for (const listener of theirs) listener(event);
    },
    onEvent: (listener): (() => void) => {
      mine.add(listener);
      return (): void => void mine.delete(listener);
    },
  });
  return {
    worker: end(heard.worker, heard.web),
    web: end(heard.web, heard.worker),
    carried,
  };
}

const QUESTION = { recipient: "@ada:brain.example.com" };

function ask(bus: MessageBus): Promise<unknown> {
  return requestContract(bus, matrixEncryptContract, QUESTION, "chat");
}

describe("requests one process answers for another", () => {
  it("are answered by the web process's owner when the worker asks", async () => {
    const { worker, web } = line();
    const workerBus = MessageBus.createFresh(logger);
    const webBus = MessageBus.createFresh(logger);
    forwardRequestsToPeer(workerBus, worker, { timeoutMs: 1000 });
    answerPeerRequests(webBus, web, logger);
    const asked: unknown[] = [];
    answerContract(
      webBus,
      matrixEncryptContract,
      async (request, { sender }) => {
        asked.push({ request, sender });
        return { status: "ready" as const };
      },
      { owner: "chat", logger },
    );

    expect(await ask(workerBus)).toEqual({
      status: "answered",
      data: { status: "ready" },
    });
    expect(asked).toEqual([{ request: QUESTION, sender: "chat" }]);
  });

  it("fail when the owner fails, and when nobody is there to answer", async () => {
    const { worker, web } = line();
    const workerBus = MessageBus.createFresh(logger);
    const webBus = MessageBus.createFresh(logger);
    forwardRequestsToPeer(workerBus, worker, { timeoutMs: 20 });
    // The web process is not up.
    expect(await ask(workerBus)).toMatchObject({ status: "failed" });

    answerPeerRequests(webBus, web, logger);
    // Up, but the owner is not.
    expect(await ask(workerBus)).toMatchObject({ status: "failed" });

    answerContract(
      webBus,
      matrixEncryptContract,
      async () => {
        throw new Error("the bot's keys are not ready");
      },
      { owner: "chat", logger },
    );
    expect(await ask(workerBus)).toMatchObject({ status: "failed" });
  });

  it("answer only the contracts meant to cross", async () => {
    const { web, carried } = line();
    const webBus = MessageBus.createFresh(logger);
    let ran = false;
    webBus.subscribe("auth:grant-admin", async () => {
      ran = true;
      return { success: true };
    });
    const listeners: ((event: PeerEvent) => void)[] = [];
    answerPeerRequests(
      webBus,
      {
        send: web.send,
        onEvent: (listener): (() => void) => {
          listeners.push(listener);
          return (): void => undefined;
        },
      },
      logger,
    );
    for (const listener of listeners) {
      listener({
        type: "peer:request",
        payload: {
          id: "1",
          type: "auth:grant-admin",
          payload: {},
          sender: "x",
        },
      });
    }
    await Bun.sleep(5);

    expect(ran).toBe(false);
    expect(carried).toEqual([]);
  });
});
