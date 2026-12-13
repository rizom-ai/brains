import { instantiatePluginPackageDefinition } from "@brains/plugins";
import { createEmailWorkflowsPackage } from "../src";
import {
  createEmailWorkflowsPlugin,
  createEmailWorkflowsPlugins,
  createMailItemPlugin,
} from "./email-workflows-plugins";
import { describe, expect, it } from "bun:test";
import { inboundEmailContract, type InboundEmail } from "@brains/contracts";
import {
  studioWorkspaceRegisterContract,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createMockShell, createPluginHarness } from "@brains/plugins/test";
import { createMockLogger } from "@brains/test-utils";

import {
  createMailItemProjection,
  type RetainedMailClassification,
} from "../src";

const inbound: InboundEmail = {
  messageId: "<plugin-test@example.com>",
  sourceRef: "imap:plugin-test",
  from: { address: "sender@example.com" },
  to: [{ address: "recipient@example.net" }],
  subject: "A private collaboration request",
  receivedAt: "2026-04-15T09:00:00.000Z",
  text: "Would you be available to collaborate next month?",
  headers: { autoSubmitted: "no" },
};

const classification: RetainedMailClassification = {
  decision: "retain",
  title: "Possible collaboration",
  category: "opportunity",
  priority: "normal",
  needsReply: true,
  requestedActions: ["Consider availability next month"],
  summary: "A prospective collaborator asks about availability next month.",
};

// Shaped like the classifier's flat wire schema (what the mocked
// generateObject must satisfy), not the domain decision union.
const wireClassification = {
  decision: "retain",
  retained: {
    title: classification.title,
    category: classification.category,
    priority: classification.priority,
    needsReply: classification.needsReply,
    organization: null,
    requestedActions: classification.requestedActions,
    summary: classification.summary,
  },
};

describe("email workflow plugin", () => {
  it("activates the entity and service without a parallel prompt config", () => {
    expect(() =>
      instantiatePluginPackageDefinition(
        createEmailWorkflowsPackage(),
        { instructions: "Prioritize collaboration." },
        { name: "@brains/email-workflows", version: "0.0.0-test" },
        { pluginId: "email-workflows" },
      ),
    ).toThrow();
    expect(
      createEmailWorkflowsPlugins().map((plugin) => ({
        id: plugin.id,
        type: plugin.type,
      })),
    ).toEqual([
      { id: "mail-item", type: "entity" },
      { id: "email-workflows", type: "service" },
    ]);
  });

  it("does not expose source-backed drafting in execution-only workers", async () => {
    const shell = createMockShell();
    const plugin = createEmailWorkflowsPlugin();

    await plugin.register(shell, { executionOnly: true });
    shell.getInboxFollowUpRegistry().finalize();

    expect(
      shell
        .getInboxFollowUpRegistry()
        .listKinds()
        .some((kind) => kind.kind === "draft-reply"),
    ).toBe(false);
  });

  it("answers email:inbound and persists before acknowledging", async () => {
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger });
    const prompts: string[] = [];
    const schemas: Array<{ parse(input: unknown): unknown }> = [];
    harness.getMockShell().generateObject = async <T>(
      prompt: string,
      schema: { parse(input: unknown): T },
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      schemas.push(schema);
      return { object: schema.parse(wireClassification) };
    };

    await harness.getEntityService().createEntity({
      entity: {
        id: "email-workflows-classification",
        entityType: "prompt",
        content: `---
title: Email Triage Classification
target: email-workflows:classification
---
Prioritize collaboration connected to Project Aurora.`,
        metadata: {
          title: "Email Triage Classification",
          target: "email-workflows:classification",
        },
        created: inbound.receivedAt,
        updated: inbound.receivedAt,
      },
    });
    await harness.installPlugin(createMailItemPlugin());
    await harness.installPlugin(createEmailWorkflowsPlugin());

    const response = await harness
      .getServiceContext("email")
      .messaging.request(inboundEmailContract, inbound);
    const items = await harness.getEntityService().listEntities({
      entityType: "mail-item",
      options: { filter: { visibilityScope: "restricted" } },
    });

    expect(response).toEqual({ status: "answered", data: {} });
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain(
      "Prioritize collaboration connected to Project Aurora.",
    );
    // The AI receives the classifier's flat wire schema (strict-mode safe),
    // not the domain decision union.
    expect(schemas).toHaveLength(1);
    const wireSchema = schemas[0];
    if (!wireSchema) throw new Error("no schema handed to the AI");
    expect(() => wireSchema.parse(wireClassification)).not.toThrow();
    expect(items).toHaveLength(1);
    expect(items[0]?.visibility).toBe("restricted");
  });

  it("files mail from a configured automated sender without asking the model", async () => {
    const harness = createPluginHarness({ logger: createMockLogger() });
    const prompts: string[] = [];
    harness.getMockShell().generateObject = async <T>(
      prompt: string,
      schema: { parse(input: unknown): T },
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      return { object: schema.parse(wireClassification) };
    };
    await harness.installPlugin(createMailItemPlugin());
    await harness.installPlugin(
      createEmailWorkflowsPlugin({ automatedSenders: ["npmjs.com"] }),
    );

    const response = await harness
      .getServiceContext("email")
      .messaging.request(inboundEmailContract, {
        ...inbound,
        messageId: "<npm-published@example.com>",
        from: { address: "support@npmjs.com" },
        subject: "Successfully published a package",
      });
    const items = await harness.getEntityService().listEntities({
      entityType: "mail-item",
      options: { filter: { visibilityScope: "restricted" } },
    });

    expect(response).toEqual({ status: "answered", data: {} });
    expect(prompts).toHaveLength(0);
    expect(items.map((item) => item.metadata)).toEqual([
      expect.objectContaining({ automated: true, priority: "low" }),
    ]);
  });

  it("registers triage without reply drafting or a parallel workspace", async () => {
    const harness = createPluginHarness();
    const entityService = harness.getEntityService();
    entityService.countEntities = async (request): Promise<number> =>
      (
        await entityService.listEntities({
          entityType: request.entityType,
          ...(request.options ? { options: request.options } : {}),
        })
      ).length;
    let workspace: StudioWorkspaceRegistration | undefined;
    harness.subscribe<StudioWorkspaceRegistration, { workspaceUrl: string }>(
      studioWorkspaceRegisterContract.name,
      async (message) => {
        workspace = message.payload;
        return {
          success: true,
          data: { workspaceUrl: "/studio/workspaces/email-reply-drafts" },
        };
      },
    );
    await harness.installPlugin(createMailItemPlugin());
    await harness.getEntityService().createEntity({
      entity: {
        ...createMailItemProjection(inbound, classification),
        created: inbound.receivedAt,
        updated: inbound.receivedAt,
      },
    });
    const plugin = createEmailWorkflowsPlugin();
    const capabilities = await harness.installPlugin(plugin);
    await harness.finalizeRegistration();
    await plugin.ready?.();

    const inboxSource = harness
      .getMockShell()
      .getInboxRegistry()
      .getSource("mail-items");
    expect(inboxSource).toMatchObject({
      sourceId: "mail-items",
      displayName: "Email Triage",
    });
    const openItems = await inboxSource?.list();
    expect(openItems).toMatchObject([
      {
        title: "Possible collaboration",
        urgency: "normal",
        entityRef: { entityType: "mail-item" },
      },
    ]);

    expect(capabilities.tools.map((tool) => tool.name)).toEqual([
      "email_triage_list",
    ]);
    const denied = await harness.executeTool(
      "email_triage_list",
      {},
      { userPermissionLevel: "trusted" },
    );
    expect(denied).toEqual({
      success: false,
      error: "Email triage requires admin permission",
    });
    const listed = await harness.executeTool("email_triage_list", {
      category: "opportunity",
      priority: "normal",
      status: "new",
      needsReply: true,
    });
    expect(listed).toMatchObject({
      success: true,
      data: {
        total: 1,
        items: [{ title: "Possible collaboration" }],
      },
    });

    expect(workspace).toBeUndefined();
    expect(
      harness
        .getMockShell()
        .getInboxFollowUpRegistry()
        .listKinds()
        .some((kind) => kind.kind === "draft-reply"),
    ).toBe(false);
    const openItem = openItems?.[0];
    const itemId = openItem?.id;
    if (!itemId || !inboxSource) {
      throw new Error("Inbox item was not listed");
    }
    expect(openItem.followUps).toBeUndefined();
    expect(
      await harness
        .getMockShell()
        .getInboxFollowUpRegistry()
        .resolve({
          sourceId: "mail-items",
          item: openItem,
          actor: { permissionLevel: "admin" },
        }),
    ).toEqual([]);
    await inboxSource.act(itemId, "mark-reviewed", {
      permissionLevel: "admin",
    });
    expect(await inboxSource.list()).toEqual([]);
    expect(
      await harness.executeTool("email_triage_list", { status: "reviewed" }),
    ).toMatchObject({
      success: true,
      data: {
        total: 1,
        items: [{ id: itemId, title: "Possible collaboration" }],
      },
    });
  });
});
