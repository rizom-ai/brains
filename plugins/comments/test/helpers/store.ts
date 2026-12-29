import type { CommentPerson } from "@brains/contracts";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import {
  BaseEntityAdapter,
  baseEntitySchema,
  type BaseEntity,
} from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { ThreadStore } from "../../src/lib/thread-store";
import { commentType } from "../comment-plugins";

const noteFrontmatter = z.object({ title: z.string() });

/** A plain text type to comment on: a title and a body. */
export class NoteAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor() {
    super({
      entityType: "note",
      purpose: "Comment test target",
      schema: baseEntitySchema,
      frontmatterSchema: noteFrontmatter,
    });
  }
  fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { content: markdown, metadata: this.parseFrontmatter(markdown) };
  }
}

export interface Brain {
  service: EntityService;
  store: ThreadStore;
  clock: { now: Date };
}

export const PASSAGE = "The lanterns go out at eleven, before the last ferry.";

export const doc = (body: string, title = "Lantern night"): string =>
  `---\ntitle: ${title}\n---\n\n${body}\n`;

export const BODY: string = [
  "Doors open at six. The choir begins on the quay at eight.",
  "",
  PASSAGE,
  "",
  "Volunteers meet at the boathouse to bring the boats in.",
].join("\n");

export const noor: CommentPerson = {
  userId: "user-noor",
  displayName: "Noor Reed",
  permissionLevel: "trusted",
};
export const tomas: CommentPerson = {
  userId: "user-tomas",
  displayName: "Tomas Lund",
  permissionLevel: "trusted",
};
export const admin: CommentPerson = {
  userId: "user-admin",
  displayName: "Mira Okafor",
  permissionLevel: "admin",
};
export const visitor: CommentPerson = {
  userId: "user-visitor",
  displayName: "A visitor",
  permissionLevel: "public",
};

/** A real entity store holding the comment type and a type to comment on. */
export async function openBrain(dir: string): Promise<Brain> {
  const logger = createSilentLogger();
  const dbConfig = { url: `file:${dir}/entities.db` };
  await migrateEntities(dbConfig, logger);
  const registry = EntityRegistry.createFresh(logger);
  const comment = commentType();
  registry.registerEntityType("comment", comment.schema, comment.adapter);
  registry.registerEntityType("note", baseEntitySchema, new NoteAdapter());
  const service = EntityService.createFresh({
    dbConfig,
    embeddingDbConfig: { url: `file:${dir}/embeddings.db` },
    entityRegistry: registry,
    logger,
    jobQueueService: createMockShell().getJobQueueService(),
    embeddingsEnabled: false,
    embeddingService: createRefusingEmbeddingService(),
  });
  const clock = { now: new Date("2026-12-24T14:02:00.000Z") };
  return {
    service,
    clock,
    store: new ThreadStore({
      reads: service,
      writes: service,
      now: () => clock.now,
    }),
  };
}

export async function seed(
  brain: Brain,
  id: string,
  content: string = doc(BODY),
  visibility: "public" | "shared" | "restricted" = "shared",
): Promise<BaseEntity> {
  await brain.service.createEntity({
    entity: {
      id,
      entityType: "note",
      content,
      visibility,
      metadata: { title: /^title: (.*)$/m.exec(content)?.[1] ?? "" },
    },
  });
  return stored(brain, id);
}

export async function stored(brain: Brain, id: string): Promise<BaseEntity> {
  const entity = await brain.service.getEntity({
    entityType: "note",
    id,
    visibilityScope: "restricted",
    source: true,
  });
  if (!entity) throw new Error(`No note ${id}`);
  return entity;
}

/** Write a note's text anew, as an editor does. */
export async function rewrite(
  brain: Brain,
  id: string,
  content: string,
  visibility?: "public" | "shared" | "restricted",
): Promise<BaseEntity> {
  const entity = await stored(brain, id);
  await brain.service.updateEntity({
    entity: {
      ...entity,
      content,
      visibility: visibility ?? entity.visibility,
    },
    options: { contentForm: "document" },
  });
  return stored(brain, id);
}

/** Why a promise was rejected, or an empty string when it was not. */
export async function rejection(promise: Promise<unknown>): Promise<string> {
  return promise.then(
    () => "",
    (error: unknown) => getErrorMessage(error),
  );
}
