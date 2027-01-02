import { createMailItemPlugin } from "./email-workflows-plugins";
import { describe, expect, it } from "bun:test";
import type { InboundEmail } from "@brains/contracts";
import type {
  BaseEntity,
  EntitySchema,
  ListEntitiesRequest,
} from "@brains/plugins";
import { createPluginHarness } from "@brains/plugins/test";

import {
  MailTriageOperatorService,
  createMailItemProjection,
  mailItemAdapter,
  mailTriageFilterSchema,
  mailTriageListResultSchema,
  mailTriageStatusActionResultSchema,
  mailTriageStatusActionSchema,
  type MailCategory,
  type MailPriority,
  type MailStatus,
} from "../src";

const receivedAt = "2026-08-03T09:00:00.000Z";

function createOperatorHarness(): ReturnType<typeof createPluginHarness> {
  const harness = createPluginHarness();
  const entityService = harness.getEntityService();
  entityService.countEntities = async (request): Promise<number> =>
    (
      await entityService.listEntities({
        entityType: request.entityType,
        ...(request.options ? { options: request.options } : {}),
      })
    ).length;
  return harness;
}

function inbound(
  id: string,
  received = receivedAt,
  bulk = false,
): InboundEmail {
  return {
    messageId: `<${id}@mail.test>`,
    sourceRef: `imap:${id}`,
    from: { address: `${id}@sender.test` },
    to: [{ address: "operator@example.net" }],
    subject: `Private ${id} subject`,
    receivedAt: received,
    text: `Private ${id} body`,
    headers: bulk ? { listId: `<${id}.list.test>` } : {},
  };
}

async function persistItem(
  harness: ReturnType<typeof createPluginHarness>,
  input: {
    id: string;
    title: string;
    category: MailCategory;
    priority: MailPriority;
    status?: MailStatus;
    needsReply: boolean;
    receivedAt?: string;
    bulk?: boolean;
  },
): Promise<string> {
  const email = inbound(input.id, input.receivedAt, input.bulk);
  const projection = createMailItemProjection(email, {
    decision: "retain",
    title: input.title,
    category: input.category,
    priority: input.priority,
    needsReply: input.needsReply,
    requestedActions: [`Review ${input.id}`],
    summary: `Derived summary for ${input.id}.`,
  });
  const result = await harness.getEntityService().createEntity({
    entity: {
      ...projection,
      created: email.receivedAt,
      updated: email.receivedAt,
    },
  });
  if (input.status && input.status !== "new") {
    const operator = new MailTriageOperatorService(
      harness.getServiceContext("email-workflows"),
    );
    await operator.act(
      {
        type:
          input.status === "reviewed"
            ? "mark-reviewed"
            : input.status === "handled"
              ? "mark-handled"
              : "archive",
        id: projection.id,
      },
      { userPermissionLevel: "admin" },
    );
  }
  return result.entityId;
}

describe("mail triage operator service", () => {
  it("keeps filters bounded and status mutations action-specific", () => {
    expect(mailTriageFilterSchema.parse({})).toEqual({
      bulk: false,
      automated: false,
      limit: 50,
    });
    expect(
      mailTriageFilterSchema.safeParse({ category: null, limit: 100 }).success,
    ).toBe(true);
    expect(mailTriageFilterSchema.safeParse({ limit: 101 }).success).toBe(
      false,
    );
    expect(
      mailTriageStatusActionSchema.safeParse({
        type: "set-status",
        id: "mail-1",
        status: "new",
      }).success,
    ).toBe(false);
  });

  it("applies combined filters and returns only restricted derived fields", async () => {
    const harness = createOperatorHarness();
    await harness.installPlugin(createMailItemPlugin());
    await persistItem(harness, {
      id: "matching",
      title: "Matching opportunity",
      category: "opportunity",
      priority: "high",
      needsReply: true,
    });
    await persistItem(harness, {
      id: "wrong-priority",
      title: "Routine opportunity",
      category: "opportunity",
      priority: "normal",
      needsReply: true,
    });
    await persistItem(harness, {
      id: "wrong-category",
      title: "Administrative notice",
      category: "administrative",
      priority: "high",
      needsReply: true,
    });

    const entityService = harness.getEntityService();
    const originalList = entityService.listEntities.bind(entityService);
    const visibilityScopes: unknown[] = [];
    function trackingList(request: ListEntitiesRequest): Promise<BaseEntity[]>;
    function trackingList<T extends BaseEntity>(
      request: ListEntitiesRequest,
      schema: EntitySchema<T>,
    ): Promise<T[]>;
    function trackingList(
      request: ListEntitiesRequest,
      schema?: EntitySchema<BaseEntity>,
    ): Promise<BaseEntity[]> {
      visibilityScopes.push(request.options?.filter?.visibilityScope);
      return schema ? originalList(request, schema) : originalList(request);
    }
    entityService.listEntities = trackingList;
    const operator = new MailTriageOperatorService(
      harness.getServiceContext("email-workflows"),
    );
    const result = mailTriageListResultSchema.parse(
      await operator.list({
        category: "opportunity",
        priority: "high",
        status: "new",
        needsReply: true,
        limit: 10,
      }),
    );

    expect(result.total).toBe(1);
    expect(visibilityScopes).not.toHaveLength(0);
    expect(visibilityScopes.every((scope) => scope === "restricted")).toBe(
      true,
    );
    expect(result.items).toEqual([
      {
        id: expect.stringMatching(/^mail-[a-f0-9]{64}$/),
        title: "Matching opportunity",
        category: "opportunity",
        priority: "high",
        status: "new",
        needsReply: true,
        receivedAt,
        summary: "Derived summary for matching.",
        senderLabel: "sender.test",
        requestedActions: ["Review matching"],
      },
    ]);
    const serialized = JSON.stringify(result);
    for (const sourceValue of [
      "Private matching subject",
      "Private matching body",
      "matching@sender.test",
      "operator@example.net",
      "imap:matching",
      "<matching@mail.test>",
    ]) {
      expect(serialized).not.toContain(sourceValue);
    }
  });

  /** Has `meanwhile` done right before the next write of a mail item. */
  function justBeforeTheWrite(
    harness: ReturnType<typeof createPluginHarness>,
    meanwhile: () => Promise<unknown>,
  ): void {
    const service = harness.getEntityService();
    const update = service.updateEntity;
    service.updateEntity = async (request): ReturnType<typeof update> => {
      service.updateEntity = update;
      await meanwhile();
      return update(request);
    };
  }

  async function newLetter(): Promise<{
    harness: ReturnType<typeof createPluginHarness>;
    operator: MailTriageOperatorService;
    id: string;
    stored(): Promise<BaseEntity | null>;
  }> {
    const harness = createOperatorHarness();
    await harness.installPlugin(createMailItemPlugin());
    const id = await persistItem(harness, {
      id: "letter",
      title: "Client letter",
      category: "work",
      priority: "normal",
      needsReply: true,
    });
    return {
      harness,
      id,
      operator: new MailTriageOperatorService(
        harness.getServiceContext("email-workflows"),
      ),
      stored: () =>
        harness.getEntityService().getEntity({
          entityType: "mail-item",
          id,
          visibilityScope: "restricted",
        }),
    };
  }

  const admin = { userPermissionLevel: "admin" } as const;

  it("does not take an item back that someone moved further meanwhile", async () => {
    const { harness, operator, id, stored } = await newLetter();
    justBeforeTheWrite(harness, () =>
      operator.act({ type: "archive", id }, admin),
    );

    await expect(
      operator.act({ type: "mark-reviewed", id }, admin),
    ).rejects.toThrow("Invalid mail item status transition");

    expect((await stored())?.metadata["status"]).toBe("archived");
  });

  it("keeps what changed in an item right before its status is set", async () => {
    const { harness, operator, id, stored } = await newLetter();
    justBeforeTheWrite(harness, async () => {
      const entity = await stored();
      if (!entity) throw new Error("No mail item");
      await harness.getEntityService().updateEntity({
        entity: {
          ...entity,
          content: entity.content.replace("Client letter", "Letter from Ada"),
          metadata: { ...entity.metadata, title: "Letter from Ada" },
        },
      });
    });

    expect(await operator.act({ type: "mark-handled", id }, admin)).toEqual({
      id,
      status: "handled",
    });

    const now = await stored();
    expect(now?.content).toContain("Letter from Ada");
    expect(now?.metadata).toMatchObject({
      status: "handled",
      title: "Letter from Ada",
    });
  });

  it("says so when an item is deleted right before its status is set", async () => {
    const { harness, operator, id } = await newLetter();
    justBeforeTheWrite(harness, () =>
      harness.getEntityService().deleteEntity({ entityType: "mail-item", id }),
    );

    await expect(
      operator.act({ type: "mark-handled", id }, admin),
    ).rejects.toThrow("Mail item not found");
  });

  it("keeps inbox attention new-only while retaining reviewed history", async () => {
    const harness = createOperatorHarness();
    await harness.installPlugin(createMailItemPlugin());
    await persistItem(harness, {
      id: "new-high",
      title: "Urgent administration",
      category: "administrative",
      priority: "high",
      needsReply: true,
      receivedAt: "2026-08-03T10:00:00.000Z",
    });
    await persistItem(harness, {
      id: "reviewed",
      title: "Reviewed work",
      category: "work",
      priority: "high",
      status: "reviewed",
      needsReply: true,
      receivedAt: "2026-08-03T08:00:00.000Z",
    });

    const operator = new MailTriageOperatorService(
      harness.getServiceContext("email-workflows"),
    );

    expect((await operator.listInboxItems()).map((item) => item.title)).toEqual(
      ["Urgent administration"],
    );
    expect(
      (
        await operator.list({
          status: "reviewed",
          limit: 100,
        })
      ).items.map((item) => item.title),
    ).toEqual(["Reviewed work"]);
  });

  it("leaves bulk mail out of the default list and the Inbox, and lists it on request", async () => {
    const harness = createOperatorHarness();
    await harness.installPlugin(createMailItemPlugin());
    await persistItem(harness, {
      id: "letter",
      title: "Client letter",
      category: "work",
      priority: "normal",
      needsReply: true,
      receivedAt: "2026-08-03T10:00:00.000Z",
    });
    await persistItem(harness, {
      id: "newsletter",
      title: "Open call by newsletter",
      category: "opportunity",
      priority: "high",
      needsReply: true,
      receivedAt: "2026-08-03T11:00:00.000Z",
      bulk: true,
    });
    const operator = new MailTriageOperatorService(
      harness.getServiceContext("email-workflows"),
    );

    const byDefault = await operator.list(mailTriageFilterSchema.parse({}));
    expect(byDefault.items.map((item) => item.title)).toEqual([
      "Client letter",
    ]);
    expect(byDefault.total).toBe(1);
    expect((await operator.listInboxItems()).map((item) => item.title)).toEqual(
      ["Client letter"],
    );

    const bulk = await operator.list(
      mailTriageFilterSchema.parse({ bulk: true }),
    );
    expect(bulk.total).toBe(1);
    expect(bulk.items).toEqual([
      expect.objectContaining({
        title: "Open call by newsletter",
        category: "opportunity",
        priority: "low",
        needsReply: false,
      }),
    ]);
    // An opportunity by newsletter stays findable as one.
    expect(
      (
        await operator.list(
          mailTriageFilterSchema.parse({ bulk: true, category: "opportunity" }),
        )
      ).items.map((item) => item.title),
    ).toEqual(["Open call by newsletter"]);
  });

  it("leaves automated mail an earlier release filed out of the default list and the Inbox, and lists it on request", async () => {
    const harness = createOperatorHarness();
    await harness.installPlugin(createMailItemPlugin());
    await persistItem(harness, {
      id: "letter",
      title: "Client letter",
      category: "work",
      priority: "low",
      needsReply: false,
      receivedAt: "2026-08-03T10:00:00.000Z",
    });
    const notice = {
      ...inbound("published", "2026-08-03T11:00:00.000Z"),
      from: { name: "npm", address: "support@npmjs.com" },
      subject: "Successfully published a package",
    };
    const letter = createMailItemProjection(notice, {
      decision: "retain",
      title: "Automated email from npm · npmjs.com",
      category: "administrative",
      priority: "low",
      needsReply: false,
      requestedActions: [],
      summary: "Automated message from npm · npmjs.com.",
    });
    const written = mailItemAdapter.parseMailItemContent(letter.content);
    await harness.getEntityService().createEntity({
      entity: {
        ...letter,
        content: mailItemAdapter.createMailItemContent(
          { ...written.frontmatter, automated: true },
          written.summary,
        ),
        metadata: { ...letter.metadata, automated: true },
        created: notice.receivedAt,
        updated: notice.receivedAt,
      },
    });
    const operator = new MailTriageOperatorService(
      harness.getServiceContext("email-workflows"),
    );

    const byDefault = await operator.list(mailTriageFilterSchema.parse({}));
    expect(byDefault.items.map((item) => item.title)).toEqual([
      "Client letter",
    ]);
    expect(byDefault.total).toBe(1);
    // Mail the model rated low stays in the Inbox.
    expect((await operator.listInboxItems()).map((item) => item.title)).toEqual(
      ["Client letter"],
    );

    const automated = await operator.list(
      mailTriageFilterSchema.parse({ automated: true }),
    );
    expect(automated.total).toBe(1);
    expect(automated.items).toEqual([
      expect.objectContaining({
        title: "Automated email from npm · npmjs.com",
        category: "administrative",
        priority: "low",
        needsReply: false,
        summary: "Automated message from npm · npmjs.com.",
      }),
    ]);
  });

  it("enforces Admin status actions and updates through one typed path", async () => {
    const harness = createOperatorHarness();
    await harness.installPlugin(createMailItemPlugin());
    const id = await persistItem(harness, {
      id: "status-action",
      title: "Status action",
      category: "work",
      priority: "normal",
      needsReply: true,
    });
    const operator = new MailTriageOperatorService(
      harness.getServiceContext("email-workflows"),
    );

    await expect(
      operator.act(
        { type: "mark-handled", id },
        { userPermissionLevel: "trusted" },
      ),
    ).rejects.toThrow("Email triage requires admin permission");

    const result = mailTriageStatusActionResultSchema.parse(
      await operator.act(
        { type: "mark-handled", id },
        { userPermissionLevel: "admin" },
      ),
    );
    expect(result).toEqual({ id, status: "handled" });
    const entity = await harness.getEntityService().getEntity({
      entityType: "mail-item",
      id,
      visibilityScope: "restricted",
    });
    expect(entity?.metadata["status"]).toBe("handled");
    expect(entity?.content).toContain("status: handled");
    await expect(
      operator.act(
        { type: "mark-reviewed", id },
        { userPermissionLevel: "admin" },
      ),
    ).rejects.toThrow("Invalid mail item status transition");
  });
});
