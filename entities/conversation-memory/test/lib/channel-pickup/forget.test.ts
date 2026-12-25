import { beforeEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { forgetRead } from "../../../src/lib/channel-pickup/forget";
import { channelBookmarks } from "../../../src/lib/channel-pickup/pickup";
import { installConversationMemory } from "../../conversation-memory-plugins";

const ROOM = "matrix-matrix:room";

describe("forgetting what a room about an entry said, once read", () => {
  let bookmarks: ReturnType<typeof channelBookmarks>;
  let asked: string[][];

  beforeEach(async () => {
    const harness = createPluginHarness({ dataDir: "/tmp/test-forget-read" });
    await installConversationMemory(harness);
    bookmarks = channelBookmarks(harness.getMockShell().getRuntimeState());
    asked = [];
  });

  const forget =
    (answered: boolean) =>
    async (messageIds: string[]): Promise<boolean> => {
      asked.push(messageIds);
      return answered;
    };

  it("asks for the listed messages to be forgotten, and lists them no longer", async () => {
    await bookmarks.set(ROOM, { processedThrough: 12, forget: ["$a", "$b"] });

    expect(await forgetRead({ bookmarks, forget: forget(true) }, ROOM)).toBe(2);

    expect(asked).toEqual([["$a", "$b"]]);
    expect(await bookmarks.get(ROOM)).toEqual({ processedThrough: 12 });
  });

  it("keeps them listed when nothing answered", async () => {
    await bookmarks.set(ROOM, { processedThrough: 12, forget: ["$a"] });

    expect(await forgetRead({ bookmarks, forget: forget(false) }, ROOM)).toBe(
      0,
    );

    expect(await bookmarks.get(ROOM)).toEqual({
      processedThrough: 12,
      forget: ["$a"],
    });
  });

  it("asks nothing where nothing is listed", async () => {
    await bookmarks.set(ROOM, { processedThrough: 12 });
    await forgetRead({ bookmarks, forget: forget(true) }, ROOM);
    expect(asked).toEqual([]);
  });
});
