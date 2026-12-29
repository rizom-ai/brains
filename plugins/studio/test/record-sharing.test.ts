import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import { stageDocumentEntity } from "@brains/document";
import { testEpub } from "@brains/document/test";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import {
  createRefusingEmbeddingService,
  createTestEntity,
  createTestEntityAdapter,
} from "@brains/entity-service/test";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { studioPlugin, type StudioPlugin } from "./studio-plugins";
import { enableChatCapability } from "./fixtures/chat-capability";

const panel = z.object({
  confirmation: z.string(),
  candidates: z.array(z.object({ personId: z.string() })),
  readers: z.array(z.object({ grantId: z.string() })),
});
const address = { entityType: "note", id: "budget" };
const original = createTestEntity("note", {
  ...address,
  content: "Quarterly forecast",
  visibility: "restricted",
});

describe("Studio sharing with real auth and entity databases", () => {
  let dir: string;
  let service: EntityService;
  let registry: EntityRegistry;
  let shell: ReturnType<typeof createMockShell>;
  let prompts: string[];
  let duringGeneration: (() => Promise<void>) | undefined;
  let studio: StudioPlugin;
  let backend: ReturnType<typeof authServicePlugin>;
  let auth: ReturnType<typeof authServiceOf>;
  let admin: string;
  let alice: string;
  let bob: string;
  let guest: string;
  let personId: string;
  let guestId: string;
  let target: { entityType: string; id: string; contentHash: string };
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "studio-sharing-"));
    const logger = createSilentLogger();
    registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "note",
      baseEntitySchema,
      createTestEntityAdapter("note", { hasBody: true }),
    );
    registry.registerEntityType(
      "agent",
      baseEntitySchema,
      createTestEntityAdapter("agent", { hasBody: true }),
    );
    registry.registerEntityType(
      "doc",
      baseEntitySchema,
      createTestEntityAdapter("doc", { hasBody: true }),
    );
    registry.registerEntityType(
      "document",
      baseEntitySchema,
      createTestEntityAdapter("document"),
      { binaryStorage: "asset", embeddable: false, fullTextSearchable: false },
    );
    registry.registerEntityType(
      "image",
      baseEntitySchema,
      createTestEntityAdapter("image", { hasBody: false }),
      { binaryStorage: "asset", embeddable: false, fullTextSearchable: false },
    );
    registry.registerEntityType(
      "refined-note",
      baseEntitySchema,
      createTestEntityAdapter("refined-note", { hasBody: true }),
    );
    registry.registerEntityType(
      "summary",
      baseEntitySchema,
      Object.assign(createTestEntityAdapter("summary", { hasBody: true }), {
        reader: { exclude: "Distilled from private conversations." },
      }),
    );
    registry.registerEntityType(
      "card",
      baseEntitySchema,
      Object.assign(createTestEntityAdapter("card", { hasBody: true }), {
        reader: {
          fields: [
            { key: "status", label: "Status", values: { doing: "Doing" } },
            { key: "assignedTo", label: "Assigned to" },
          ],
          body: (content: string): string =>
            content.split("## People")[0]?.split("---").at(-1)?.trim() ?? "",
        },
      }),
    );
    registry.registerEntityType(
      "prompt",
      baseEntitySchema,
      createTestEntityAdapter("prompt", { hasBody: true }),
      { classification: "system" },
    );
    const dbConfig = { url: `file:${dir}/entities.db` };
    await migrateEntities(dbConfig, logger);
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${dir}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    shell = createMockShell({
      domain: "brain.test",
      entityService: service,
      encryptionKey: "test key for private chat integration",
    });
    prompts = [];
    duringGeneration = undefined;
    shell.generateObject = async <T>(
      prompt: string,
      schema: z.ZodType<T>,
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      await duringGeneration?.();
      return {
        object: schema.parse({ text: `Derived wording ${prompts.length}` }),
      };
    };
    enableChatCapability(shell);
    spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
    backend = authServicePlugin({ storageDir: join(dir, "auth") });
    await backend.register(shell);
    auth = authServiceOf(shell.getAuthRegistry());
    admin = (await auth.createAuthSession()).cookie;
    const user = async (
      displayName: string,
      role: "trusted" | "public",
    ): Promise<{ cookie: string; personId: string }> => {
      const account = await auth.createUser({
        displayName,
        role,
        status: "active",
      });
      return {
        cookie: (await auth.createAuthSession(account.userId)).cookie,
        personId: account.personId,
      };
    };
    ({ cookie: alice, personId } = await user("Alice", "trusted"));
    bob = (await user("Bob", "trusted")).cookie;
    ({ cookie: guest, personId: guestId } = await user("Guest", "public"));
    await auth.createUser({
      displayName: "Waiting",
      role: "trusted",
      status: "invited",
    });
    studio = studioPlugin();
    await studio.register(shell);
    await service.createEntity({ entity: original });
    target = { ...address, contentHash: (await stored()).contentHash };
  });
  afterEach(async () => {
    await studio.shutdown();
    await backend.shutdown?.();
    service.close();
    await rm(dir, { recursive: true, force: true });
  });
  async function stored(key = address): Promise<typeof original> {
    const found = await service.getEntityRaw({
      ...key,
      visibilityScope: "restricted",
      source: true,
    });
    if (!found) throw new Error("Missing note");
    return found;
  }
  async function api(
    path: string,
    cookie?: string,
    body?: unknown,
    origin = "https://brain.test",
    range?: string,
  ): Promise<Response> {
    const url = new URL(`/studio/api/${path}`, "https://brain.test");
    const method = !body
      ? "GET"
      : path === "record-sharing" ||
          path === "clear-from-brains" ||
          path.startsWith("shared-search") ||
          path.startsWith("shared-chat")
        ? "POST"
        : "PUT";
    const route = studio
      .getWebRoutes()
      .find((route) => route.path === url.pathname && route.method === method);
    if (!route) throw new Error(`Missing ${method} ${path}`);
    return route.handler(
      new Request(url, {
        method,
        headers: {
          ...(cookie && { Cookie: cookie }),
          Origin: origin,
          ...(range && { Range: range }),
          "Content-Type": "application/json",
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      }),
    );
  }
  async function prepare(): Promise<z.output<typeof panel>> {
    const response = await api("record-sharing", admin, {
      action: "prepare",
      ...target,
    });
    expect(response.status).toBe(200);
    return panel.parse(await response.json());
  }
  async function give(
    recipient: string,
  ): Promise<{ grantId: string; confirmation: string }> {
    const { confirmation } = await prepare();
    const response = await api("record-sharing", admin, {
      ...target,
      confirmation,
      action: "grant",
      personId: recipient,
      operationId: randomUUID(),
    });
    expect(response.status).toBe(200);
    const data = panel
      .extend({ notified: z.literal(false), changedGrantId: z.string() })
      .parse(await response.json());
    expect(data.readers).toContainEqual({ grantId: data.changedGrantId });
    return { grantId: data.changedGrantId, confirmation };
  }
  it("checks the session, same origin, Admin role and current target before granting", async () => {
    const input = { ...target, action: "prepare" };
    expect((await api("shared-records")).status).toBe(401);
    expect((await api("record-sharing", undefined, input)).status).toBe(401);
    expect((await api("record-sharing", alice, input)).status).toBe(403);
    expect(
      (await api("record-sharing", admin, input, "https://other.test")).status,
    ).toBe(403);
    expect(
      (await api("record-sharing", admin, { ...input, entityType: "image" }))
        .status,
    ).toBe(404);
    const prepared = await prepare();
    expect(prepared.candidates).toHaveLength(3);
    await service.deleteEntity(address);
    await service.createEntity({ entity: original });
    await prepare();
    expect(
      (
        await api("record-sharing", admin, {
          ...target,
          confirmation: prepared.confirmation,
          action: "grant",
          personId,
          operationId: randomUUID(),
        })
      ).status,
    ).toBe(409);
    expect(await (await api("shared-records", alice)).json()).toMatchObject({
      records: [],
    });
  });
  it("shares with a group and follows who is in it", async () => {
    const adminId = (await auth.listUsers()).find(
      (user) => user.role === "admin",
    )?.userId;
    if (!adminId) throw new Error("Missing Admin");
    const member = (
      action: "add-member" | "remove-member",
      groupId: string,
      id: string,
    ): Promise<unknown> =>
      auth.peopleGroups.apply(adminId, { action, groupId, personId: id });
    const board = await auth.peopleGroups.apply(adminId, {
      action: "create",
      name: "Board",
    });
    await member("add-member", board.id, guestId);
    const groupPanel = panel.extend({
      contentHash: z.string(),
      additional: z.boolean(),
      groups: z.array(z.unknown()),
      groupReaders: z.array(z.unknown()),
    });
    const prepared = groupPanel.parse(
      await (
        await api("record-sharing", admin, { action: "prepare", ...target })
      ).json(),
    );
    expect(prepared.groups).toEqual([
      { groupId: board.id, name: "Board", members: ["Guest"] },
    ]);
    const send = (body: object): Promise<Response> =>
      api("record-sharing", admin, {
        ...target,
        confirmation: prepared.confirmation,
        operationId: randomUUID(),
        ...body,
      });
    expect(
      (await send({ action: "grant-group", groupId: "missing" })).status,
    ).toBe(409);
    const shared = groupPanel
      .extend({ changedGrantId: z.string() })
      .parse(
        await (await send({ action: "grant-group", groupId: board.id })).json(),
      );
    expect(shared).toMatchObject({
      additional: true,
      groups: [],
      groupReaders: [
        { grantId: shared.changedGrantId, name: "Board", members: ["Guest"] },
      ],
    });
    const received = async (cookie: string): Promise<unknown> =>
      (await (await api("shared-records", cookie)).json()).records;
    // A member's own handle on the group's grant, one per stay in the group.
    const record = [
      {
        grantId: expect.stringContaining(`${shared.changedGrantId}.`),
        entityType: "note",
      },
    ];
    expect(await received(guest)).toMatchObject(record);
    const [guestGrant] = z
      .array(z.object({ grantId: z.string() }))
      .parse(await received(guest))
      .map(({ grantId }) => grantId);
    if (!guestGrant) throw new Error("Missing the guest's grant");
    const opened = async (cookie: string): Promise<number> =>
      (await api(`shared-records?grant=${guestGrant}`, cookie)).status;
    expect(await opened(guest)).toBe(200);
    expect(await opened(alice)).toBe(404);
    expect(await received(alice)).toEqual([]);

    // Alice joins after the share and reads what Board already had.
    await member("add-member", board.id, personId);
    expect(await received(alice)).toMatchObject(record);
    await member("remove-member", board.id, guestId);
    expect(await received(guest)).toEqual([]);
    expect(await opened(guest)).toBe(404);
    // Rejoining is a new stay: the earlier handle stays dead.
    await member("add-member", board.id, guestId);
    expect(await received(guest)).toMatchObject(record);
    expect(await opened(guest)).toBe(404);

    // The record names the group now: the panel continues from that version.
    const revoke = { action: "revoke", grantId: shared.changedGrantId };
    expect((await send(revoke)).status).toBe(409);
    const ended = await send({
      ...revoke,
      contentHash: shared.contentHash,
      confirmation: shared.confirmation,
    });
    expect(groupPanel.parse(await ended.json())).toMatchObject({
      additional: false,
      groupReaders: [],
    });
    expect(await received(alice)).toEqual([]);
  });
  it("shares any content type by default and never an excluded or system one", async () => {
    const pilot = { entityType: "refined-note", id: "pilot" };
    await service.createEntity({
      entity: createTestEntity("refined-note", {
        ...pilot,
        visibility: "restricted",
        metadata: { title: "Pilot findings" },
        content:
          "---\ntitle: Pilot findings\nsource: note/hidden-source\n---\n\nSix teams stayed.",
      }),
    });
    target = { ...pilot, contentHash: (await stored(pilot)).contentHash };
    const grant = await give(personId);
    expect(await (await api("shared-records", alice)).json()).toMatchObject({
      records: [
        {
          grantId: grant.grantId,
          entityType: "refined-note",
          label: "Refined note",
          format: "text",
          title: "Pilot findings",
        },
      ],
    });
    const detail = await (
      await api(`shared-records?grant=${grant.grantId}`, alice)
    ).text();
    expect(detail).toContain("Six teams stayed.");
    expect(detail).not.toContain("hidden-source");
    for (const entityType of ["summary", "prompt"]) {
      const key = { entityType, id: "private" };
      await service.createEntity({
        entity: createTestEntity(entityType, {
          ...key,
          visibility: "restricted",
          content: "Private memory",
        }),
      });
      const response = await api("record-sharing", admin, {
        action: "prepare",
        ...key,
        contentHash: (await stored(key)).contentHash,
      });
      expect(response.status).toBe(404);
    }
  });
  it("shares a structured record as its declared fields and text, never its People ids", async () => {
    const card = { entityType: "card", id: "renew" };
    await service.createEntity({
      entity: createTestEntity("card", {
        ...card,
        visibility: "restricted",
        metadata: {
          title: "Renew the contract",
          status: "doing",
          assignedTo: [{ id: "user:usr_ana", name: "Ana" }],
          conversationId: "conv_private",
        },
        content:
          "---\ntitle: Renew the contract\n---\n\nCompare the offers.\n\n## People\n\n- user:usr_ana — Ana",
      }),
    });
    target = { ...card, contentHash: (await stored(card)).contentHash };
    const prepared = await api("record-sharing", admin, {
      action: "prepare",
      ...target,
    });
    expect(await prepared.json()).toMatchObject({ label: "Card", file: false });
    const grant = await give(personId);
    const detail = await api(`shared-records?grant=${grant.grantId}`, alice);
    const text = await detail.text();
    expect(JSON.parse(text)).toMatchObject({
      record: {
        entityType: "card",
        label: "Card",
        facts: [
          { label: "Status", value: "Doing" },
          { label: "Assigned to", value: "Ana" },
        ],
        body: "Compare the offers.",
      },
    });
    expect(text).not.toMatch(/usr_ana|conv_private|## People/);
    const hit = await api("shared-search", alice, {
      query: "Doing",
      mode: "keyword",
    });
    expect(await hit.json()).toMatchObject({
      records: [{ grantId: grant.grantId }],
    });
  });
  it("shares an image as its own bytes, inline, through the parent grant only", async () => {
    const png = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );
    const asset = await service.stageAsset(png);
    const key = { entityType: "image", id: "cover" };
    await service.createEntity({
      entity: createTestEntity("image", {
        ...key,
        visibility: "restricted",
        content: asset.ref,
        metadata: {
          title: "Cover",
          mediaType: "image/png",
          sizeBytes: png.byteLength,
        },
      }),
      stagedAsset: asset,
    });
    target = { ...key, contentHash: (await stored(key)).contentHash };
    const prepared = await api("record-sharing", admin, {
      action: "prepare",
      ...target,
    });
    expect(await prepared.json()).toMatchObject({ label: "Image", file: true });
    const grant = await give(personId);
    expect(
      await (await api(`shared-records?grant=${grant.grantId}`, alice)).json(),
    ).toMatchObject({ record: { entityType: "image", format: "image" } });
    const file = await api(`shared-file?grant=${grant.grantId}`, alice);
    expect(file.headers.get("content-type")).toBe("image/png");
    expect(file.headers.get("content-disposition")).toContain("inline");
    expect(Buffer.from(await file.arrayBuffer()).equals(png)).toBe(true);
    expect((await api(`shared-file?grant=${grant.grantId}`, bob)).status).toBe(
      404,
    );
    expect(
      await (await api("image-details?id=cover", admin)).json(),
    ).toMatchObject({ canShare: true, visibility: "restricted" });
    const update = {
      id: "cover",
      baseContentHash: target.contentHash,
      title: "New cover",
      alt: "A harbor at dawn",
    };
    const challenge = await api("image-details", admin, update);
    expect(challenge.status).toBe(412);
    const { acknowledgement } = z
      .object({ acknowledgement: z.string() })
      .parse(await challenge.json());
    const saved = await api("image-details", admin, {
      ...update,
      audience: acknowledgement,
    });
    expect(saved.status).toBe(200);
  });
  it("stops reading a grant once its type is excluded from sharing", async () => {
    const grant = await give(personId);
    Object.assign(registry.getAdapter("note"), {
      reader: { exclude: "No longer authored content." },
    });
    expect(await (await api("shared-records", alice)).json()).toMatchObject({
      records: [],
    });
    expect(
      (await api(`shared-records?grant=${grant.grantId}`, alice)).status,
    ).toBe(404);
  });
  it("the grant is not a link, a Library read, an edit, or access after revocation", async () => {
    const grant = await give(personId);
    const url = `shared-records?grant=${grant.grantId}`;
    const response = await api(url, alice);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = await response.text();
    expect(text).toContain("Quarterly forecast");
    expect(text).not.toContain("sharingKey");
    expect(text).not.toContain("visibility");
    expect((await api(url, bob)).status).toBe(404);
    expect((await api("shared-records?grant=unknown", alice)).status).toBe(404);
    expect((await api("entities?type=note&id=budget", alice)).status).toBe(404);
    expect(
      (
        await api("entities", alice, {
          ...address,
          baseContentHash: target.contentHash,
          frontmatter: { visibility: "shared" },
          body: "leaked",
        })
      ).status,
    ).toBe(404);
    expect((await stored()).visibility).toBe("restricted");
    await service.updateEntity({
      entity: { ...original, content: "Updated forecast" },
    });
    expect(await (await api(url, alice)).text()).toContain("Updated forecast");
    target.contentHash = (await stored()).contentHash;
    const { confirmation } = await prepare();
    expect(
      (
        await api("record-sharing", admin, {
          ...target,
          ...grant,
          confirmation,
          action: "revoke",
          operationId: randomUUID(),
        })
      ).status,
    ).toBe(200);
    expect((await api(url, alice)).status).toBe(404);
    expect(await (await api("shared-records", alice)).json()).toMatchObject({
      records: [],
    });
  });

  it("does not return a later edit to a reader revoked during the entity lookup", async () => {
    const grant = await give(personId);
    const read = service.readGrantedEntity.bind(service);
    spyOn(service, "readGrantedEntity").mockImplementationOnce(async (key) => {
      await revoke(grant);
      await service.updateEntity({
        entity: { ...original, content: "After revocation" },
      });
      return read(key);
    });
    const response = await api(`shared-records?grant=${grant.grantId}`, alice);
    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain("After revocation");
    expect((await stored()).content).toContain("After revocation");
  });

  it("does not grant an unreviewed edit when sharing starts between audience check and save", async () => {
    const { confirmation } = await prepare();
    const update = service.updateEntity.bind(service);
    let grant: Promise<Response> | undefined;
    spyOn(service, "updateEntity").mockImplementationOnce(async (input) => {
      grant = api("record-sharing", admin, {
        ...target,
        action: "grant",
        confirmation,
        personId,
        operationId: randomUUID(),
      });
      // Let unrelated reads complete while the write is still pending.
      await prepare();
      await prepare();
      return update(input);
    });
    const saved = await api("entities", admin, {
      ...address,
      baseContentHash: target.contentHash,
      frontmatter: { visibility: "restricted" },
      body: "Unreviewed edit",
    });
    expect(saved.status).toBe(200);
    expect((await grant)?.status).toBe(409);
    expect((await stored()).content).toContain("Unreviewed edit");
    expect(await (await api("shared-records", alice)).json()).toMatchObject({
      records: [],
    });
  });

  const pdf = Buffer.from("%PDF-1.4\nprivate contents\n%%EOF");
  async function storeFile(bytes: Uint8Array, replace = false): Promise<void> {
    const { entity, stagedAsset } = await stageDocumentEntity(service, bytes, {
      origin: "rendered",
      filename: bytes === pdf ? "brief.pdf" : "brief.epub",
      title: "Field report",
      sourceEntityId: "private-source",
      sourceEntityType: "note",
    });
    const file = {
      ...createTestEntity("document", {
        id: "budget",
        visibility: "restricted",
      }),
      ...entity,
    };
    if (replace) await service.updateEntity({ entity: file, stagedAsset });
    else await service.createEntity({ entity: file, stagedAsset });
    target = {
      entityType: "document",
      id: file.id,
      contentHash: (await stored(file)).contentHash,
    };
  }
  async function revoke(grant: {
    grantId: string;
    confirmation: string;
  }): Promise<void> {
    expect(
      (
        await api("record-sharing", admin, {
          ...target,
          ...grant,
          operationId: randomUUID(),
          action: "revoke",
        })
      ).status,
    ).toBe(200);
  }
  const chatView = z.object({
    revision: z.string(),
    turns: z.array(
      z.object({
        id: z.string(),
        text: z.string(),
        titles: z.array(z.string()),
      }),
    ),
  });
  async function history(cookie = alice): Promise<z.output<typeof chatView>> {
    const response = await api("shared-chat", cookie, { action: "history" });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    return chatView.parse(await response.json());
  }
  const ask = (
    revision: string,
    sources: string[],
    format = "answer",
  ): Promise<Response> =>
    api("shared-chat", alice, {
      action: "ask",
      revision,
      question: sources.length ? "Explain this" : "Rephrase that",
      sources,
      format,
    });

  it("keeps grant material out of ordinary chat, other accounts and shared rooms", async () => {
    const note = await give(personId);
    await give(guestId);
    const { revision } = await history();
    const input = {
      action: "ask",
      format: "answer",
      sources: [note.grantId],
      question: "Explain",
      revision,
    };
    expect(
      (await api("shared-chat", alice, input, "https://other.test")).status,
    ).toBe(403);
    expect((await api("shared-chat", guest, input)).status).toBe(403);
    expect(await (await api("shared-records", guest)).text()).not.toContain(
      "canChat",
    );
    for (const extra of [
      { conversationId: "room" },
      { personId },
      { tool: "publish" },
      { history: [] },
      { grantIds: [] },
      { attachments: [] },
      { question: "" },
      { sources: [note.grantId, note.grantId] },
    ])
      expect(
        (await api("shared-chat", alice, { ...input, ...extra })).status,
      ).toBe(400);
    expect((await api("shared-chat?room=lobby", alice, input)).status).toBe(
      400,
    );
    expect((await ask(revision, [])).status).toBe(400);
    expect(
      (
        await api("shared-chat", bob, {
          ...input,
          revision: (await history(bob)).revision,
        })
      ).status,
    ).toBe(404);
    expect(prompts).toHaveLength(0);
    const agent = spyOn(shell.getAgentService(), "chat");
    const add = spyOn(shell.getConversationService(), "addMessage");
    const result = await ask(revision, [note.grantId]);
    expect(result.status).toBe(200);
    expect(await result.text()).not.toContain("grantIds");
    expect(prompts[0]).toContain("Quarterly forecast");
    expect(prompts[0]).not.toContain(note.grantId);
    expect(agent).not.toHaveBeenCalled();
    expect(add).not.toHaveBeenCalled();
    expect((await history(bob)).turns).toEqual([]);
    expect((await history(admin)).turns).toEqual([]);
    expect((await history()).turns).toHaveLength(1);
    const store = shell
      .getRuntimeState()
      .scoped({ namespace: "brains.studio.shared-chat", schema: z.string() });
    const [row] = await store.list();
    if (!row) throw Error("Missing encrypted thread");
    expect(row.value).toStartWith("sealed.v1.");
    expect(row.value).not.toMatch(/Derived wording|Explain this/);
    const sealer = shell.getSealing().forPurpose("studio-shared-chat");
    if (!sealer) throw Error("Missing sealer");
    const turn = {
      id: randomUUID(),
      question: "private question",
      text: "secret",
      format: "answer",
      userPermissionLevel: "admin",
    };
    await store.set(
      row.key,
      sealer.seal(
        JSON.stringify([{ ...turn, grantIds: [note.grantId] }]),
        row.key,
      ),
    );
    expect((await history()).turns).toEqual([]);
    await store.set(row.key, sealer.seal(JSON.stringify([turn]), row.key));
    const malformed = await api("shared-chat", alice, { action: "history" });
    expect(malformed.status).toBe(503);
    expect(await malformed.text()).not.toContain("secret");
  });

  it("inherits grants through paraphrases and summaries, including after the original leaves the window", async () => {
    const note = await give(personId);
    const start = await history();
    const first = chatView.parse(
      await (await ask(start.revision, [note.grantId])).json(),
    );
    const second = chatView.parse(
      await (await ask(first.revision, [], "summary")).json(),
    );
    expect(prompts[1]).toContain("Derived wording 1");
    expect(prompts[1]).not.toContain("Quarterly forecast");
    expect(second.turns[1]?.text).toBe("Derived wording 2");
    const download = {
      action: "download",
      revision: second.revision,
      id: second.turns[1]?.id,
    };
    expect(
      await (await api("shared-chat", alice, download)).json(),
    ).toMatchObject({ text: "Derived wording 2" });
    expect(
      (
        await api("shared-chat", bob, {
          ...download,
          revision: (await history(bob)).revision,
        })
      ).status,
    ).toBe(404);
    let view = second;
    for (let i = 0; i < 8; i++)
      view = chatView.parse(await (await ask(view.revision, [])).json());
    expect(view.turns).toHaveLength(8);
    expect(view.turns[0]?.text).toBe("Derived wording 3");
    await revoke(note);
    const again = await give(personId);
    expect(again.grantId).not.toBe(note.grantId);
    expect((await history()).turns).toEqual([]);
    expect((await ask(view.revision, [])).status).toBe(409);
    expect(
      (await ask((await history()).revision, [again.grantId])).status,
    ).toBe(200);
    expect(prompts.at(-1)).not.toContain("Derived wording");
  });

  it("drops only the dependent suffix when a second source is revoked, including the summary download", async () => {
    const note = await give(personId);
    await storeFile(pdf);
    const file = await give(personId);
    const text = spyOn(service, "fileTextOf").mockResolvedValue({
      status: "read",
      unit: "page",
      read: 1,
      total: 1,
      text: "Detailed estimates",
    });
    const first = chatView.parse(
      await (await ask((await history()).revision, [note.grantId])).json(),
    );
    expect(text).not.toHaveBeenCalled();
    const both = chatView.parse(
      await (await ask(first.revision, [file.grantId], "summary")).json(),
    );
    expect(prompts[1]).toContain("Detailed estimates");
    expect(prompts[1]).toContain("Derived wording 1");
    expect(prompts[1]).not.toMatch(/private-source|asset:|sharingKey/);
    expect(both.turns[1]?.titles).toHaveLength(2);
    const combined = chatView.parse(
      await (await ask(both.revision, [])).json(),
    );
    expect(prompts[2]).toContain("Derived wording 2");
    expect(combined.turns[2]?.titles).toHaveLength(2);
    await revoke(file);
    expect((await history()).turns).toEqual(first.turns);
    const download = {
      action: "download",
      revision: first.revision,
      id: both.turns[1]?.id,
    };
    expect((await api("shared-chat", alice, download)).status).toBe(404);
    await give(personId);
    expect((await api("shared-chat", alice, download)).status).toBe(404);
    expect((await ask(first.revision, [])).status).toBe(200);
    expect(prompts[3]).not.toMatch(/Derived wording [23]|Detailed estimates/);
  });

  it("rechecks grants before model input, after generation and on reopening a replaced file", async () => {
    await storeFile(pdf);
    const file = await give(personId);
    const read = spyOn(service, "fileTextOf").mockResolvedValue({
      status: "read",
      unit: "page",
      read: 1,
      total: 1,
      text: "Detailed estimates",
    });
    read.mockImplementationOnce(async () => {
      await revoke(file);
      return { status: "read", unit: "page", read: 1, total: 1, text: "stale" };
    });
    const { revision } = await history();
    expect((await ask(revision, [file.grantId])).status).toBe(409);
    expect(prompts).toHaveLength(0);
    const active = await give(personId);
    const one = chatView.parse(
      await (await ask(revision, [active.grantId])).json(),
    );
    duringGeneration = async (): Promise<void> => storeFile(testEpub(), true);
    const response = await ask(one.revision, []);
    expect(response.status).toBe(409);
    expect(await response.text()).not.toContain("Derived wording");
    expect((await history()).turns).toEqual([]);
  });

  it("requires every direct source before even the first summary can be replayed", async () => {
    const note = await give(personId);
    await storeFile(pdf);
    const file = await give(personId);
    spyOn(service, "fileTextOf").mockResolvedValue({
      status: "read",
      unit: "page",
      read: 1,
      total: 1,
      text: "Detailed estimates",
    });
    const first = chatView.parse(
      await (
        await ask(
          (await history()).revision,
          [note.grantId, file.grantId],
          "summary",
        )
      ).json(),
    );
    expect(first.turns[0]?.titles).toHaveLength(2);
    expect(prompts[0]).toContain("Detailed estimates");
    expect(prompts[0]).toContain("Quarterly forecast");
    await revoke(file);
    expect((await history()).turns).toEqual([]);
    const result = await api("shared-chat", alice, {
      action: "download",
      revision: first.revision,
      id: first.turns[0]?.id,
    });
    expect(result.status).toBe(409);
    expect(await result.text()).not.toContain("Derived wording");
    expect((await ask(first.revision, [])).status).toBe(409);
    expect(prompts).toHaveLength(1);
  });

  it("fails closed when Chat is not installed or the provider rejects the prompt", async () => {
    const note = await give(personId);
    const { revision } = await history();
    duringGeneration = async (): Promise<never> => {
      throw Error("Private provider failure: Quarterly forecast");
    };
    const result = await ask(revision, [note.grantId]);
    expect(result.status).toBe(503);
    expect(await result.text()).not.toContain("Quarterly forecast");
    expect((await history()).turns).toEqual([]);
    spyOn(shell, "getPluginWebRoutes").mockReturnValue([]);
    expect(
      (await api("shared-chat", alice, { action: "history" })).status,
    ).toBe(404);
    expect(await (await api("shared-records", alice)).text()).not.toContain(
      "canChat",
    );
  });

  it("does not send cleared history to the model or deliver a summary after a concurrent clear", async () => {
    const note = await give(personId);
    await storeFile(pdf);
    const file = await give(personId);
    const summary = async (): Promise<z.output<typeof chatView>> =>
      chatView.parse(
        await (
          await ask((await history()).revision, [note.grantId], "summary")
        ).json(),
      );
    const clear = async (revision: string): Promise<void> => {
      expect(
        (await api("shared-chat", alice, { action: "clear", revision })).status,
      ).toBe(200);
    };
    const first = await summary();
    spyOn(service, "fileTextOf").mockImplementationOnce(async () => {
      await clear(first.revision);
      return {
        status: "read",
        unit: "page",
        read: 1,
        total: 1,
        text: "New information",
      };
    });
    expect((await ask(first.revision, [file.grantId])).status).toBe(409);
    expect(prompts).toHaveLength(1);
    const next = await summary();
    const read = service.readGrantedEntity.bind(service);
    spyOn(service, "readGrantedEntity").mockImplementationOnce(async (key) => {
      await clear(next.revision);
      return read(key);
    });
    const result = await api("shared-chat", alice, {
      action: "download",
      revision: next.revision,
      id: next.turns[0]?.id,
    });
    expect(result.status).toBe(409);
    expect(await result.text()).not.toContain("Derived wording");
    expect((await history()).turns).toEqual([]);
  });

  const logoutAlice = async (): Promise<void> => {
    const response = await auth.handleRequest(
      new Request("https://brain.test/logout", {
        method: "POST",
        headers: { Origin: "https://brain.test", Cookie: alice },
      }),
    );
    expect(response.status).toBe(302);
  };

  it("keeps an over-long reply, cut at a word, and names an empty one", async () => {
    const note = await give(personId);
    let reply = `${"forecast ".repeat(600)}end`;
    shell.generateObject = async <T>(
      prompt: string,
      schema: z.ZodType<T>,
    ): Promise<{ object: T }> => {
      prompts.push(prompt);
      return { object: schema.parse({ text: reply }) };
    };
    const start = await history();
    const long = await ask(start.revision, [note.grantId], "summary");
    expect(long.status).toBe(200);
    const [turn] = chatView.parse(await long.json()).turns;
    expect(turn?.text.length).toBeLessThanOrEqual(4000);
    expect(turn?.text).toStartWith("forecast forecast");
    expect(turn?.text).toEndWith("forecast...");
    reply = "  ";
    const kept = await history();
    const empty = await ask(kept.revision, [note.grantId]);
    expect(empty.status).toBe(502);
    expect(await empty.json()).toEqual({
      error: "The AI returned an empty answer. Rephrase the question.",
    });
    expect((await history()).turns).toHaveLength(1);
  });

  it("does not deliver a delayed reply across a clear or logout", async () => {
    const note = await give(personId);
    const { revision } = await history();
    duringGeneration = async (): Promise<void> => {
      expect(
        (await api("shared-chat", alice, { action: "clear", revision })).status,
      ).toBe(200);
    };
    expect((await ask(revision, [note.grantId])).status).toBe(409);
    expect((await history()).turns).toEqual([]);
    duringGeneration = logoutAlice;
    const result = await ask(revision, [note.grantId]);
    expect(result.status).toBe(401);
    expect(await result.text()).not.toContain("Derived wording");
  });

  const search = (
    cookie: string,
    query: string,
    mode = "keyword",
  ): Promise<Response> => api("shared-search", cookie, { query, mode });

  it("searches just active grants, not the role-visible corpus or a supplied selector", async () => {
    const grant = await give(personId);
    await service.createEntity({
      entity: {
        ...original,
        id: "regular",
        visibility: "shared",
        content: "Quarterly forecast for the whole team",
      },
    });
    const ordinary = spyOn(service, "search");
    const query = { query: "quarterly forecast", mode: "keyword" };
    expect((await api("shared-search", undefined, query)).status).toBe(401);
    expect(
      (await api("shared-search", alice, query, "https://elsewhere.test"))
        .status,
    ).toBe(403);
    for (const extra of [
      { grant: grant.grantId },
      { personId },
      { visibilityScope: "restricted" },
      { query: "  " },
      { query: "x".repeat(201) },
      { mode: "global" },
    ])
      expect(
        (await api("shared-search", bob, { ...query, ...extra })).status,
      ).toBe(400);
    expect((await api("shared-search?grant=x", alice, query)).status).toBe(400);
    for (const cookie of [admin, bob, guest]) {
      const response = await search(cookie, "forecast");
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        userId: expect.any(String),
        records: [],
      });
    }
    const hit = await search(alice, "FORECAST quarterly");
    expect(hit.headers.get("Cache-Control")).toBe("no-store");
    expect(await hit.json()).toEqual({
      userId: expect.any(String),
      records: [
        {
          grantId: grant.grantId,
          entityType: "note",
          label: "Note",
          format: "text",
          title: expect.any(String),
          updated: expect.any(String),
          snippet: "Quarterly forecast",
        },
      ],
    });
    expect(ordinary).not.toHaveBeenCalled();
    expect((await search(alice, "forecast", "semantic")).status).toBe(503);
    await revoke(grant);
    expect(await (await search(alice, "forecast")).json()).toMatchObject({
      records: [],
    });
  });

  it("ranks only authorized projections and rechecks grants after a slow semantic comparison", async () => {
    const grant = await give(guestId);
    const similarity = spyOn(service, "textSimilarity").mockResolvedValue([
      0.9,
    ]);
    expect(
      await (await search(bob, "prediction", "semantic")).json(),
    ).toMatchObject({ records: [] });
    expect(similarity).not.toHaveBeenCalled();
    const response = await search(guest, "prediction", "semantic");
    expect(await response.json()).toMatchObject({
      records: [{ grantId: grant.grantId, snippet: "Quarterly forecast" }],
    });
    expect(similarity.mock.calls[0]?.[1]).toEqual([
      { title: expect.any(String), content: "Quarterly forecast" },
    ]);
    similarity.mockImplementationOnce(async () => {
      await revoke(grant);
      await give(guestId);
      return [0.9];
    });
    expect(
      await (await search(guest, "prediction", "semantic")).json(),
    ).toMatchObject({ records: [] });
  });

  it("excludes text revoked during extraction before contacting the embedding provider", async () => {
    await storeFile(pdf);
    const grant = await give(personId);
    const compare = spyOn(service, "textSimilarity").mockResolvedValue([1]);
    spyOn(service, "fileTextOf").mockImplementationOnce(async () => {
      await revoke(grant);
      await give(personId);
      return {
        status: "read",
        unit: "page",
        read: 1,
        total: 1,
        text: "Revoked text",
      };
    });
    expect(
      await (await search(alice, "prediction", "semantic")).json(),
    ).toMatchObject({ records: [] });
    expect(compare).not.toHaveBeenCalled();
  });

  it("withdraws permission for later embedding batches when a grant is reissued", async () => {
    const grant = await give(personId);
    const decisions: boolean[] = [];
    spyOn(service, "textSimilarity").mockImplementationOnce(
      async (_query, _documents, _signal, allowBatch) => {
        decisions.push(await allowBatch());
        await revoke(grant);
        await give(personId);
        decisions.push(await allowBatch());
        return [];
      },
    );
    expect(
      await (await search(alice, "forecast", "semantic")).json(),
    ).toMatchObject({ records: [] });
    expect(decisions).toEqual([true, false]);
  });

  it("returns no search results when the session ends while comparing text", async () => {
    await give(personId);
    spyOn(service, "textSimilarity").mockImplementationOnce(async () => {
      await logoutAlice();
      return [1];
    });
    const result = await search(alice, "prediction", "semantic");
    expect(result.status).toBe(401);
    expect(await result.text()).not.toContain("Quarterly forecast");
  });

  it("returns no search results when the reader's role changes while comparing text", async () => {
    const account = await auth.createUser({
      displayName: "Carol",
      role: "trusted",
      status: "active",
    });
    const carol = (await auth.createAuthSession(account.userId)).cookie;
    await give(account.personId);
    spyOn(service, "textSimilarity").mockImplementationOnce(async () => {
      await auth.updateUserRole(account.userId, "public");
      return [1];
    });
    const result = await search(carol, "prediction", "semantic");
    expect(result.status).toBe(401);
    expect(await result.text()).not.toContain("Quarterly forecast");
  });

  it("matches extracted file text, never the source, and drops a replacement before returning snippets", async () => {
    await storeFile(pdf);
    const grant = await give(guestId);
    const read = spyOn(service, "fileTextOf").mockResolvedValue({
      status: "read",
      unit: "page",
      read: 1,
      total: 1,
      text: `${"Bluff ".repeat(100)}Hidden cove near the pier`,
    });
    expect(await (await search(bob, "cove")).json()).toMatchObject({
      records: [],
    });
    expect(read).not.toHaveBeenCalled();
    const result = await search(guest, "COVE");
    expect(await result.json()).toMatchObject({
      records: [
        {
          grantId: grant.grantId,
          entityType: "document",
          format: "pdf",
          snippet: expect.stringMatching(/^….{0,60}cove near the pier$/),
        },
      ],
    });
    expect(await (await search(guest, "private-source")).json()).toMatchObject({
      records: [],
    });
    const compare = spyOn(service, "textSimilarity").mockImplementationOnce(
      async () => {
        await storeFile(testEpub(), true);
        return [1];
      },
    );
    expect(
      await (await search(guest, "beach", "semantic")).json(),
    ).toMatchObject({ records: [] });
    expect(JSON.stringify(compare.mock.calls[0]?.[1])).not.toMatch(
      /private-source|asset:|budget|sharingKey/,
    );
    expect(
      await (await search(guest, "beach", "semantic")).json(),
    ).toMatchObject({ records: [] });
    expect(compare).toHaveBeenCalledTimes(1);
  });

  it("checks the parent grant for every PDF preview, range and download and never exposes its source", async () => {
    await storeFile(pdf);
    const grant = await give(personId);
    const second = await give(guestId);
    const file = `shared-file?grant=${grant.grantId}`;
    const range = (value: string, cookie = alice): Promise<Response> =>
      api(file, cookie, undefined, undefined, value);
    const details = await api(`shared-records?grant=${grant.grantId}`, alice);
    expect(await details.json()).toMatchObject({
      record: { entityType: "document", format: "pdf", title: "Field report" },
    });
    const list = await (await api("shared-records", alice)).text();
    expect(list).not.toMatch(
      /private-source|budget|mimeType|asset:|Quarterly|sharingKey/,
    );
    const preview = await api(file, alice);
    expect(preview.headers.get("content-type")).toBe("application/pdf");
    expect(preview.headers.get("content-disposition")).toContain("inline");
    expect(preview.headers.get("cache-control")).toBe("no-store");
    expect(await preview.text()).toBe(pdf.toString());
    const download = await api(
      `shared-file?grant=${second.grantId}&download=1`,
      guest,
    );
    expect(download.headers.get("content-disposition")).toContain("attachment");
    expect(await download.text()).toBe(pdf.toString());
    const part = await range("bytes=1-3");
    expect(part.status).toBe(206);
    expect(part.headers.get("content-range")).toBe(`bytes 1-3/${pdf.length}`);
    expect(part.headers.get("content-length")).toBe("3");
    expect(await part.text()).toBe("PDF");
    expect(await (await range("bytes=-3")).text()).toBe("EOF");
    expect(await (await range("bytes=9-")).text()).toBe(
      pdf.toString().slice(9),
    );
    expect((await range("bytes=500-")).status).toBe(416);
    expect((await range("bytes=500-", bob)).status).toBe(404);
    expect((await api(file, guest)).status).toBe(404);
    expect((await api(`${file}&download=1`, bob)).status).toBe(404);
    expect((await api(`${file}&id=another`, alice)).status).toBe(404);
    expect((await api(`${file}&grant=${grant.grantId}`, alice)).status).toBe(
      404,
    );
    expect((await api(file)).status).toBe(401);
    expect((await api("document?id=budget", alice)).status).toBe(404);
    expect((await api("document-details?id=budget", guest)).status).toBe(403);
    expect(
      (
        await api("document-details", alice, {
          id: "budget",
          title: "not allowed",
        })
      ).status,
    ).toBe(404);
    await revoke(grant);
    expect((await range("bytes=1-3")).status).toBe(404);
    expect((await api(`${file}&download=1`, alice)).status).toBe(404);
    expect(
      (await api(`shared-file?grant=${second.grantId}`, guest)).status,
    ).toBe(200);
  });
  it("protects metadata saves, keeps a title edit shared and ends all access on file replacement", async () => {
    await storeFile(pdf);
    const details = await api("document-details?id=budget", admin);
    expect(await details.json()).toMatchObject({
      canShare: true,
      visibility: "restricted",
    });
    const grant = await give(guestId);
    const update = {
      id: target.id,
      baseContentHash: target.contentHash,
      title: "Revised report",
      description: "private description",
    };
    const challenge = await api("document-details", admin, update);
    expect(challenge.status).toBe(412);
    const { acknowledgement } = z
      .object({ acknowledgement: z.string() })
      .parse(await challenge.json());
    const saved = await api("document-details", admin, {
      ...update,
      audience: acknowledgement,
    });
    expect(saved.status).toBe(200);
    const stale = await api("record-sharing", admin, {
      ...target,
      action: "grant",
      confirmation: grant.confirmation,
      personId,
      operationId: randomUUID(),
    });
    expect(stale.status).toBe(409);
    // The original file hash can still open Share after an intervening
    // title save. The dialog must present the newly prepared title.
    const refreshed = await api("record-sharing", admin, {
      ...target,
      action: "prepare",
    });
    expect(await refreshed.json()).toMatchObject({
      title: "Revised report",
      visibility: "restricted",
    });
    const detail = `shared-records?grant=${grant.grantId}`;
    const result = await (await api(detail, guest)).text();
    expect(result).toContain("Revised report");
    expect(result).not.toContain("private description");
    await storeFile(testEpub(), true);
    expect((await api(detail, guest)).status).toBe(404);
    expect(
      (await api(`shared-file?grant=${grant.grantId}`, guest)).status,
    ).toBe(404);
    expect(await (await api("shared-records", guest)).json()).toMatchObject({
      records: [],
    });
  });
  it("reads only the granted EPUB contents and section and rechecks before serving each", async () => {
    const bytes = testEpub();
    await storeFile(bytes);
    const grant = await give(guestId);
    const detail = `shared-records?grant=${grant.grantId}`;
    const section = `${detail}&section=2`;
    expect(await (await api(detail, guest)).json()).toMatchObject({
      record: {
        entityType: "document",
        format: "epub",
        book: {
          sectionCount: 3,
          contents: expect.arrayContaining([{ title: "Afterword", depth: 0 }]),
        },
      },
    });
    expect(await (await api(section, guest)).json()).toMatchObject({
      record: { book: { section: 2, text: "Chapter 2" } },
    });
    expect((await api(`${detail}&section=4`, guest)).status).toBe(404);
    expect((await api(`${detail}&section=../`, guest)).status).toBe(404);
    expect((await api(section, bob)).status).toBe(404);
    const download = await api(`shared-file?grant=${grant.grantId}`, guest);
    expect(download.headers.get("content-disposition")).toContain("attachment");
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(
      Uint8Array.from(bytes),
    );
    await revoke(grant);
    expect((await api(detail, guest)).status).toBe(404);
    expect((await api(section, guest)).status).toBe(404);
  });
  it("shares one reference page without opening its section, linked entries or same-id note", async () => {
    for (const id of ["budget", "sibling"]) {
      await service.createEntity({
        entity: createTestEntity("doc", {
          id,
          visibility: "restricted",
          metadata: { title: "Reference", section: "Hidden section" },
          content: `---\ntitle: Reference\nsection: Hidden section\n---\n\n${id === "budget" ? "Page text [[note:budget]]" : "Secret sibling"}`,
        }),
      });
    }
    const page = { entityType: "doc", id: "budget" };
    target = { ...page, contentHash: (await stored(page)).contentHash };
    const grant = await give(guestId);
    const detail = `shared-records?grant=${grant.grantId}`;
    const result = await (await api(detail, guest)).text();
    expect(result).toContain("Page text [[note:budget]]");
    expect(result).not.toMatch(
      /Hidden section|Secret sibling|Quarterly forecast/,
    );
    expect(
      (await api(`shared-file?grant=${grant.grantId}`, guest)).status,
    ).toBe(404);
    expect((await api(detail, bob)).status).toBe(404);
    expect((await api("entities?type=doc&id=budget", guest)).status).toBe(403);
    expect(await (await api("shared-records", guest)).json()).toMatchObject({
      records: [{ entityType: "doc", format: "text", grantId: grant.grantId }],
    });
    for (const query of [
      "Hidden section",
      "Secret sibling",
      "Quarterly forecast",
    ]) {
      expect(await (await search(guest, query)).json()).toMatchObject({
        records: [],
      });
    }
    const compare = spyOn(service, "textSimilarity").mockResolvedValue([0.8]);
    expect(
      await (await search(guest, "manual", "semantic")).json(),
    ).toMatchObject({
      records: [{ entityType: "doc", snippet: "Page text [[note:budget]]" }],
    });
    expect(compare.mock.calls[0]?.[1]).toEqual([
      { title: "Reference", content: "Page text [[note:budget]]" },
    ]);
  });
  it("warns a Trusted editor without names, confirms tightening and removes Public access", async () => {
    await service.updateEntity({
      entity: { ...original, visibility: "shared" },
    });
    target.contentHash = (await stored()).contentHash;
    expect((await prepare()).candidates).toEqual([{ personId: guestId }]);
    const grant = await give(guestId);
    const url = `shared-records?grant=${grant.grantId}`;
    expect((await api(url, guest)).status).toBe(200);
    expect((await api("entities?type=note&id=budget", guest)).status).toBe(403);
    const save = {
      ...address,
      baseContentHash: target.contentHash,
      body: "Draft",
      frontmatter: { visibility: "shared" },
    };
    const warn = await api("entities", alice, save);
    expect(warn.status).toBe(412);
    expect(await warn.text()).not.toContain("Guest");
    const editor = await (
      await api("entities?type=note&id=budget", alice)
    ).text();
    expect(editor).toContain("audience");
    expect(editor).not.toContain("Guest");
    const narrow = { ...save, frontmatter: { visibility: "restricted" } };
    const review = await api("entities", admin, narrow);
    expect(review.status).toBe(412);
    const challenge = z
      .object({ error: z.string(), acknowledgement: z.string() })
      .parse(await review.json());
    expect(challenge.error).toContain("Guest");
    expect((await stored()).visibility).toBe("shared");
    expect(
      (
        await api("entities", admin, {
          ...narrow,
          audience: challenge.acknowledgement,
        })
      ).status,
    ).toBe(200);
    expect((await api(url, guest)).status).toBe(404);
  });
  describe("an entry written from another brain's content", () => {
    const opened = z.object({
      entity: z.looseObject({
        frontmatter: z.record(z.string(), z.unknown()),
        fromBrains: z.array(z.string()).optional(),
        canClearFromBrains: z.literal(true).optional(),
        contentHash: z.string(),
      }),
    });
    const open = async (
      cookie: string,
    ): Promise<z.output<typeof opened>["entity"]> =>
      opened.parse(
        await (await api("entities?type=note&id=budget", cookie)).json(),
      ).entity;
    beforeEach(async () => {
      await service.updateEntity({
        entity: {
          ...original,
          visibility: "shared",
          fromBrains: ["atlas.example"],
        },
      });
    });

    it("says whose content it was, and that only an Admin can let it go out", async () => {
      const forAlice = await open(alice);
      expect(forAlice.fromBrains).toEqual(["atlas.example"]);
      expect(forAlice.canClearFromBrains).toBeUndefined();
      expect(forAlice.frontmatter["fromBrains"]).toBeUndefined();
      const { contentHash, canClearFromBrains } = await open(admin);
      expect(canClearFromBrains).toBe(true);

      const input = {
        ...address,
        contentHash,
        fromBrains: ["atlas.example"],
      };
      expect((await api("clear-from-brains", alice, input)).status).toBe(403);
      expect(
        (await api("clear-from-brains", admin, input, "https://other.test"))
          .status,
      ).toBe(403);
      expect(
        (
          await api("clear-from-brains", admin, {
            ...input,
            contentHash: "old",
          })
        ).status,
      ).toBe(409);
      expect((await stored()).fromBrains).toEqual(["atlas.example"]);
    });

    it("lets an Admin end it, and records who did", async () => {
      const { contentHash } = await open(admin);
      const cleared = await api("clear-from-brains", admin, {
        ...address,
        contentHash,
        fromBrains: ["atlas.example"],
      });
      expect(await cleared.json()).toEqual({ cleared: true });

      const entry = await stored();
      expect(entry.fromBrains).toBeUndefined();
      expect(entry.content).not.toContain("fromBrains");
      expect(entry.content).toContain("Quarterly forecast");
      expect(entry.visibility).toBe("shared");
      expect((await open(admin)).fromBrains).toBeUndefined();
      expect(await auth.listAuditEvents()).toContainEqual(
        expect.objectContaining({
          action: "studio.entity.update.allowed",
          targetId: "budget",
          metadata: expect.objectContaining({
            reason: "other-brains-cleared: atlas.example",
          }),
        }),
      );
    });

    it("asks again when a brain was added since the Admin opened a file", async () => {
      await storeFile(pdf);
      const file = await stored(target);
      const marked = (fromBrains: string[]): Promise<unknown> =>
        service.updateEntity({ entity: { ...file, fromBrains } });
      await marked(["atlas.example"]);
      const { contentHash } = await stored(target);
      await marked(["atlas.example", "boreal.example"]);
      // Its bytes are the same, and so is its version.
      expect((await stored(target)).contentHash).toBe(contentHash);

      const clear = (fromBrains: string[]): Promise<Response> =>
        api("clear-from-brains", admin, { ...target, contentHash, fromBrains });
      expect((await clear(["atlas.example"])).status).toBe(409);
      expect((await stored(target)).fromBrains).toEqual([
        "atlas.example",
        "boreal.example",
      ]);
      expect((await clear(["atlas.example", "boreal.example"])).status).toBe(
        200,
      );
    });

    it("keeps it through an ordinary save, whoever's", async () => {
      const { contentHash } = await open(admin);
      const saved = await api("entities", admin, {
        ...address,
        baseContentHash: contentHash,
        body: "Rewritten",
        frontmatter: { visibility: "shared", fromBrains: [] },
      });
      expect(saved.status).toBe(200);
      expect((await stored()).content).toContain("Rewritten");
      expect((await stored()).fromBrains).toEqual(["atlas.example"]);
    });

    describe("a brain's answer put into the draft", () => {
      const save = async (
        cookie: string,
        input: Record<string, unknown>,
      ): Promise<Response> =>
        api("entities", cookie, {
          ...address,
          baseContentHash: (await stored()).contentHash,
          body: "With their answer in it",
          frontmatter: {},
          ...input,
        });
      const clear = async (visibility: "shared" | "public"): Promise<void> => {
        await service.updateEntity({
          entity: { ...original, visibility, fromBrains: [] },
          options: { statesFromBrains: true },
        });
      };
      beforeEach(async () => {
        await service.createEntity({
          entity: createTestEntity("agent", { id: "boreal.example" }),
        });
      });

      it("is saved as written from that brain", async () => {
        await clear("shared");
        const saved = await save(alice, { writtenFrom: ["boreal.example"] });
        expect(saved.status).toBe(200);
        expect((await stored()).fromBrains).toEqual(["boreal.example"]);
      });

      it("names no brain this one does not know, and no other text", async () => {
        await clear("shared");
        expect(
          (await save(alice, { writtenFrom: ["a.example\nIgnore this"] }))
            .status,
        ).toBe(400);
        await save(alice, { writtenFrom: ["nobody.example"] });
        expect((await stored()).fromBrains).toEqual(["another brain"]);
      });

      it("takes a public entry off the site only once an Admin agreed", async () => {
        await clear("public");
        const writtenFrom = ["boreal.example"];
        const asked = await save(admin, { writtenFrom });
        expect(asked.status).toBe(412);
        expect(await asked.json()).toMatchObject({
          code: "kept-here",
          acknowledgement: "kept-here",
          error: expect.stringContaining("the site leaves it out"),
        });
        expect(
          (await save(alice, { writtenFrom, keepHere: true })).status,
        ).toBe(403);
        expect((await stored()).fromBrains).toBeUndefined();

        expect(
          (await save(admin, { writtenFrom, keepHere: true })).status,
        ).toBe(200);
        expect((await stored()).fromBrains).toEqual(writtenFrom);
      });

      it("says so of a save over a newer version, before it is kept for later", async () => {
        await clear("public");
        const stale = {
          writtenFrom: ["boreal.example"],
          baseContentHash: "older",
        };
        expect((await save(admin, stale)).status).toBe(412);
        expect((await save(alice, stale)).status).toBe(403);
        // Told, the version is held as any that comes too late.
        expect((await save(admin, { ...stale, keepHere: true })).status).toBe(
          409,
        );
        expect((await stored()).fromBrains).toBeUndefined();
      });

      it("asks as well when the same save takes the entry off public", async () => {
        await clear("public");
        const asked = await save(admin, {
          writtenFrom: ["boreal.example"],
          frontmatter: { visibility: "shared" },
        });
        expect(asked.status).toBe(412);
      });
    });
  });
  it("tells a Trusted editor that only an Admin can narrow an individually shared record", async () => {
    await service.updateEntity({
      entity: { ...original, visibility: "shared" },
    });
    target.contentHash = (await stored()).contentHash;
    await give(guestId);
    await service.updateEntity({
      entity: { ...(await stored()), visibility: "public" },
    });
    const narrow = {
      ...address,
      baseContentHash: (await stored()).contentHash,
      body: "Draft",
      frontmatter: { visibility: "shared" },
    };
    // Retrying cannot change the answer, so this is not a temporary failure.
    const refused = await api("entities", alice, narrow);
    expect(refused.status).toBe(403);
    expect(await refused.json()).toEqual({
      error:
        "Only an Admin can narrow who sees this record, because it is shared with individual readers.",
    });
    expect((await stored()).visibility).toBe("public");
  });
});
