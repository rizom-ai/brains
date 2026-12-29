import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import { originalRefinement, retryRefine } from "./cleanup-retry";
import { replaceDraftAttachment } from "./cleanup-draft";
import { withSharingWrite } from "./record-sharing";
import {
  cleanupActionSchema,
  cleanupMoreSchema,
  cleanupReplaceSchema,
  cleanupRetrySchema,
  type CleanupResult,
} from "./cleanup-contract";
import {
  cleanupPage,
  cleanupUses,
  inspectCandidate,
  type Candidate,
  type IssueTicket,
  type ReviewTarget,
} from "./cleanup-workspace";
import {
  canPerformEntityAction,
  recordStudioMutationAudit,
  studioMutationOptions,
} from "./editor-access";
import type {
  EditorRouteOptions,
  StudioRequestAccess,
} from "./editor-contracts";
import { jsonResponse } from "./editor-response";
import type { ApiRoute } from "./editor-route-guard";
import type { ArtifactReview, StudioContext } from "./studio-context";

interface Ticket {
  candidate: Candidate;
  owner: string;
  expires: number;
  version: string;
  target?: ReviewTarget;
  retry?: { jobId: string; approval: Record<string, unknown> };
}

function owner(access: StudioRequestAccess): string {
  return JSON.stringify([
    access.actor.userId,
    access.principal.userId,
    access.principal.personId,
    access.visibilityScope,
  ]);
}

function version(review: ArtifactReview): string {
  return JSON.stringify([
    review.kind,
    review.entity.created,
    review.revision,
    review.kind === "failed"
      ? review.proof
      : [review.replacement.entity.created, review.replacement.revision],
  ]);
}

async function remove(
  context: StudioContext,
  access: StudioRequestAccess,
  ticket: Ticket,
): Promise<Omit<CleanupResult[number], "ticket">> {
  const { candidate } = ticket;
  const { entityType, id } = candidate;
  if (!(await canPerformEntityAction(context, entityType, "delete", access)))
    return { status: "kept", reason: "permission" };
  const review = await inspectCandidate(context, access, candidate);
  if (review?.kind === "used") return { status: "kept", reason: "used" };
  if (!review || version(review) !== ticket.version)
    return { status: "kept", reason: "changed" };
  const removed = await context.entityService.deleteEntity({
    entityType,
    id,
    options: {
      ...studioMutationOptions(access),
      expectedContentHash: review.entity.contentHash,
      ...(review.kind === "failed"
        ? { reviewedStub: review.proof }
        : {
            retireIfUnused: {
              expectedRevision: review.revision,
              created: Date.parse(review.entity.created),
              replacementId: review.replacement.entity.id,
              replacementRevision: review.replacement.revision,
              replacementCreated: Date.parse(review.replacement.entity.created),
            },
          }),
    },
  });
  return { status: removed ? "removed" : "kept" };
}

/** The browser can confirm only specific rows it was offered. Never accept
 * client-supplied record ids, guards, revisions or a filter to delete by. */
export function cleanupRoutes({
  api,
  getContext,
  recordAuditEvent,
}: {
  api: ApiRoute;
  getContext: () => StudioContext;
  recordAuditEvent: EditorRouteOptions["recordAuditEvent"];
}): WebRouteDefinition[] {
  const tickets = new Map<string, Ticket>();
  function issueFor(access: StudioRequestAccess): IssueTicket {
    const now = Date.now();
    for (const [id, ticket] of tickets)
      if (ticket.expires <= now) tickets.delete(id);
    return (candidate, review, target) => {
      const id = crypto.randomUUID();
      if (tickets.size >= 2000) {
        const oldest = tickets.keys().next().value;
        if (oldest) tickets.delete(oldest);
      }
      tickets.set(id, {
        candidate,
        ...(target && { target }),
        version: version(review),
        owner: owner(access),
        expires: now + 10 * 60_000,
      });
      return id;
    };
  }
  function privatePage(page: unknown): Response {
    const response = jsonResponse(page);
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  return [
    api("GET", "cleanup", { level: "admin" }, async (request, access) => {
      const offset = Number(new URL(request.url).searchParams.get("offset"));
      if (!Number.isSafeInteger(offset) || offset < 0)
        return jsonResponse({ error: "Invalid page" }, 400);
      try {
        return privatePage(
          await cleanupPage(
            getContext(),
            access,
            offset,
            request.signal,
            issueFor(access),
          ),
        );
      } catch {
        // A failed scan may name a private record. Report an incomplete check without its details.
        return jsonResponse(
          { error: "We couldn’t check every file. Try again." },
          503,
        );
      }
    }),
    api(
      "POST",
      "cleanup",
      { level: "admin", sameOrigin: "json" },
      async (request, access) => {
        const raw: unknown = await request.json().catch(() => null);
        const more = cleanupMoreSchema.safeParse(raw);
        if (more.success) {
          const ticket = tickets.get(more.data.ticket);
          const stale = (): Response =>
            jsonResponse(
              { error: "Check the list again to see more uses." },
              409,
            );
          if (
            ticket?.target?.kind !== "uses" ||
            ticket.owner !== owner(access) ||
            ticket.expires <= Date.now()
          )
            return stale();
          const context = getContext();
          const { candidate, target } = ticket;
          try {
            if (
              !(await canPerformEntityAction(
                context,
                candidate.entityType,
                "delete",
                access,
              ))
            )
              return stale();
            const review = await inspectCandidate(
              context,
              access,
              candidate,
              target.after,
            );
            if (review?.kind !== "used" || version(review) !== ticket.version)
              return stale();
            // This read can be retried. Only a separate, fresh draft ticket can authorize an update.
            return privatePage(
              await cleanupUses(
                context,
                access,
                candidate,
                review,
                issueFor(access),
              ),
            );
          } catch {
            // Never expose a private record named by a failed lookup.
            return jsonResponse(
              { error: "Couldn’t check more uses. Try again." },
              503,
            );
          }
        }
        const replacement = cleanupReplaceSchema.safeParse(raw);
        if (replacement.success) {
          const id = replacement.data.ticket;
          const ticket = tickets.get(id);
          const stale = (): Response =>
            jsonResponse(
              {
                error:
                  "The draft or files changed, or access expired. Review them again.",
              },
              409,
            );
          if (
            ticket?.target?.kind !== "replace" ||
            ticket.owner !== owner(access) ||
            ticket.expires <= Date.now()
          )
            return stale();
          tickets.delete(id);
          const {
            candidate,
            target: { draft },
          } = ticket;
          const context = getContext();
          const target = { entityType: "social-post", id: draft.id };
          try {
            return await withSharingWrite(context, target, async () => {
              const review = await inspectCandidate(context, access, candidate);
              const updated =
                review?.kind === "used" &&
                version(review) === ticket.version &&
                (await replaceDraftAttachment(context, access, draft, review));
              await recordStudioMutationAudit(
                recordAuditEvent,
                access,
                "update",
                updated ? "allowed" : "denied",
                target.entityType,
                target.id,
                "cleanup",
              );
              return updated ? jsonResponse({ status: "updated" }) : stale();
            });
          } catch (error) {
            if (
              error instanceof Error &&
              error.name === "EntityWriteConflictError"
            )
              return stale();
            // A response can fail after commit. Do not expose private checks or claim the draft stayed unchanged.
            return jsonResponse(
              { error: "Couldn’t verify the update. Check the draft." },
              503,
            );
          }
        }
        const retry = cleanupRetrySchema.safeParse(raw);
        if (retry.success) {
          const { ticket: id, action } = retry.data;
          const ticket = tickets.get(id);
          const unavailable = (): Response =>
            jsonResponse(
              {
                error:
                  "This attempt can no longer be retried. Check the list again.",
              },
              409,
            );
          if (
            ticket?.owner !== owner(access) ||
            ticket.expires <= Date.now() ||
            ticket.target ||
            ticket.candidate.entityType !== "refined-note"
          )
            return unavailable();
          const saved = ticket.retry;
          if (action === "retry") {
            if (!saved) return unavailable();
            tickets.delete(id);
          }
          const context = getContext();
          if (
            !(await canPerformEntityAction(
              context,
              "refined-note",
              "delete",
              access,
            ))
          )
            return unavailable();
          const review = await inspectCandidate(
            context,
            access,
            ticket.candidate,
          );
          if (review?.kind !== "failed" || version(review) !== ticket.version)
            return unavailable();
          const input = originalRefinement(
            review,
            access,
            await context.recentRefinements(),
          );
          if (!input || (action === "retry" && saved?.jobId !== input.jobId))
            return unavailable();
          const result = await retryRefine(
            context,
            access,
            input,
            review,
            action === "retry" ? saved?.approval : undefined,
          );
          if (action === "review-retry" && result?.status === "confirm") {
            ticket.retry = { jobId: input.jobId, approval: result.approval };
            return jsonResponse({
              summary: result.summary,
              preview: result.preview,
            });
          }
          if (action === "retry" && result?.status === "queued")
            return jsonResponse({ status: "queued" });
          return unavailable();
        }
        const parsed = cleanupActionSchema.safeParse(raw);
        if (!parsed.success)
          return jsonResponse(
            { error: "Confirm the selected entries first." },
            400,
          );
        const selected = [];
        for (const id of parsed.data.tickets) {
          const ticket = tickets.get(id);
          if (
            ticket?.owner !== owner(access) ||
            ticket.target ||
            ticket.expires <= Date.now()
          )
            return jsonResponse(
              { error: "This review expired. Check the list again." },
              409,
            );
          selected.push({ id, ticket });
        }
        // Claim the whole selection before the first await, including duplicate submissions.
        for (const { id } of selected) tickets.delete(id);
        const results: CleanupResult = [];
        for (const { id, ticket } of selected) {
          request.signal.throwIfAborted();
          try {
            const outcome = await remove(getContext(), access, ticket);
            await recordStudioMutationAudit(
              recordAuditEvent,
              access,
              "delete",
              outcome.status === "removed" ? "allowed" : "denied",
              ticket.candidate.entityType,
              ticket.candidate.id,
              "cleanup",
            );
            results.push({ ticket: id, ...outcome });
          } catch {
            // An audit or notification can fail after deletion. Don't claim the entry was kept or expose private diagnostics.
            results.push({ ticket: id, status: "unknown" });
          }
        }
        return jsonResponse(results);
      },
    ),
  ];
}
