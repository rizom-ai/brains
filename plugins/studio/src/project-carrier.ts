import {
  generateMarkdownWithFrontmatter,
  type BaseEntity,
} from "@brains/sdk/internal/entity-runtime";
import {
  internalFullScope,
  permissionToVisibilityScope,
  type ContentVisibility,
  type InboxActor,
  type InboxItem,
  type InboxSource,
} from "@brains/sdk/internal/service-runtime";
import { truncateText } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import { splitEntityContent } from "./editor-content";
import { readEditorEntity } from "./editor-entity-read";
import { PROJECT_CARRIER_FIELDS, projectFields } from "./entity/project";
import type { StudioContext } from "./studio-context";

const PROJECT = "project";

/**
 * The one way a project's carrier changes. A team member asks, withdraws
 * the request, or lets go of a project they carry; an admin assigns,
 * approves or declines.
 */
export const projectCarrierChangeSchema: z.ZodObject<{
  id: z.ZodString;
  action: z.ZodEnum<{
    ask: "ask";
    withdraw: "withdraw";
    release: "release";
    assign: "assign";
    approve: "approve";
    decline: "decline";
  }>;
  member: z.ZodOptional<z.ZodString>;
}> = z.strictObject({
  id: z.string().min(1).max(300),
  action: z.enum([
    "ask",
    "withdraw",
    "release",
    "assign",
    "approve",
    "decline",
  ]),
  /** Whom an admin assigns; the admin when left out. */
  member: z
    .string()
    .regex(/^user:.+$/)
    .optional(),
});

export type ProjectCarrierChange = z.infer<typeof projectCarrierChangeSchema>;

/** Who changes a carrier: an account, or an admin acting from the Inbox. */
export interface ProjectCarrierActor {
  /** The account's key, `user:<id>`; none for an Inbox decision. */
  member?: string | undefined;
  admin: boolean;
  visibilityScope: ContentVisibility;
  /** Entity write options that attribute the change. */
  options?: Record<string, unknown>;
}

export type ProjectCarrierOutcome =
  { ok: true } | { ok: false; status: 400 | 403 | 404 | 409; error: string };

const refuse = (
  status: 400 | 403 | 404 | 409,
  error: string,
): ProjectCarrierOutcome => ({ ok: false, status, error });

interface Held {
  carrier: string | undefined;
  asked: string | undefined;
  archived: boolean;
}

function heldBy(fields: Record<string, unknown>): Held | undefined {
  const parsed = projectFields.safeParse(fields);
  if (!parsed.success) return undefined;
  const carrier = parsed.data.carrier?.[0];
  return {
    carrier,
    // A request on a project someone carries is no longer one.
    asked: carrier ? undefined : parsed.data.carrierRequest?.[0],
    archived: parsed.data.phase === "archived",
  };
}

async function assignable(
  context: StudioContext,
  member: string,
): Promise<boolean> {
  return (await context.assignableMembers()).some(
    ({ id }) => `user:${id}` === member,
  );
}

/** What a change leaves on the brief, or why it is refused. */
async function decide(
  context: StudioContext,
  actor: ProjectCarrierActor,
  change: ProjectCarrierChange,
  held: Held,
): Promise<ProjectCarrierOutcome | { carrier?: string; asked?: string }> {
  const adminOnly = refuse(403, "Only an admin decides who carries a project.");
  const closed = refuse(409, "An archived project has no carrier.");
  switch (change.action) {
    case "ask": {
      if (!actor.member || !(await assignable(context, actor.member)))
        return refuse(403, "Only a team member can ask to carry a project.");
      if (held.archived) return closed;
      if (held.carrier) return refuse(409, "Someone carries this project.");
      if (held.asked)
        return refuse(409, "Someone already asked to carry this project.");
      return { asked: actor.member };
    }
    case "withdraw":
      return held.asked && held.asked === actor.member
        ? {}
        : refuse(409, "You have no open request for this project.");
    case "release":
      if (!held.carrier) return refuse(409, "Nobody carries this project.");
      return actor.admin || held.carrier === actor.member
        ? {}
        : refuse(403, "Only its carrier or an admin releases a project.");
    case "assign": {
      if (!actor.admin) return adminOnly;
      const member = change.member ?? actor.member;
      if (!member || !(await assignable(context, member)))
        return refuse(400, "Choose an assignable member.");
      return held.archived ? closed : { carrier: member };
    }
    case "approve":
      if (!actor.admin) return adminOnly;
      if (held.archived) return closed;
      if (!held.asked) return refuse(409, "This request was already handled.");
      return (await assignable(context, held.asked))
        ? { carrier: held.asked }
        : refuse(
            409,
            "The person who asked is no longer an active team member. Decline the request.",
          );
    case "decline":
      if (!actor.admin) return adminOnly;
      return held.asked ? {} : refuse(409, "This request was already handled.");
  }
}

/** Change who carries a project, on the version read and no other. */
export async function changeProjectCarrier(
  context: StudioContext,
  actor: ProjectCarrierActor,
  change: ProjectCarrierChange,
): Promise<ProjectCarrierOutcome> {
  const existing = await readEditorEntity(context, {
    entityType: PROJECT,
    id: change.id,
    visibilityScope: actor.visibilityScope,
  });
  if (!existing) return refuse(404, "Project not found.");
  const source = splitEntityContent(PROJECT, existing.content, context);
  const held = heldBy(source.frontmatter);
  if (!held) return refuse(409, "This brief cannot be read. Repair it first.");
  const next = await decide(context, actor, change, held);
  if ("ok" in next) return next;
  const {
    carrier: _carrier,
    carrierRequest: _asked,
    ...rest
  } = source.frontmatter;
  const content = generateMarkdownWithFrontmatter(source.body, {
    ...rest,
    ...(next.carrier ? { carrier: [next.carrier] } : {}),
    ...(next.asked ? { carrierRequest: [next.asked] } : {}),
  });
  const parsed = context.entityService.deserializeEntity(content, PROJECT);
  const entity: BaseEntity = {
    ...existing,
    ...parsed,
    id: existing.id,
    entityType: existing.entityType,
    visibility: existing.visibility,
    content,
    metadata: parsed.metadata ?? existing.metadata,
  };
  const result = await context.entityService.updateEntity({
    entity,
    options: {
      ...actor.options,
      expectedContentHash: existing.contentHash,
      contentForm: "document",
      carriesNoReadContent: true,
      // Decided above: no other write of a brief sets who carries it.
      guardedFields: PROJECT_CARRIER_FIELDS,
    },
  });
  return result.skipReason === "content-conflict"
    ? refuse(409, "This project changed. Check who carries it.")
    : { ok: true };
}

/** The Inbox holds at most this many requests. */
const LIST_LIMIT = 100;

/**
 * Open requests to carry a project, for an admin to approve or decline.
 * A request leaves the Inbox once the project has a carrier or is archived.
 */
export class ProjectCarrierInboxSource implements InboxSource {
  readonly sourceId: string = "project-carriers";
  readonly watchedEntityType: string = PROJECT;
  readonly displayName: string = "Projects";
  private readonly context: () => StudioContext;

  constructor(context: () => StudioContext) {
    this.context = context;
  }

  async list(): Promise<InboxItem[]> {
    const context = this.context();
    const briefs = await context.entityService.listEntities({
      entityType: PROJECT,
      options: {
        filter: {
          visibilityScope: internalFullScope(
            "requests to carry a project are an admin's to decide",
          ),
        },
        sortFields: [{ field: "updated", direction: "desc" }],
      },
    });
    const pending = briefs
      .flatMap((brief) => {
        // A listed brief is read as its fields, whatever form its text is in.
        const held = heldBy(brief.metadata);
        const title = brief.metadata["title"];
        return held?.asked && !held.archived
          ? [
              {
                brief,
                asked: held.asked,
                title: typeof title === "string" ? title : brief.id,
              },
            ]
          : [];
      })
      .slice(0, LIST_LIMIT);
    if (!pending.length) return [];
    const names = new Map(
      (await context.assignableMembers()).map(({ id, name }) => [
        `user:${id}`,
        name,
      ]),
    );
    return pending.map(({ brief, asked, title }) => ({
      id: brief.id,
      title: truncateText(
        `${names.get(asked) ?? "A former team member"} asks to carry ${title}`,
        160,
      ),
      receivedAt: brief.updated,
      urgency: "normal",
      entityRef: { entityType: PROJECT, entityId: brief.id },
      actions: [
        { id: "approve", label: "Approve" },
        { id: "decline", label: "Decline" },
      ],
    }));
  }

  async act(
    itemId: string,
    actionId: string,
    actor: InboxActor,
  ): Promise<void> {
    const change = projectCarrierChangeSchema.safeParse({
      id: itemId,
      action: actionId,
    });
    if (
      !change.success ||
      (change.data.action !== "approve" && change.data.action !== "decline")
    )
      throw new Error("Invalid project carrier inbox action");
    const outcome = await changeProjectCarrier(
      this.context(),
      {
        admin: actor.permissionLevel === "admin",
        visibilityScope: permissionToVisibilityScope(actor.permissionLevel),
      },
      change.data,
    );
    if (!outcome.ok) throw new Error(outcome.error);
  }
}
