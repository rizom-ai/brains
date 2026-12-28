import { lifecycleStepsFrom } from "@brains/sdk/services";
import {
  type OpportunityStatus,
  PURSUED_STATUSES,
} from "@brains/opportunity-pipeline";
import {
  backAction,
  decideByAction,
  doneAction,
  draftAction,
  loseAction,
  passAction,
  pursueAction,
  submitAction,
  winAction,
  type Move,
} from "./agenda-actions";
import {
  OPPORTUNITY,
  OPPORTUNITY_LIFECYCLE,
  type AgendaData,
  type AgendaRow,
  type Focus,
} from "./agenda-schemas";
import { LABEL_LENGTH, short } from "./agenda-wording";

function stepOf(
  id: string,
  status: OpportunityStatus,
): {
  entityType: string;
  entityId: string;
  from: OpportunityStatus;
} {
  return { entityType: OPPORTUNITY, entityId: id, from: status };
}

/** Pass…: why, with the themes passed for before as quick picks when there are any. */
function passMove(
  id: string,
  status: OpportunityStatus,
  label: string,
  themes: readonly string[],
): Move {
  return {
    action: passAction,
    label,
    destructive: true,
    // With no theme to pick, the field has none to offer.
    input: {
      ...stepOf(id, status),
      ...(themes.length > 0 ? {} : { theme: "" }),
    },
    form: {
      presentation: "disclosure",
      submitLabel: "Pass",
      fields: {
        ...(themes.length > 0
          ? {
              theme: {
                label: "A reason passed for before",
                control: "select" as const,
                options: themes.map((theme) => ({
                  value: theme,
                  label: short(theme, LABEL_LENGTH),
                })),
              },
            }
          : {}),
        reason: {
          label: themes.length > 0 ? "Or say why" : "Why pass?",
          control: "textarea",
          hint: "A later search finds this reason before anyone adds the opportunity again.",
          // With nothing to pick, the reason must be written.
          ...(themes.length > 0 ? {} : { required: true as const }),
        },
      },
    },
  };
}

/** The moves open from the record's status, as the lifecycle declares them. */
export function lifecycleMoves(
  id: string,
  status: OpportunityStatus,
  day: string,
  themes: readonly string[],
): Move[] {
  const input = stepOf(id, status);
  return lifecycleStepsFrom(OPPORTUNITY_LIFECYCLE, status).flatMap(
    (step): Move[] => {
      const { label } = step;
      switch (step.action) {
        case submitAction.name:
          return [
            {
              action: submitAction,
              label,
              input: { ...input, submittedAt: day },
              form: {
                presentation: "disclosure",
                submitLabel: "Mark submitted",
                fields: {
                  submittedAt: {
                    label: "Date sent",
                    control: "text",
                    hint: "YYYY-MM-DD. A submitted opportunity keeps the date it went out.",
                  },
                },
              },
            },
          ];
        case passAction.name:
          return [passMove(id, status, label, themes)];
        case pursueAction.name:
          return [{ action: pursueAction, label, input }];
        case draftAction.name:
          return [{ action: draftAction, label, input }];
        case backAction.name:
          return [{ action: backAction, label, input }];
        case winAction.name:
          return [{ action: winAction, label, input }];
        case loseAction.name:
          return [{ action: loseAction, label, input }];
        default:
          return [];
      }
    },
  );
}

export function doneMove(id: string, status: OpportunityStatus): Move {
  return {
    action: doneAction,
    label: "Done…",
    input: stepOf(id, status),
    form: {
      presentation: "disclosure",
      submitLabel: "Save next step",
      fields: {
        nextStep: {
          label: "What comes next?",
          control: "text",
          required: true,
          hint: "One line. It replaces the step you just did.",
        },
      },
    },
  };
}

export function decideByMove(id: string): Move {
  return {
    action: decideByAction,
    label: "Set date…",
    input: stepOf(id, "submitted"),
    form: {
      presentation: "disclosure",
      submitLabel: "Set date",
      fields: {
        decisionBy: {
          label: "Decision expected by",
          control: "text",
          required: true,
          hint: "YYYY-MM-DD, as they told you.",
        },
      },
    },
  };
}

/** The one move a row leads with, for its status. */
export function primaryMove(
  row: AgendaRow,
  day: string,
  themes: readonly string[],
): Move | undefined {
  switch (row.status) {
    case "in":
      return doneMove(row.id, row.status);
    case "submitted":
      return decideByMove(row.id);
    case "watch":
    case "drafting":
      return lifecycleMoves(row.id, row.status, day, themes)[0];
  }
}

/** Every move open to a record, the one it is waiting for first. */
export function recordMoves(
  record: Pick<Focus, "id" | "status">,
  data: AgendaData,
): Move[] {
  const { id, status } = record;
  return [
    ...(PURSUED_STATUSES.includes(status) ? [doneMove(id, status)] : []),
    ...(status === "submitted" ? [decideByMove(id)] : []),
    ...lifecycleMoves(id, status, data.today, data.themes),
  ];
}
