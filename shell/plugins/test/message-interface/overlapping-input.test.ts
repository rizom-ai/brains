import { beforeEach, describe, expect, it } from "bun:test";
import type { JobProgressEvent } from "@brains/job-queue";
import { createSilentLogger } from "@brains/test-utils";
import type { ToolActivityEvent } from "../../src/message-interface";
import { createMessageCoordinator } from "../../src/message-interface/message-coordination";

const jobDone = (channelId: string): JobProgressEvent => ({
  id: `job-${channelId}`,
  type: "job",
  status: "completed",
  metadata: {
    operationType: "file_operations",
    rootJobId: `job-${channelId}`,
    channelId,
  },
});

const toolDone = (channelId: string): ToolActivityEvent => ({
  type: "tool:completed",
  toolName: "system_create",
  conversationId: `chat:${channelId}`,
  interfaceType: "chat",
  channelId,
});

// One interface answers several rooms at once, each at its own pace.
describe("input answered in two rooms at once", () => {
  let sentTo: (string | null)[];
  let shownIn: string[];
  let progress: ReturnType<typeof createMessageCoordinator>;

  beforeEach(() => {
    sentTo = [];
    shownIn = [];
    progress = createMessageCoordinator({
      id: "chat",
      logger: () => createSilentLogger(),
      sendMessageToChannel: ({ channelId }): void => {
        sentTo.push(channelId);
      },
      supportsMessageEditing: () => false,
      handleToolStatusUpdate: async (update): Promise<void> => {
        shownIn.push(update.conversationId);
      },
    });
    progress.startProcessingInput("a");
    progress.startProcessingInput("b");
  });

  it("holds a room's completions until its own answer is there", async () => {
    await progress.handleProgressEvent(jobDone("a"));
    await progress.handleProgressEvent(jobDone("b"));

    progress.endProcessingInput("a");
    expect(sentTo).toEqual(["a"]);

    progress.endProcessingInput("b");
    expect(sentTo).toEqual(["a", "b"]);
  });

  it("still holds a job and a tool that end after another room was answered", async () => {
    progress.endProcessingInput("a");

    await progress.handleProgressEvent(jobDone("b"));
    await progress.handleToolActivityEvent(toolDone("b"));
    expect(sentTo).toEqual([]);
    expect(shownIn).toEqual([]);

    await progress.handleAgentResponseToolStatuses({}, "chat:b");
    progress.endProcessingInput("b");
    expect(shownIn).toEqual(["chat:b"]);
    expect(sentTo).toEqual(["b"]);
  });

  it("does not hold back a room nobody is being answered in", async () => {
    await progress.handleProgressEvent(jobDone("c"));
    await progress.handleToolActivityEvent(toolDone("c"));

    expect(sentTo).toEqual(["c"]);
    expect(shownIn).toEqual(["chat:c"]);
  });

  it("holds until the last of two answers in one room", async () => {
    progress.startProcessingInput("a");
    await progress.handleProgressEvent(jobDone("a"));

    progress.endProcessingInput("a");
    expect(sentTo).toEqual([]);
    progress.endProcessingInput("a");
    expect(sentTo).toEqual(["a"]);
  });
});
