import { SdkError, type OperatorCaller } from "@brains/sdk/services";
import { permissionToVisibilityScope } from "@brains/sdk/internal/service-runtime";
import {
  opportunityMetadataSchema,
  opportunityStatusSchema,
  today,
  type OpportunityStatus,
  PURSUED_STATUSES,
} from "@brains/opportunity-pipeline";
import type { z } from "@brains/utils/zod";
import type { AgendaEntityService } from "./agenda-context";
import {
  OPPORTUNITY,
  OPPORTUNITY_LIFECYCLE,
  statusLabel,
} from "./agenda-schemas";
import type { decideByAction, rewordAction } from "./agenda-actions";
import {
  doneAction,
  passAction,
  submitAction,
  type AgendaHandlers,
} from "./agenda-actions";

import {
  opportunityBody,
  opportunityWordsHash,
  withOpportunityBody,
} from "./suggestion-basis";

/** The agenda's moves and edits on a record, as the caller. */
export function agendaWritesOf(
  service: AgendaEntityService,
  now: () => Date,
): Pick<AgendaHandlers, "move" | "done" | "decideBy" | "reword"> {
  /** The record a change is for, as it stands; refused when gone or moved on. */
  const current = async (
    caller: OperatorCaller | null,
    input: { entityId: string; from?: OpportunityStatus | undefined },
  ): Promise<{
    entity: NonNullable<Awaited<ReturnType<typeof service.getEntity>>>;
    status: OpportunityStatus;
  }> => {
    if (!caller) throw new Error("Changing an opportunity requires an admin");
    const entity = await service.getEntity({
      entityType: OPPORTUNITY,
      id: input.entityId,
      visibilityScope: permissionToVisibilityScope(caller.permission),
    });
    if (!entity) {
      throw new SdkError("not_found", {
        publicMessage: "This opportunity is no longer here.",
      });
    }
    const status = opportunityStatusSchema.safeParse(entity.metadata["status"]);
    if (!status.success) {
      throw new SdkError("conflict", {
        publicMessage: "This opportunity has no status the agenda knows.",
      });
    }
    if (input.from !== undefined && input.from !== status.data) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is now ${statusLabel(status.data)}; your move was not applied.`,
      });
    }
    return { entity, status: status.data };
  };

  /** Writes the record as the rules read it; what they refuse is said, not written. */
  const write = async (
    entity: NonNullable<Awaited<ReturnType<typeof service.getEntity>>>,
    metadata: Record<string, unknown>,
    refused: (issues: readonly { field: string; message: string }[]) => string,
    options: { carriesNoReadContent?: true } = {},
  ): Promise<Record<string, never>> => {
    // The record's own rules, which the entity service applies to every
    // write, decide; the agenda only says what they refused.
    const checked = opportunityMetadataSchema.safeParse(metadata);
    if (!checked.success) {
      throw new SdkError("invalid_input", {
        publicMessage: refused(
          checked.error.issues.map((issue) => ({
            field: String(issue.path[0] ?? ""),
            message: issue.message,
          })),
        ),
      });
    }
    const result = await service.updateEntity({
      entity: { ...entity, metadata: checked.data },
      options: { ...options, expectedContentHash: entity.contentHash },
    });
    if (result.skipReason === "content-conflict") {
      throw new SdkError("conflict", {
        publicMessage:
          "This opportunity changed while you moved it; try again.",
      });
    }
    return {};
  };

  /** Moves a record as the lifecycle declares; the shell has checked its status allows it. */
  const move = async (
    caller: OperatorCaller | null,
    actionName: string,
    input: {
      entityId: string;
      from?: OpportunityStatus | undefined;
      reason?: string | undefined;
      theme?: string | undefined;
      submittedAt?: string | undefined;
    },
  ): Promise<Record<string, never>> => {
    const { entity, status } = await current(caller, input);
    const to = OPPORTUNITY_LIFECYCLE.steps.find(
      (step) => step.action === actionName && step.from.includes(status),
    )?.to;
    if (to === undefined) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is ${statusLabel(status)}; that move is not open to it.`,
      });
    }
    // A theme picked is the reason too, unless one is written: then both stay.
    const theme = input.theme?.trim() ?? "";
    const reason = [input.reason, theme]
      .map((given) => given?.trim() ?? "")
      .find((given) => given.length > 0);
    const sent = input.submittedAt?.trim();
    return write(
      entity,
      {
        ...entity.metadata,
        status: to,
        ...(actionName === passAction.name && reason
          ? { passedReason: reason }
          : {}),
        ...(actionName === passAction.name && theme.length > 0
          ? { passedTheme: theme }
          : {}),
        ...(actionName === submitAction.name
          ? { submittedAt: sent && sent.length > 0 ? sent : today(now()) }
          : {}),
      },
      (issues) => refusal(actionName, issues),
      // A move of its own; a reason or a date given with it is content.
      reason || theme || sent ? {} : { carriesNoReadContent: true },
    );
  };

  /** A change that keeps the status: allowed only from the statuses it names. */
  const edit = async (
    caller: OperatorCaller | null,
    input: { entityId: string; from?: OpportunityStatus | undefined },
    allowed: readonly OpportunityStatus[],
    change: (
      entity: NonNullable<Awaited<ReturnType<typeof service.getEntity>>>,
    ) => Promise<Record<string, never>>,
  ): Promise<Record<string, never>> => {
    const { entity, status } = await current(caller, input);
    if (!allowed.includes(status)) {
      throw new SdkError("conflict", {
        publicMessage: `This opportunity is ${statusLabel(status)}; that is not open to it.`,
      });
    }
    return change(entity);
  };

  const done = (
    caller: OperatorCaller | null,
    input: z.output<typeof doneAction.input>,
  ): Promise<Record<string, never>> =>
    edit(caller, input, PURSUED_STATUSES, (entity) => {
      const nextStep = input.nextStep?.trim() ?? "";
      if (nextStep.length === 0) {
        throw new SdkError("invalid_input", {
          publicMessage: "Not saved: say what comes next.",
        });
      }
      return write(entity, { ...entity.metadata, nextStep }, (issues) =>
        refusal(doneAction.name, issues),
      );
    });

  const decideBy = (
    caller: OperatorCaller | null,
    input: z.output<typeof decideByAction.input>,
  ): Promise<Record<string, never>> =>
    edit(caller, input, ["submitted"], (entity) =>
      write(
        entity,
        { ...entity.metadata, decisionBy: input.decisionBy?.trim() ?? "" },
        () => "Not saved: write the decision date as YYYY-MM-DD.",
      ),
    );

  const reword = async (
    caller: OperatorCaller | null,
    input: z.output<typeof rewordAction.input>,
  ): Promise<Record<string, never>> => {
    const { entity } = await current(caller, input);
    const form = service.getEntityReadForm(OPPORTUNITY);
    const before = {
      content: entity.content,
      metadata: { title: String(entity.metadata["title"] ?? "") },
    };
    if (opportunityWordsHash(before, form) !== input.wordsRevision) {
      throw new SdkError("conflict", {
        publicMessage:
          "Someone else changed this text since you opened it, so it was not saved. Keep a copy of yours, then press Cancel to see theirs.",
      });
    }
    const text = input.text ?? opportunityBody(entity.content, form);
    return write(
      {
        ...entity,
        content: withOpportunityBody(entity.content, form, text),
      },
      {
        ...entity.metadata,
        title: input.title?.replace(/\s+/g, " ") ?? before.metadata.title,
      },
      (issues) => refusal(doneAction.name, issues),
    );
  };

  return { move, done, decideBy, reword };
}

/** What the record rules refused, in a sentence for the person who moved it. */
function refusal(
  actionName: string,
  issues: readonly { field: string; message: string }[],
): string {
  if (issues.some(({ field }) => field === "passedReason")) {
    return "Not passed: say why. A passed opportunity keeps its reason, so a later search finds it.";
  }
  if (issues.some(({ field }) => field === "submittedAt")) {
    return "Not submitted: write the date it was sent as YYYY-MM-DD.";
  }
  const verb =
    actionName === passAction.name
      ? "passed"
      : actionName === doneAction.name
        ? "saved"
        : "moved";
  return `Not ${verb}: ${issues.map(({ field, message }) => (field ? `${field}: ${message}` : message)).join("; ")}.`;
}
