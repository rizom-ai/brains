import { useAction } from "@brains/app-ui-react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, type EntitySummary as Row, type StudioMember } from "./api";
import type { CarrierStep } from "./project-home-model";
import { boardId } from "./project-links";
import { invalidateAfterWorkspaceAction } from "./queries";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";

interface ProjectChanges {
  pending: boolean;
  /** What came of the last change. */
  message: string;
  /** Takes a task that waits for someone. */
  claim: (card: Row) => Promise<void>;
  /** Changes who carries the project. */
  change: (step: CarrierStep, member?: string) => Promise<void>;
}

/** What someone can change from a project: who carries it, and who does a task. */
export function useProjectChanges({
  brief,
  project,
  principal,
  me,
  mine,
  carrier,
}: {
  brief: Row;
  /** The value its entries are grouped under. */
  project: string;
  principal: string | undefined;
  /** The viewer, when they are on the roster. */
  me: StudioMember | undefined;
  /** Their key, as a carrier is named. */
  mine: string | undefined;
  carrier: string | undefined;
}): ProjectChanges {
  const api = useStudioApi();
  const cache = useQueryClient();
  const changing = useAction();
  /** One change at a time; the list is read again whatever came of it. */
  const run = async (
    work: () => Promise<string>,
    refused: (error: ApiError) => string | undefined,
  ): Promise<void> => {
    if (!me || studioPrincipalId() !== principal) return;
    const unconfirmed =
      "Couldn’t confirm the change. Check the latest version before retrying.";
    await changing.run(
      async ({ say }) => {
        const end = await work().then(
          (done) => ({ done }),
          (error: unknown) => ({
            failed:
              (error instanceof ApiError ? refused(error) : undefined) ??
              unconfirmed,
          }),
        );
        say("done" in end ? end.done : end.failed);
        await cache.invalidateQueries({
          queryKey: ["studio", "project-home", principal],
        });
        return end;
      },
      { failed: unconfirmed },
    );
  };
  const claim = (card: Row): Promise<void> =>
    run(
      async () => {
        await api.runWorkspaceAction(boardId, {
          actionId: "take",
          input: { id: card.id, project },
        });
        await invalidateAfterWorkspaceAction(cache, boardId);
        return "You took this task.";
      },
      (error) =>
        error.status === 409
          ? "This task was taken or changed. Nothing was reassigned."
          : error.status === 403
            ? error.message
            : undefined,
    );
  const said: Record<CarrierStep, string> = {
    ask: "You asked to carry this project. An admin will decide.",
    withdraw: "You withdrew your request.",
    release:
      carrier === mine
        ? "You no longer carry this project."
        : "This project has no carrier now.",
    assign: "The carrier changed.",
    approve: "Approved.",
    decline: "Declined. The project stays without a carrier.",
  };
  const change = (step: CarrierStep, member?: string): Promise<void> =>
    run(
      async () => {
        await api.changeProjectCarrier({
          id: brief.id,
          action: step,
          ...(member ? { member } : {}),
        });
        return step === "assign" && !member
          ? "You carry this project."
          : said[step];
      },
      // The server says why: someone else asked, decided or took it first.
      (error) =>
        error.status === 403 || error.status === 409
          ? error.message
          : undefined,
    );
  return {
    pending: changing.running,
    message: changing.said ?? "",
    claim,
    change,
  };
}
