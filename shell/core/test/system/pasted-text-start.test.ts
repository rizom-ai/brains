import { describe, expect, test } from "bun:test";
import type { ToolContext, ToolResponse } from "@brains/mcp-service";
import { expectConfirmationArgs } from "@brains/mcp-service/test";
import { createEntityCreateTool } from "../../src/system/entity-create-tool";
import { createMockSystemServices } from "./mock-services";

const context: ToolContext = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "owner" },
  conversationId: "conversation",
  userPermissionLevel: "admin",
};
const instruction = 'Save this as a note titled "Three Rules". Keep my text.';
const opening = "Ship less, on purpose.";
const rest = "Write it down while it's fresh.\n\nAsk a peer first.";

function save(
  message: string,
  source: Record<string, unknown>,
  title?: string,
): { reply: Promise<ToolResponse>; saved: () => Promise<string | undefined> } {
  const services = createMockSystemServices({
    conversationService: {
      getMessages: async () => [
        {
          id: "pasted",
          conversationId: "conversation",
          role: "user",
          content: message,
          timestamp: new Date(0).toISOString(),
          metadata: null,
        },
      ],
    },
  });
  services.registerEntityTypes(["note"]);
  const tool = createEntityCreateTool(services);
  const reply = tool.handler(
    {
      entityType: "note",
      ...(title && { title }),
      source: { kind: "user-message", ...source },
    },
    context,
  );
  return {
    reply,
    saved: async (): Promise<string | undefined> => {
      await tool.handler(expectConfirmationArgs(await reply), context);
      return [...services.getEntities().values()][0]?.content.trim();
    },
  };
}

describe("text pasted under an instruction line", () => {
  test.each(["\n", "\r\n"])(
    "starts after the whole instruction when its last words are named (%j)",
    async (newline) => {
      const text = `${opening}\n\n${rest}`.replaceAll("\n", newline);
      const { saved } = save(`${instruction}${newline}${newline}${text}`, {
        boundaryMode: "lines",
        startAfter: "Keep my text.",
      });
      expect(await saved()).toBe(text);
    },
  );

  test("still refuses the end of a line that is no instruction above the text", async () => {
    for (const message of [
      `${instruction}\n${opening}\n\n${rest}`,
      `Hello.\n\n${instruction}\n\n${rest}`,
      `Do not Keep my text.x\n\n${rest}`,
    ])
      expect(
        await save(message, {
          boundaryMode: "lines",
          startAfter: "Keep my text.",
        }).reply,
      ).toMatchObject({ success: false });
  });

  test.each([
    { boundaryMode: "lines", startAfter: opening },
    { boundaryMode: "lines", startAfter: opening, endBefore: "" },
    { boundaryMode: "literal", startAfter: `${opening}\n\n` },
    { startAfter: opening },
    {
      boundaryMode: "lines",
      startAfter: opening,
      endBefore: "Ask a peer first.",
    },
  ])("is not saved without its first line: %j", async (source) => {
    const reply = await save(
      `${instruction}\n\n${opening}\n\n${rest}`,
      source,
      "Three Rules",
    ).reply;
    expect(reply).toMatchObject({ success: false });
    expect(JSON.stringify(reply)).toContain("would be left out");
    expect(reply).toMatchObject({
      error: expect.stringContaining(JSON.stringify(`${instruction}\n\n`)),
    });
  });

  test.each([
    {
      why: "the instruction names it",
      message: `Save what comes after "${opening}" as a note.\n\n${opening}\n\n${rest}`,
      startAfter: opening,
    },
    {
      why: "it is the title",
      message: `Save this as a note.\n\n# Three Rules\n\n${rest}`,
      startAfter: "# Three Rules",
      title: "Three Rules",
    },
    {
      why: "it is a label",
      message: `Save this as a note.\n\nTitle: Three Rules\n\n${rest}`,
      startAfter: "Title: Three Rules",
    },
    {
      why: "it announces the text",
      message: `Save this as a note.\n\nHere it is:\n\n${rest}`,
      startAfter: "Here it is:",
    },
    {
      why: "the instruction is left out along with it",
      message: `Save this as a note.\n\nThanks!\n\n${rest}`,
      startAfter: "Save this as a note.\n\nThanks!\n\n",
      boundaryMode: "literal",
    },
  ])(
    "may leave its first line out when $why",
    async ({ message, title, startAfter, boundaryMode = "lines" }) => {
      const { saved } = save(message, { boundaryMode, startAfter }, title);
      expect(await saved()).toBe(rest);
    },
  );

  test("is left alone between two markers", async () => {
    const { saved } = save(`Save this.\n\nTOP\n${rest}\nBOTTOM`, {
      boundaryMode: "lines",
      startAfter: "TOP",
      endBefore: "BOTTOM",
    });
    expect(await saved()).toBe(rest);
  });
});
