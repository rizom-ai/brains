import type { AskConfirmation, AskSource, AskTurn } from "@brains/vault-sync";

export type { AskConfirmation, AskSource, AskTurn };

export type ShownConfirmation = AskConfirmation & {
  state: "waiting" | "approved" | "declined";
};

/** One thing the panel shows: a question, an answer, or the plugin's own word. */
export type AskEntry =
  | { by: "you"; text: string }
  | {
      by: "brain";
      text: string;
      error?: string;
      sources: AskSource[];
      confirmations: ShownConfirmation[];
    }
  /** Why the brain could not be asked. */
  | { by: "plugin"; text: string };

export interface AskModel {
  /** The brain's conversation; none until the first answer. */
  conversation: string | undefined;
  /** Whether the brain is being asked right now. */
  waiting: boolean;
  entries: AskEntry[];
}

export function newConversation(): AskModel {
  return { conversation: undefined, waiting: false, entries: [] };
}

/** The person asked: their question shows at once. */
export function asked(model: AskModel, question: string): AskModel {
  return {
    ...model,
    waiting: true,
    entries: [...model.entries, { by: "you", text: question }],
  };
}

/** The brain answered a question or a yes-or-no. */
export function answered(model: AskModel, turn: AskTurn): AskModel {
  return {
    conversation: turn.conversation,
    waiting: false,
    entries: [
      ...model.entries,
      {
        by: "brain",
        text: turn.text,
        ...(turn.error !== undefined && { error: turn.error }),
        sources: turn.sources,
        confirmations: turn.confirmations.map((confirmation) => ({
          ...confirmation,
          state: "waiting",
        })),
      },
    ],
  };
}

/** The brain could not be asked; the plugin says why. */
export function failed(model: AskModel, reason: string): AskModel {
  return {
    ...model,
    waiting: false,
    entries: [...model.entries, { by: "plugin", text: reason }],
  };
}

/** The person said yes or no to a change; the brain is told. */
export function decided(
  model: AskModel,
  approval: string,
  confirmed: boolean,
): AskModel {
  return {
    ...model,
    waiting: true,
    entries: model.entries.map((entry) =>
      entry.by === "brain"
        ? {
            ...entry,
            confirmations: entry.confirmations.map((confirmation) =>
              confirmation.id === approval
                ? {
                    ...confirmation,
                    state: confirmed ? "approved" : "declined",
                  }
                : confirmation,
            ),
          }
        : entry,
    ),
  };
}
