import { describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { ActorRef } from "@brains/contracts";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";
import { parseMarkdown } from "@brains/utils/markdown";
import { z } from "@brains/utils/zod";
import { studioPlugin } from "./studio-plugins";

/**
 * A record's page says who made it, by the name the brain's people know
 * them by, so nobody has to ask around who added a decision.
 */

const header = z.object({ title: z.string().optional() });

class NoteAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "note",
      purpose: "A note.",
      schema: baseEntitySchema,
      frontmatterSchema: header,
    });
  }

  public fromMarkdown(markdown: string): Partial<BaseEntity> {
    return {
      entityType: "note",
      content: markdown,
      metadata: parseMarkdown(markdown).frontmatter,
    };
  }
}

const membersSchema = z.object({
  members: z.array(z.object({ id: z.string(), name: z.string() })),
});

/** The note's page as a signed-in member opens it, made by whoever `maker` says. */
async function opened(
  maker: (member: { id: string; name: string }) => ActorRef | undefined,
  changer?: (member: { id: string; name: string }) => ActorRef,
): Promise<{ page: Record<string, unknown>; member: string }> {
  const shell = createMockShell({ domain: "yeehaa.io" });
  const registry = shell.getEntityRegistry();
  registry.registerEntityType("note", baseEntitySchema, new NoteAdapter());
  registry.getEffectiveFrontmatterSchema = (): typeof header => header;
  const auth = authServicePlugin({
    storageDir: await createTempDataDir("brains-studio-maker-"),
  });
  await auth.register(shell);
  const { cookie } = await authServiceOf(
    shell.getAuthRegistry(),
  ).createAuthSession();
  const plugin = studioPlugin();
  await plugin.register(shell);
  const get = async (path: string): Promise<unknown> => {
    const route = plugin
      .getWebRoutes()
      .find(
        (candidate) =>
          candidate.path === `/studio/api/${path.split("?")[0]}` &&
          (candidate.method ?? "GET") === "GET",
      );
    if (!route) throw new Error(`No route for ${path}`);
    const response = await route.handler(
      new Request(`https://yeehaa.io/studio/api/${path}`, {
        headers: { Cookie: cookie },
      }),
    );
    return response.json();
  };
  const [member] = membersSchema.parse(await get("members")).members;
  if (!member) throw new Error("The signed-in member is not listed");
  const actor = maker(member);
  await shell.getEntityService().createEntity({
    entity: {
      id: "intergov",
      entityType: "note",
      visibility: "shared",
      content: "---\ntitle: Intergov\n---\nNiels takes the round.",
      metadata: { title: "Intergov" },
    },
    ...(actor && { options: { eventContext: { actor } } }),
  });
  if (changer) {
    const made = await shell.getEntityService().getEntity({
      entityType: "note",
      id: "intergov",
      visibilityScope: "shared",
    });
    if (!made) throw new Error("The note was not made");
    await shell.getEntityService().updateEntity({
      entity: {
        ...made,
        content: "---\ntitle: Intergov\n---\nJo takes the round.",
      },
      options: { eventContext: { actor: changer(member) } },
    });
  }
  const page = z
    .object({ entity: z.record(z.string(), z.unknown()) })
    .parse(await get("entities?type=note&id=intergov")).entity;
  return { page, member: member.name };
}

describe("who made a record, on its page", () => {
  it("names the member who made it", async () => {
    const { page, member } = await opened(({ id }) => ({
      kind: "user",
      userId: id,
    }));

    expect(page["madeBy"]).toBe(member);
  });

  it("says a former member made it when they are no longer listed", async () => {
    const { page } = await opened(() => ({
      kind: "user",
      userId: "usr_gone",
    }));

    expect(page["madeBy"]).toBe("A former member");
  });

  it("says the assistant made what it wrote with nobody asking", async () => {
    const { page } = await opened(() => ({
      kind: "agent",
      agentId: "brain-agent",
    }));

    expect(page["madeBy"]).toBe("The assistant");
  });

  it("says an outside account made what came from no member", async () => {
    const { page } = await opened(() => ({
      kind: "external",
      externalActorId: "discord:4821",
    }));

    expect(page["madeBy"]).toBe("An outside account");
  });

  it("says the brain made what one of its own services wrote", async () => {
    const { page } = await opened(() => ({
      kind: "service",
      serviceId: "channel-pickup",
    }));

    expect(page["madeBy"]).toBe("This brain");
  });

  it("says nothing when the brain was not told", async () => {
    const { page } = await opened(() => undefined);

    expect(page).not.toHaveProperty("madeBy");
    expect(page).not.toHaveProperty("createdBy");
  });

  it("names the member who last changed it", async () => {
    const { page, member } = await opened(
      () => ({ kind: "user", userId: "usr_gone" }),
      ({ id }) => ({ kind: "user", userId: id }),
    );

    expect(page["madeBy"]).toBe("A former member");
    expect(page["changedBy"]).toBe(member);
    expect(page).not.toHaveProperty("updatedBy");
  });

  it("says nothing of a change while nobody has changed it", async () => {
    const { page } = await opened(({ id }) => ({ kind: "user", userId: id }));

    expect(page).not.toHaveProperty("changedBy");
  });

  it("goes on naming the last person after the brain's own upkeep", async () => {
    const { page } = await opened(
      ({ id }) => ({ kind: "user", userId: id }),
      () => ({ kind: "service", serviceId: "topics" }),
    );

    expect(page).not.toHaveProperty("changedBy");
  });
});
