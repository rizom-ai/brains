import { writeOnCurrent } from "@brains/utils/write-on-current";
import {
  internalFullScope,
  type ClassRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import type { EmailEntityService } from "./lib/email-context";
import { KeyedSerialQueue, SerialQueue } from "@brains/utils/serial-queue";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import { mailItemAdapter } from "./entity/adapters/mail-item-adapter";
import {
  mailItemSchema,
  type MailItemEntity,
} from "./entity/schemas/mail-item";
import {
  withMailThreadOrdinal,
  type MailItemProjection,
} from "./lib/mail-item-projection";

const THREAD_ORDINAL_STATE_KEY = "state";
const DEFAULT_MIGRATION_PAGE_SIZE = 100;

type ThreadOrdinalStateSchema = z.ZodDiscriminatedUnion<
  [
    z.ZodObject<{ kind: z.ZodLiteral<"building"> }, z.core.$strict>,
    z.ZodObject<{ kind: z.ZodLiteral<"ready"> }, z.core.$strict>,
  ]
>;

export const threadOrdinalStateSchema: ThreadOrdinalStateSchema =
  z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("building") }),
    z.strictObject({ kind: z.literal("ready") }),
  ]);

export type ThreadOrdinalState = z.output<typeof threadOrdinalStateSchema>;

/** The index of thread positions: built once, by the serving process. */
const threadOrdinalMachine: StateMachine<
  "absent" | ThreadOrdinalState["kind"],
  "build" | "finish"
> = defineStateMachine({
  name: "thread ordinal index",
  initial: ["absent"],
  states: ["absent", "building", "ready"],
  steps: {
    /** One that stopped halfway is built again from its start. */
    build: { from: ["absent", "building"], to: "building" },
    finish: { from: ["building"], to: "ready" },
  },
});

interface MailThreadOrdinalCoordinatorOptions {
  entityService: EmailEntityService;
  state: ClassRuntimeStateStore<ThreadOrdinalState>;
  pageSize?: number | undefined;
}

type ProjectionWriter = (projection: MailItemProjection) => Promise<void>;

/** Coordinates migration and ingress over the indexed mail thread position. */
export class MailThreadOrdinalCoordinator {
  private readonly entityService: EmailEntityService;
  private readonly state: ClassRuntimeStateStore<ThreadOrdinalState>;
  private readonly pageSize: number;
  private readonly ingressGate = new SharedExclusiveGate();
  private readonly threadQueues = new KeyedSerialQueue();
  private initialization: Promise<void> | undefined;

  constructor(options: MailThreadOrdinalCoordinatorOptions) {
    this.entityService = options.entityService;
    this.state = options.state;
    this.pageSize = z
      .number()
      .int()
      .min(1)
      .max(1_000)
      .parse(options.pageSize ?? DEFAULT_MIGRATION_PAGE_SIZE);
  }

  initialize(): Promise<void> {
    if (!this.initialization) {
      const attempt = this.initializeOnce();
      this.initialization = attempt.catch((error: unknown) => {
        this.initialization = undefined;
        throw error;
      });
    }
    return this.initialization;
  }

  async isReady(): Promise<boolean> {
    return (await this.indexState()) === "ready";
  }

  private async indexState(): Promise<"absent" | ThreadOrdinalState["kind"]> {
    return (await this.state.get(THREAD_ORDINAL_STATE_KEY))?.kind ?? "absent";
  }

  private async moveIndex(step: "build" | "finish"): Promise<void> {
    const kind = threadOrdinalMachine.take(await this.indexState(), step);
    if (kind !== "absent")
      await this.state.set(THREAD_ORDINAL_STATE_KEY, { kind });
  }

  async persist(
    projection: MailItemProjection,
    writer: ProjectionWriter,
  ): Promise<void> {
    await this.ingressGate.withShared(async () => {
      if (await this.exists(projection.id)) return;
      const threadKey = projection.metadata.threadKey;
      if (!threadKey || !(await this.isReady())) {
        await writer(projection);
        return;
      }

      await this.threadQueues.run(threadKey, async () => {
        if (await this.exists(projection.id)) return;
        const ordinal = await this.nextOrdinal(threadKey);
        await writer(withMailThreadOrdinal(projection, ordinal));
      });
    });
  }

  private async initializeOnce(): Promise<void> {
    if (await this.isReady()) return;
    await this.moveIndex("build");
    const initialCount = await this.entityService.countEntities({
      entityType: "mail-item",
      options: {
        filter: {
          visibilityScope: internalFullScope("mail thread ordinal reindex"),
        },
      },
    });
    await this.reindex(initialCount);
    await this.ingressGate.withExclusive(async () => {
      const finalCount = await this.entityService.countEntities({
        entityType: "mail-item",
        options: {
          filter: {
            visibilityScope: internalFullScope("mail thread ordinal reindex"),
          },
        },
      });
      await this.reindex(finalCount);
      await this.moveIndex("finish");
    });
  }

  private async reindex(total: number): Promise<void> {
    const nextByThread = new Map<string, number>();
    let offset = 0;
    while (offset < total) {
      const entities = await this.entityService.listEntities(
        {
          entityType: "mail-item",
          options: {
            limit: Math.min(this.pageSize, total - offset),
            offset,
            sortFields: [{ field: "receivedAt", direction: "asc" }],
            filter: {
              visibilityScope: internalFullScope("mail thread ordinal reindex"),
            },
          },
        },
        mailItemSchema,
      );
      if (entities.length === 0) break;
      for (const rawEntity of entities) {
        const entity = mailItemSchema.parse(rawEntity);
        const { frontmatter } = mailItemAdapter.parseMailItemContent(
          entity.content,
        );
        const threadKey = frontmatter.source.threadKey;
        if (!threadKey) continue;
        const ordinal = (nextByThread.get(threadKey) ?? 0) + 1;
        nextByThread.set(threadKey, ordinal);
        await this.updateOrdinal(entity, ordinal);
      }
      offset += entities.length;
    }
  }

  private async updateOrdinal(
    entity: MailItemEntity,
    ordinal: number,
  ): Promise<void> {
    // The ordinal comes from the order mail was received in, not from the
    // item's text: over a version that changed meanwhile it is set again.
    await writeOnCurrent({
      from: entity,
      read: async () => {
        const current = await this.entityService.getEntity({
          entityType: entity.entityType,
          id: entity.id,
          visibilityScope: entity.visibility,
        });
        return current ? mailItemSchema.parse(current) : null;
      },
      change: (current) => withThreadOrdinal(current, ordinal),
      write: (changed, expectedContentHash) =>
        this.entityService.updateEntity({
          entity: changed,
          options: { expectedContentHash, carriesNoReadContent: true },
        }),
    });
  }

  private async nextOrdinal(threadKey: string): Promise<number> {
    const [latest] = await this.entityService.listEntities(
      {
        entityType: "mail-item",
        options: {
          limit: 1,
          sortFields: [{ field: "threadOrdinal", direction: "desc" }],
          filter: {
            metadata: { threadKey },
            visibilityScope: internalFullScope(
              "mail thread ordinal allocation",
            ),
          },
        },
      },
      mailItemSchema,
    );
    return (latest?.metadata.threadOrdinal ?? 0) + 1;
  }

  private async exists(id: string): Promise<boolean> {
    return (
      (await this.entityService.getEntity({
        entityType: "mail-item",
        id,
        visibilityScope: internalFullScope("mail ingestion dedupe check"),
      })) !== null
    );
  }
}

class SharedExclusiveGate {
  private readonly exclusiveQueue = new SerialQueue();
  private activeShared = 0;
  private exclusive = false;
  private reopen: Promise<void> = Promise.resolve();
  private resolveReopen: (() => void) | undefined;
  private drain: Promise<void> | undefined;
  private resolveDrain: (() => void) | undefined;

  async withShared<T>(operation: () => Promise<T>): Promise<T> {
    while (this.exclusive) await this.reopen;
    this.activeShared += 1;
    try {
      return await operation();
    } finally {
      this.activeShared -= 1;
      if (this.activeShared === 0) this.resolveDrain?.();
    }
  }

  withExclusive<T>(operation: () => Promise<T>): Promise<T> {
    return this.exclusiveQueue.run(async () => {
      this.exclusive = true;
      this.reopen = new Promise<void>((resolve) => {
        this.resolveReopen = resolve;
      });
      if (this.activeShared > 0) {
        this.drain = new Promise<void>((resolve) => {
          this.resolveDrain = resolve;
        });
        await this.drain;
      }
      try {
        return await operation();
      } finally {
        this.exclusive = false;
        this.resolveDrain = undefined;
        this.drain = undefined;
        this.resolveReopen?.();
        this.resolveReopen = undefined;
      }
    });
  }
}

/** The mail item with its place in its thread set, or nothing to change. */
function withThreadOrdinal(
  entity: MailItemEntity,
  ordinal: number,
): MailItemEntity | undefined {
  const parsed = mailItemAdapter.parseMailItemContent(entity.content);
  const threadKey = parsed.frontmatter.source.threadKey;
  if (!threadKey) return undefined;
  if (
    parsed.frontmatter.source.threadOrdinal === ordinal &&
    entity.metadata.threadKey === threadKey &&
    entity.metadata.threadOrdinal === ordinal
  ) {
    return undefined;
  }
  const content = mailItemAdapter.createMailItemContent(
    {
      ...parsed.frontmatter,
      source: { ...parsed.frontmatter.source, threadOrdinal: ordinal },
    },
    parsed.summary,
  );
  const metadata = mailItemAdapter.fromMarkdown(content).metadata;
  if (!metadata) throw new Error("Mail item metadata could not be derived");
  return { ...entity, content, metadata };
}
