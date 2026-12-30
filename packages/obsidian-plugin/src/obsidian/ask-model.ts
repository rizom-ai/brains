import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { AskConfirmation, AskSource, AskTurn } from "@brains/vault-sync";
import { safeLink } from "./safe-markdown";

export type { AskConfirmation, AskSource, AskTurn };

/** A change the brain asks about, as the panel shows it. */
export const confirmationMachine: StateMachine<
  "waiting" | "approved" | "declined",
  "approve" | "decline" | "unheard"
> = defineStateMachine({
  name: "shown confirmation",
  initial: ["waiting"],
  states: ["waiting", "approved", "declined"],
  steps: {
    approve: { from: ["waiting"], to: "approved" },
    decline: { from: ["waiting"], to: "declined" },
    /** The brain did not hear the answer. */
    unheard: { from: ["approved", "declined"], to: "waiting" },
  },
});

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

/** The entries with this change a step later, if it may take the step. */
function afterStep(
  model: AskModel,
  approval: string,
  step: Parameters<typeof confirmationMachine.next>[1],
): AskEntry[] {
  return model.entries.map((entry) =>
    entry.by === "brain"
      ? {
          ...entry,
          confirmations: entry.confirmations.map((confirmation) =>
            confirmation.id === approval
              ? {
                  ...confirmation,
                  state:
                    confirmationMachine.next(confirmation.state, step) ??
                    confirmation.state,
                }
              : confirmation,
          ),
        }
      : entry,
  );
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
    entries: afterStep(model, approval, confirmed ? "approve" : "decline"),
  };
}

/**
 * The brain did not hear a yes or no: the change still waits in the brain,
 * so it waits here again, to be answered once more.
 */
export function undecided(model: AskModel, approval: string): AskModel {
  return { ...model, entries: afterStep(model, approval, "unheard") };
}

/** What a click on a source does. */
export type SourceOpening =
  /** Opens the file the vault holds. */
  | { kind: "file"; path: string }
  /** Opens another brain's entry, as a link to it opens. */
  | { kind: "other-brain"; address: string }
  /** Opens a page in the browser. */
  | { kind: "page"; url: string }
  /** Nothing to open: the source is only named. */
  | { kind: "named" };

/**
 * How a source opens: the vault's file, then another brain's entry by its
 * address, then its page; a source with none of these is only named.
 */
export function sourceOpening(
  source: AskSource,
  holds: (path: string) => boolean,
): SourceOpening {
  if (source.path !== undefined && holds(source.path)) {
    return { kind: "file", path: source.path };
  }
  if (source.address !== undefined) {
    return { kind: "other-brain", address: source.address };
  }
  const url = safeLink(source.url);
  return url !== undefined ? { kind: "page", url } : { kind: "named" };
}
