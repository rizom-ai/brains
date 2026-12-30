import { beforeEach, describe, expect, it } from "bun:test";
import type { Tool, ToolResponse } from "@brains/mcp-service";
import { deferred } from "@brains/utils/deferred";
import { convertToSDKTools } from "../src/sdk-tools";

// What a turn has read is remembered, until it may have changed.

describe("a turn's remembered reads", () => {
  let version: number;
  /** Until when a write waits to happen, and a read to answer. */
  let hold: Partial<Record<"list" | "act" | "status", Promise<void>>>;
  let call: (name: string) => Promise<unknown>;

  beforeEach(() => {
    version = 1;
    hold = {};
    const tool = (
      name: "list" | "act" | "status",
      more: Partial<Tool>,
      handler: () => number,
    ): Tool => ({
      name,
      description: name,
      inputSchema: {},
      visibility: "public",
      handler: async (): Promise<ToolResponse> => {
        if (name === "act") await hold.act;
        const data = handler();
        await hold[name];
        return { success: true, data };
      },
      ...more,
    });
    const tools = convertToSDKTools(
      [
        tool("list", { sideEffects: "none" }, () => version),
        tool("act", { sideEffects: "writes" }, () => (version += 1)),
        tool(
          "status",
          { sideEffects: "none", changesByItself: true },
          () => version,
        ),
      ],
      { conversationId: "conversation", interfaceType: "agent" },
      { emit: (): void => {} },
    );
    call = async (name): Promise<unknown> =>
      tools[name]?.execute?.(
        {},
        { toolCallId: "call", messages: [], context: {} },
      );
  });

  const fresh = (data: number): unknown => ({ success: true, data });

  it("hold while nothing is written", async () => {
    await call("list");
    version = 2;
    expect(await call("list")).toEqual({
      success: true,
      data: 1,
      cached: true,
    });
  });

  it("do not hold what was read beside a write in the same step", async () => {
    const { promise, resolve } = deferred();
    hold.act = promise;
    const writing = call("act");
    expect(await call("list")).toEqual(fresh(1));
    resolve();
    await writing;
    expect(await call("list")).toEqual(fresh(2));
  });

  it("do not hold a read that a write overtook", async () => {
    const { promise, resolve } = deferred();
    hold.list = promise;
    const reading = call("list");
    await call("act");
    resolve();
    expect(await reading).toEqual(fresh(1));
    expect(await call("list")).toEqual(fresh(2));
  });

  it("do not hold what changes by itself, nor what was read before it", async () => {
    await call("list");
    expect(await call("status")).toEqual(fresh(1));
    version = 2;
    expect(await call("status")).toEqual(fresh(2));
    expect(await call("list")).toEqual(fresh(2));
  });
});
