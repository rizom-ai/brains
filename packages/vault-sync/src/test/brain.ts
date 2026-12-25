import { spyOn } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import commentsPackage from "@brains/comments";
import conflictPackage from "@brains/conflict";
import {
  commentProposeContract,
  type CommentProposal,
} from "@brains/contracts";
import {
  EntityRegistry,
  EntityService,
  type BaseEntity,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import documentPackage from "@brains/document-plugin";
import imagePackage from "@brains/image-plugin";
import notePackage from "@brains/note";
import {
  defineEntity,
  defineEntityPackage,
  instantiatePluginPackageDefinition,
  type Plugin,
  type PluginPackageDefinition,
} from "@brains/plugins";
import {
  createMockAuthBackend,
  createMockMessageBus,
  createMockShell,
  isDeclaredEntityType,
  registerAll,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import webdavPackage from "@brains/webdav";
import { z } from "@brains/utils/zod";
import type { HttpFetch } from "..";

/**
 * The shared-copy type as agent-discovery declares it: copies of other
 * brains' entries, which nobody edits by hand.
 */
const sharedCopies = defineEntityPackage({
  id: "shared-copies",
  entities: [
    defineEntity({
      type: "shared-copy",
      purpose: "A read-only copy of another brain's entry.",
      metadata: z.looseObject({ title: z.string(), address: z.string() }),
      config: {
        contentRepo: false,
        actionPolicy: {
          create: "never",
          update: "never",
          delete: "never",
          extract: "never",
          publish: "never",
        },
      },
    }),
  ],
});

/** The app passwords the test brain knows. */
export const PASSWORD = "write-password";
export const READ_ONLY_PASSWORD = "read-password";
export const USERNAME = "dav-test";
/** A second person of the brain, with the same passwords. */
export const COLLEAGUE_USERNAME = "dav-colleague";

export interface TestBrain {
  service: EntityService;
  /** Requests to the brain's drive, answered in process. */
  fetch: HttpFetch;
  /** Every request the drive answered, as `METHOD path`. */
  requests: string[];
  /** When false, the brain cannot be reached. */
  online: boolean;
  get(type: string, id: string): Promise<BaseEntity | null>;
  /** Write an entry as Studio or chat would: a change made in the brain. */
  write(type: string, id: string, content: string): Promise<void>;
  remove(type: string, id: string): Promise<void>;
  /**
   * Take a copy of another brain's entry, as agent-discovery takes one:
   * shared with this brain, read-only, at its address. `withdrawn` when its
   * owner stopped sharing it.
   */
  takeCopy(
    address: string,
    content: string,
    state?: "active" | "withdrawn",
  ): Promise<void>;
  conflicts(): Promise<BaseEntity[]>;
  /** Suggest a comment, as the brain does from what people said somewhere. */
  propose(proposal: CommentProposal): Promise<void>;
  close(): Promise<void>;
}

function plugins(
  definition: PluginPackageDefinition,
  name: string,
  pluginId: string,
  only?: (plugin: Plugin) => boolean,
): Plugin[] {
  return instantiatePluginPackageDefinition(
    definition,
    {},
    { name, version: "0.0.0-test" },
    { pluginId },
  ).filter((plugin) => only?.(plugin) ?? true);
}

/**
 * A brain as the plugin meets it: the real note, image, conflict and
 * comments packages and the real drive, wired by the shell over an entity
 * store on disk. Requests reach the drive's routes in process.
 */
export async function openBrain(): Promise<TestBrain> {
  const directory = mkdtempSync(join(tmpdir(), "obsidian-plugin-brain-"));
  const logger = createSilentLogger();
  const dbConfig = { url: `file:${directory}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const registry = EntityRegistry.createFresh(logger);
  // One bus for the store and the shell, so the drive hears every change.
  const messageBus = createMockMessageBus();
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${directory}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    messageBus,
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  const shell = createMockShell({
    entityService: service,
    dataDir: directory,
    messageBus,
  });
  spyOn(shell, "getEntityRegistry").mockReturnValue(registry);
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      recordAuditEvent: async (event) => ({
        ...event,
        id: `audit-${event.action}`,
        createdAt: 0,
      }),
      resolveAppPassword: async (request) => {
        const header = request.headers.get("authorization") ?? "";
        const [user, password] = atob(header.replace(/^Basic /, "")).split(":");
        if (user !== USERNAME && user !== COLLEAGUE_USERNAME) return undefined;
        if (password !== PASSWORD && password !== READ_ONLY_PASSWORD) {
          return undefined;
        }
        const colleague = user === COLLEAGUE_USERNAME;
        return {
          principal: {
            userId: colleague ? "usr_colleague" : "usr_writer",
            personId: colleague ? "prsn_colleague" : "prsn_writer",
            displayName: colleague ? "Colleague" : "Writer",
            role: "admin",
            status: "active",
            permissionLevel: "admin",
            isAnchor: false,
          },
          access: password === PASSWORD ? "write" : "read",
          appPasswordId: colleague ? "pw_colleague" : "pw_obsidian",
        };
      },
    }),
  );

  const installed = [
    ...plugins(notePackage, "@brains/note", "note", isDeclaredEntityType),
    ...plugins(
      imagePackage,
      "@brains/image-plugin",
      "image",
      isDeclaredEntityType,
    ),
    ...plugins(
      documentPackage,
      "@brains/document-plugin",
      "document",
      isDeclaredEntityType,
    ),
    ...plugins(conflictPackage, "@brains/conflict", "conflicts"),
    ...plugins(commentsPackage, "@brains/comments", "comments"),
    ...plugins(sharedCopies, "@brains/agent-discovery", "shared-copies"),
    ...plugins(webdavPackage, "@brains/webdav", "webdav"),
  ];
  await registerAll(shell, installed);
  await service.initialize();
  for (const plugin of installed) await plugin.finalizeRegistration?.();
  const routes = installed.flatMap((plugin) => plugin.getWebRoutes?.() ?? []);

  const brain: TestBrain = {
    service,
    requests: [],
    online: true,
    fetch: async (request) => {
      if (!brain.online) throw new Error("connect ECONNREFUSED");
      const route = routes.find(
        (candidate) => candidate.method === request.method,
      );
      if (!route) throw new Error(`The drive has no ${request.method} route`);
      brain.requests.push(
        `${request.method} ${decodeURIComponent(new URL(request.url).pathname)}`,
      );
      // A crash inside the brain is a 500, as a real server answers it.
      const response = await Promise.resolve(
        route.handler(
          new Request(request.url, {
            method: request.method,
            headers: request.headers,
            ...(request.body !== undefined && {
              body: new Uint8Array(request.body),
            }),
          }),
        ),
      ).catch((error: unknown) => new Response(String(error), { status: 500 }));
      return {
        status: response.status,
        headers: Object.fromEntries(
          [...response.headers.entries()].map(([name, value]) => [
            name.toLowerCase(),
            value,
          ]),
        ),
        body: new Uint8Array(await response.arrayBuffer()),
      };
    },
    // The stored text, as the drive serves it: image references unresolved.
    get: (type, id) =>
      service.getEntityRaw({
        entityType: type,
        id,
        visibilityScope: "restricted",
      }),
    write: async (type, id, content) => {
      const current = await brain.get(type, id);
      if (current) {
        await service.updateEntity({ entity: { ...current, content } });
      } else {
        await service.createEntity({
          entity: { id, entityType: type, content, metadata: {} },
        });
      }
    },
    remove: async (type, id) => {
      await service.deleteEntity({ entityType: type, id });
    },
    takeCopy: async (address, content, state = "active") => {
      const id = address.slice(1).replace(/[./:]+/g, "-");
      // As agent-discovery keeps one: the owner's header apart, its body as the content.
      const [, header, body = content] =
        /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(content) ?? [];
      const metadata = {
        title: id,
        address,
        ...(header !== undefined && { sourceHeader: header }),
        sourceState: state,
        sourceContentHash: "hash",
        receivedAt: "2026-12-01T00:00:00.000Z",
        sourceSignedAt: "2026-12-01T00:00:00.000Z",
        sourceKeyId: "k1",
        sourceSignature: "c2lnbmVk",
      };
      const current = await brain.get("shared-copy", id);
      if (current) {
        await service.updateEntity({
          entity: { ...current, content: body, metadata },
        });
      } else {
        await service.createEntity({
          entity: {
            id,
            entityType: "shared-copy",
            content: body,
            metadata,
            visibility: "shared",
          },
        });
      }
    },
    conflicts: () =>
      service.listEntities({
        entityType: "conflict",
        options: { filter: { visibilityScope: "restricted" } },
      }),
    propose: async (proposal) => {
      await messageBus.send({
        type: commentProposeContract.name,
        payload: proposal,
        sender: "conversation-memory",
      });
    },
    close: async () => {
      service.close();
      await removeFolder(directory, 20);
    },
  };
  return brain;
}

/**
 * Remove a test brain's folder. Windows holds its database a moment after it
 * closes, so a busy folder is tried again; one still held after that is left
 * on Windows, in its temporary folder, and fails anywhere else.
 */
async function removeFolder(directory: string, tries: number): Promise<void> {
  try {
    rmSync(directory, { recursive: true, force: true });
  } catch (error) {
    const busy =
      error instanceof Error && "code" in error && error.code === "EBUSY";
    if (!busy) throw error;
    if (tries > 1) {
      await Bun.sleep(100);
      return removeFolder(directory, tries - 1);
    }
    if (process.platform !== "win32") throw error;
  }
}
