import { permissionToVisibilityScope } from "@brains/sdk/internal/interface-runtime";
import {
  internalFullScope,
  assertStudioWorkspaceAdmin,
} from "@brains/sdk/internal/service-runtime";
import { mailItemAdapter } from "./entity/adapters/mail-item-adapter";
import {
  mailItemSchema,
  type MailItemEntity,
  type MailStatus,
} from "./entity/schemas/mail-item";
import {
  mailTriageFilterSchema,
  mailTriageListItemSchema,
  mailTriageListResultSchema,
  mailTriageStatusActionResultSchema,
  mailTriageStatusActionSchema,
  type MailTriageFilter,
  type MailTriageFilterInput,
  type MailTriageListItem,
  type MailTriageListResult,
  type MailTriageStatusActionResult,
} from "./schemas/operator";
import { definedFields } from "@brains/utils/strip-undefined";
import { writeOnCurrent } from "@brains/utils/write-on-current";
import type { EmailContext } from "./lib/email-context";

const INBOX_ITEM_LIMIT = 100;

type OperatorContext = Pick<EmailContext, "entityService" | "permissions">;

interface OperatorActor {
  userPermissionLevel?: "admin" | "trusted" | "public" | undefined;
}

export class MailTriageOperatorService {
  private readonly context: OperatorContext;

  constructor(context: OperatorContext) {
    this.context = context;
  }

  async list(input: MailTriageFilterInput): Promise<MailTriageListResult> {
    const filters = mailTriageFilterSchema.parse(input);
    const metadata = metadataFilter(filters);
    const [entities, total] = await Promise.all([
      this.context.entityService.listEntities(
        {
          entityType: "mail-item",
          options: {
            limit: filters.limit,
            sortFields: [{ field: "receivedAt", direction: "desc" }],
            filter: {
              metadata,
              visibilityScope: internalFullScope(
                "mail triage list is admin-only",
              ),
            },
          },
        },
        mailItemSchema,
      ),
      this.context.entityService.countEntities({
        entityType: "mail-item",
        options: {
          filter: {
            metadata,
            visibilityScope: internalFullScope(
              "mail triage count is admin-only",
            ),
          },
        },
      }),
    ]);

    return mailTriageListResultSchema.parse({
      items: entities
        .map(toListItem)
        .sort(compareMailItems)
        .slice(0, filters.limit),
      total,
    });
  }

  async listInboxItems(): Promise<MailTriageListItem[]> {
    return (await this.list({ status: "new", limit: INBOX_ITEM_LIMIT })).items;
  }

  async getSourceRef(id: string, actor: OperatorActor): Promise<string> {
    assertMailTriageAdmin(actor);
    const entity = await this.context.entityService.getEntity(
      {
        entityType: "mail-item",
        id,
        visibilityScope: permissionToVisibilityScope(
          actor.userPermissionLevel ?? "public",
        ),
      },
      mailItemSchema,
    );
    if (!entity) throw new Error("Mail item not found");
    const parsedEntity = mailItemSchema.parse(entity);
    return mailItemAdapter.parseMailItemContent(parsedEntity.content)
      .frontmatter.source.ref;
  }

  async act(
    input: unknown,
    actor: OperatorActor,
  ): Promise<MailTriageStatusActionResult> {
    assertMailTriageAdmin(actor);
    const action = mailTriageStatusActionSchema.parse(input);
    this.context.permissions.assertEntityActionAllowed(
      "mail-item",
      "update",
      actor,
    );
    const status = statusForAction(action.type);
    const outcome = await writeOnCurrent<MailItemEntity>({
      read: () =>
        this.context.entityService.getEntity(
          {
            entityType: "mail-item",
            id: action.id,
            visibilityScope: permissionToVisibilityScope(
              actor.userPermissionLevel ?? "public",
            ),
          },
          mailItemSchema,
        ),
      change: (entity) => {
        const { frontmatter, summary } = mailItemAdapter.parseMailItemContent(
          entity.content,
        );
        assertStatusTransition(frontmatter.status, status);
        if (frontmatter.status === status) return undefined;
        return {
          ...entity,
          content: mailItemAdapter.createMailItemContent(
            { ...frontmatter, status },
            summary,
          ),
          metadata: { ...entity.metadata, status },
        };
      },
      write: (entity, expectedContentHash) =>
        this.context.entityService.updateEntity({
          entity,
          options: { expectedContentHash, carriesNoReadContent: true },
        }),
    });
    if (outcome === "gone") throw new Error("Mail item not found");

    return mailTriageStatusActionResultSchema.parse({ id: action.id, status });
  }
}

export function assertMailTriageAdmin(actor: OperatorActor): void {
  assertStudioWorkspaceAdmin(actor, "Email triage");
}

function metadataFilter(filters: MailTriageFilter): Record<string, unknown> {
  return {
    bulk: filters.bulk,
    automated: filters.automated,
    ...definedFields({
      category: filters.category,
      priority: filters.priority,
      status: filters.status,
    }),
    ...(filters.needsReply !== undefined
      ? { needsReply: filters.needsReply }
      : {}),
  };
}

function toListItem(rawEntity: MailItemEntity): MailTriageListItem {
  const entity = mailItemSchema.parse(rawEntity);
  const { frontmatter, summary } = mailItemAdapter.parseMailItemContent(
    entity.content,
  );
  return mailTriageListItemSchema.parse({
    id: entity.id,
    title: frontmatter.title,
    category: frontmatter.category,
    priority: frontmatter.priority,
    status: frontmatter.status,
    needsReply: frontmatter.needsReply,
    receivedAt: frontmatter.receivedAt,
    summary,
    ...(frontmatter.senderLabel
      ? { senderLabel: frontmatter.senderLabel }
      : {}),
    ...(frontmatter.source.personId
      ? { personId: frontmatter.source.personId }
      : {}),
    ...(frontmatter.source.threadOrdinal !== undefined
      ? { threadOrdinal: frontmatter.source.threadOrdinal }
      : {}),
    ...(frontmatter.organization
      ? { organization: frontmatter.organization }
      : {}),
    requestedActions: frontmatter.requestedActions,
  });
}

function compareMailItems(
  left: MailTriageListItem,
  right: MailTriageListItem,
): number {
  return (
    right.receivedAt.localeCompare(left.receivedAt) ||
    left.id.localeCompare(right.id)
  );
}

function assertStatusTransition(from: MailStatus, to: MailStatus): void {
  const allowed: Record<MailStatus, MailStatus[]> = {
    new: ["reviewed", "handled", "archived"],
    reviewed: ["handled", "archived"],
    handled: ["archived"],
    archived: [],
  };
  if (from !== to && !allowed[from].includes(to)) {
    throw new Error("Invalid mail item status transition");
  }
}

function statusForAction(
  type: "mark-reviewed" | "mark-handled" | "archive",
): MailStatus {
  switch (type) {
    case "mark-reviewed":
      return "reviewed";
    case "mark-handled":
      return "handled";
    case "archive":
      return "archived";
  }
}
