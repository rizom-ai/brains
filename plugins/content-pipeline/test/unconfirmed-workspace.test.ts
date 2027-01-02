import { afterEach, describe, expect, it } from "bun:test";
import {
  PublishNotSentError,
  publishRefusal,
  publishRegisterContract,
  publishRequestContract,
  toSdkError,
  type PublishResult,
} from "@brains/contracts";
import {
  createPluginHarness,
  recordStudioWorkspaces,
  type PluginTestHarness,
} from "@brains/plugins/test";
import type { StudioWorkspaceActor } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import {
  createContentPipelinePlugin,
  type ContentPipelineTestPlugin,
} from "./content-pipeline-plugins";

const TYPE = "social-post";
const target = { entityType: TYPE, entityId: "lost" };
const draftPost = {
  id: "draft",
  entityType: TYPE,
  visibility: "public" as const,
  content: "---\ntitle: Draft\nstatus: draft\n---\n\nBody",
  metadata: { title: "Draft", status: "draft" },
};
const SUMMARY =
  '"Lost post" may already have gone out via buttondown. Check there first: if it did, sending it again sends it twice. Send it again?';

const operator: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

const plugins: ContentPipelineTestPlugin[] = [];
afterEach(async () => {
  for (const plugin of plugins.splice(0)) await plugin.shutdown();
});

interface LostPost {
  harness: PluginTestHarness<ContentPipelineTestPlugin>;
  sent: () => number;
  status: () => Promise<unknown>;
  board: () => Promise<string>;
  studio: (request: {
    actionId: string;
    confirmationToken?: string;
    mode?: "prepare";
    input?: typeof target;
  }) => Promise<unknown>;
  agent: (action: string, extra?: object) => Promise<unknown>;
}

/** A brain whose provider never answered for the first publish of a post. */
async function lostPost(
  ...later: Array<() => Promise<PublishResult>>
): Promise<LostPost> {
  const harness = createPluginHarness<ContentPipelineTestPlugin>({});
  const studioHost = recordStudioWorkspaces(harness.getMockShell(), {
    host: () => "/studio/workspaces/publishing",
  });
  const plugin = createContentPipelinePlugin({});
  plugins.push(plugin);
  await harness.installPlugin(plugin);
  const calls = { count: 0 };
  await harness.sendMessage(publishRegisterContract.name, {
    entityType: TYPE,
    provider: {
      name: "buttondown",
      publish: async () => {
        calls.count += 1;
        if (calls.count === 1) throw new Error("socket hang up");
        const answer = later[calls.count - 2];
        return answer ? answer() : { id: `remote-${calls.count}` };
      },
    },
  });
  harness.addEntities([
    {
      id: "lost",
      entityType: TYPE,
      visibility: "public",
      content: "---\ntitle: Lost post\nstatus: draft\n---\n\nBody",
      metadata: { title: "Lost post", status: "draft" },
    },
  ]);
  await plugin.ready();
  await harness.sendMessage(publishRequestContract.name, {
    entityType: TYPE,
    id: "lost",
    userId: "operator",
    permissionLevel: "admin",
  });
  const registration = studioHost.registered.at(-1);
  if (!registration) throw new Error("No workspace");
  return {
    harness,
    sent: () => calls.count,
    status: async () =>
      (
        await harness
          .getEntityService()
          .getEntity({ entityType: TYPE, id: "lost" })
      )?.metadata["status"],
    board: async () =>
      JSON.stringify(await registration.dataProvider(operator)),
    studio: async (request) =>
      registration.actionHandler?.({ input: target, ...request }, operator),
    agent: async (action, extra) =>
      harness.executeTool(
        "content-pipeline_act",
        { action, items: [target], ...extra },
        {
          interfaceType: "mcp",
          actor: { kind: "user", userId: "operator" },
          userPermissionLevel: "admin",
        },
      ),
  };
}

const preparedSchema = z.object({ token: z.string(), summary: z.string() });

describe("an entry that may already have gone out", () => {
  it("stands apart from what failed on the board, with no plain way to send it", async () => {
    const { board, status } = await lostPost();

    expect(await status()).toBe("unconfirmed");
    const shown = await board();
    expect(shown).toContain('"label":"1 may have gone out · 0 published"');
    expect(shown).toContain('"id":"unconfirmed","label":"May have gone out"');
    expect(shown).toContain("It may already have gone out");
    expect(shown).toContain('"actionId":"send-again"');
    expect(shown).not.toContain('"actionId":"retry"');
    expect(shown).not.toContain('"actionId":"publish"');
  });

  it("is refused a retry, a place in the queue and a publish in Studio, and says why", async () => {
    const { studio, sent } = await lostPost();
    const refusal = async (actionId: string): Promise<unknown> =>
      studio({
        actionId,
        ...(actionId === "publish" && { mode: "prepare" as const }),
      }).then(
        () => "taken",
        (error: unknown) => toSdkError(error).toJSON(),
      );

    expect(await refusal("retry")).toEqual({
      code: "conflict",
      message: "Retry isn't possible while it's unconfirmed: may have gone out",
    });
    expect(await refusal("queue")).toMatchObject({ code: "conflict" });
    expect(await refusal("publish")).toMatchObject({ code: "conflict" });
    expect(sent()).toBe(1);
  });

  it("is sent again in Studio only once a person confirmed that it may go out twice", async () => {
    const { studio, sent, status } = await lostPost();

    await expect(studio({ actionId: "send-again" })).rejects.toThrow();
    expect(sent()).toBe(1);
    const prepared = preparedSchema.parse(
      await studio({ actionId: "send-again", mode: "prepare" }),
    );
    expect(prepared.summary).toBe(SUMMARY);
    expect(sent()).toBe(1);

    expect(
      await studio({
        actionId: "send-again",
        confirmationToken: prepared.token,
      }),
    ).toMatchObject({ success: true });
    expect(sent()).toBe(2);
    expect(await status()).toBe("published");
  });

  it("keeps its warning in Studio when sending it again is refused", async () => {
    const { studio, status } = await lostPost(async () => {
      throw new PublishNotSentError("host 10.0.0.7 said no");
    });
    const prepared = preparedSchema.parse(
      await studio({ actionId: "send-again", mode: "prepare" }),
    );
    expect(
      await studio({
        actionId: "send-again",
        confirmationToken: prepared.token,
      }),
    ).toEqual({
      success: false,
      error: expect.stringContaining("the first time may still have gone out"),
    });
    expect(await status()).toBe("unconfirmed");
  });

  it("is sent again by the agent only once a person confirmed the same question", async () => {
    const { agent, sent, status } = await lostPost();

    const asked = await agent("send-again");
    expect(asked).toMatchObject({ needsConfirmation: true, summary: SUMMARY });
    expect(sent()).toBe(1);

    const { args } = z
      .object({ args: z.record(z.string(), z.unknown()) })
      .parse(asked);
    expect(await agent("send-again", args)).toMatchObject({
      success: true,
      data: { done: 1 },
    });
    expect(sent()).toBe(2);
    expect(await status()).toBe("published");
  });
});

describe("an entry nothing is in doubt of", () => {
  const draft = { entityType: TYPE, entityId: "draft" };

  it.each([
    [
      "why when the brain itself refuses it",
      publishRefusal("Bluesky images are at most 1 MB"),
      "Bluesky images are at most 1 MB",
    ],
    [
      "no more than that when its provider does",
      new PublishNotSentError("host 10.0.0.7 said no"),
      "It could not be published.",
    ],
  ])("published in Studio, says %s", async (_what, thrown, message) => {
    const { harness, studio } = await lostPost(async () => {
      throw thrown;
    });
    harness.addEntities([draftPost]);
    const { token } = preparedSchema.parse(
      await studio({ actionId: "publish", mode: "prepare", input: draft }),
    );

    const answer = await studio({
      actionId: "publish",
      confirmationToken: token,
      input: draft,
    }).catch((error: unknown) => toSdkError(error).toJSON());

    expect(answer).toEqual({ code: "conflict", message });
  });

  it("is not offered to be sent again, and asks nothing when it is requested", async () => {
    const { agent, harness, sent } = await lostPost();
    harness.addEntities([draftPost]);

    const answer = await agent("send-again", {
      items: [draft],
    });

    expect(answer).not.toMatchObject({ needsConfirmation: true });
    expect(JSON.stringify(answer)).toContain("in doubt");
    expect(sent()).toBe(1);
  });
});
