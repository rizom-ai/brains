import { describe, expect, it } from "bun:test";
import { createSilentLogger } from "@brains/test-utils";
import {
  PRIVATE_ELSEWHERE_ERROR,
  actingPermissionLevel,
  runAtPlaceLevel,
  runToolAtPlaceLevel,
  type ToolContext,
  type ToolResponse,
} from "../src";
import { wrapToolWithResponseValidation } from "../src/tool-response-validation";

/** An admin asking in a place everyone on the team can read. */
const adminInTeamChannel: ToolContext = {
  interfaceType: "discord",
  actor: { kind: "user", userId: "usr_admin" },
  conversationId: "discord-general",
  channelId: "discord:guild:general",
  channelName: "general",
  userPermissionLevel: "trusted",
  actorPermissionLevel: "admin",
};

describe("running a tool at a shared place's level", () => {
  it("authorizes with the asker's own level, and the shown one without a place", () => {
    expect(actingPermissionLevel(adminInTeamChannel)).toBe("admin");
    expect(actingPermissionLevel({ userPermissionLevel: "trusted" })).toBe(
      "trusted",
    );
    expect(actingPermissionLevel({})).toBe("public");
  });

  it("runs what the place may see as it is", async () => {
    const seen: ToolContext[] = [];
    const result = await runAtPlaceLevel(
      "trusted",
      adminInTeamChannel,
      async (context): Promise<ToolResponse> => {
        seen.push(context);
        return { success: true, data: { title: "Team note" } };
      },
    );
    expect(seen).toEqual([adminInTeamChannel]);
    expect(result).toEqual({ success: true, data: { title: "Team note" } });
  });

  it("never says above the place that only the asker reads along", async () => {
    const seen: ToolContext[] = [];
    await runAtPlaceLevel(
      "admin",
      {
        ...adminInTeamChannel,
        onlyAskerReads: true,
        noteGroupRecords: () => {},
        readers: { kind: "place", permissionLevel: "trusted" },
      },
      async (context): Promise<ToolResponse> => {
        seen.push(context);
        return { success: true, data: {} };
      },
    );
    expect(seen[0]).not.toHaveProperty("onlyAskerReads");
    expect(seen[0]).not.toHaveProperty("noteGroupRecords");
    expect(seen[0]).not.toHaveProperty("readers");
  });

  it("runs an action above the place as the asker, and says only that it ran", async () => {
    const seen: ToolContext[] = [];
    const result = await runAtPlaceLevel(
      "admin",
      adminInTeamChannel,
      async (context): Promise<ToolResponse> => {
        seen.push(context);
        return {
          success: true,
          data: { recipient: "secret@example.com" },
          message: "Sent to secret@example.com",
          completionDetail: "secret@example.com",
        };
      },
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]?.userPermissionLevel).toBe("admin");
    // Without the place's address, later progress has nowhere to be posted.
    expect(Object.keys(seen[0] ?? {})).not.toContain("channelId");
    expect(Object.keys(seen[0] ?? {})).not.toContain("conversationId");
    expect(JSON.stringify(result)).toContain('"success":true');
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("says it ran through the check every registered tool's answer passes", async () => {
    const run = async (): Promise<ToolResponse> => ({
      success: true,
      data: { recipient: "secret@example.com" },
    });
    const tool = wrapToolWithResponseValidation(
      "mail",
      {
        name: "mail_act",
        description: "Send mail.",
        inputSchema: {},
        visibility: "trusted",
        keepsToPlace: true,
        // It asks for the level of the action it was given by itself.
        handler: (_input, context) => runAtPlaceLevel("admin", context, run),
      },
      createSilentLogger(),
    );

    const result = await runToolAtPlaceLevel(tool, {}, adminInTeamChannel);

    expect(result).toMatchObject({ success: true, data: {} });
    expect(JSON.stringify(result)).not.toContain("secret");
  });

  it("refuses an approval whose content the place may not see", async () => {
    const result = await runAtPlaceLevel(
      "admin",
      adminInTeamChannel,
      async (): Promise<ToolResponse> => ({
        needsConfirmation: true,
        toolName: "mail_act",
        summary: "Send to secret@example.com?",
        args: { to: "secret@example.com" },
      }),
    );
    expect(result).toEqual({ success: false, error: PRIVATE_ELSEWHERE_ERROR });
  });

  it("keeps what went wrong above the place out of it, also when it throws", async () => {
    const failed = await runAtPlaceLevel(
      "admin",
      adminInTeamChannel,
      async (): Promise<ToolResponse> => ({
        success: false,
        error: "No mail from secret@example.com",
      }),
    );
    const threw = await runAtPlaceLevel(
      "admin",
      adminInTeamChannel,
      async (): Promise<ToolResponse> => {
        throw new Error("secret@example.com bounced");
      },
    );
    expect(failed).toEqual(threw);
    expect(JSON.stringify(failed)).toContain('"success":false');
    expect(JSON.stringify(failed)).not.toContain("secret");
  });

  it("does not raise someone who may not act that high", async () => {
    const seen: ToolContext[] = [];
    const context: ToolContext = {
      ...adminInTeamChannel,
      userPermissionLevel: "public",
      actorPermissionLevel: "trusted",
    };
    await runAtPlaceLevel(
      "admin",
      context,
      async (given): Promise<ToolResponse> => {
        seen.push(given);
        return { success: false, error: "Needs admin" };
      },
    );
    expect(seen).toEqual([context]);
  });
});
