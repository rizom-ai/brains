import { StudioActionStatus } from "./studio-status";
import { useState, useSyncExternalStore, type ReactElement } from "react";
import { Button, useAction } from "@brains/app-ui-react";
import { chatCanvasLimit, type ChatCanvas } from "@brains/contracts/chat";
import { applicationRevision } from "./application-revision";
import type { CanvasSession } from "./chat-canvas-session";
import { RewriteReview } from "./studio-chat-rewrite";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";

export function ApplicationChanges({
  canvas,
  project,
  opportunity,
  requirements,
  owner,
  fresh,
}: {
  fresh?: ChatCanvas["application"];
  canvas: CanvasSession;
  project: string;
  opportunity: string;
  requirements: { requirement: string; draft?: string | undefined }[];
  owner: string;
}): ReactElement {
  const api = useStudioApi();
  const { document, conflict } = useSyncExternalStore(
    canvas.subscribe,
    canvas.snapshot,
  );
  const draft = document?.draft;
  const [review, setReview] = useState<{
    base: ChatCanvas;
    change: NonNullable<ReturnType<typeof applicationRevision>>;
  }>();
  const checking = useAction();
  const changes = draft
    ? requirements.flatMap(
        (r) =>
          applicationRevision(draft, {
            project,
            opportunity,
            requirement: r.requirement,
            draft: r.draft ?? "",
          }) ?? [],
      )
    : [];
  const apply = async (text: string): Promise<void> => {
    if (!review || checking.running) return;
    const { base, change } = review;
    setReview(undefined);
    await checking.run(
      async () => {
        const sources = fresh ?? base.application ?? [];
        // A reassessment cannot silently drop an inaccessible reference or change its target.
        if (
          fresh &&
          base.application?.some(
            (old) =>
              !fresh.some(
                (ref) =>
                  ref.entityType === old.entityType &&
                  ref.id === old.id &&
                  (old.entityType !== "opportunity" ||
                    old.updated === ref.updated),
              ),
          )
        )
          throw new Error("Source no longer covered");
        const current = await Promise.all(
          sources.map((s) => api.fetchEntity(s.entityType, s.id, owner)),
        );
        const body = change.apply(text);
        if (
          !sources.length ||
          current.some((e, i) => e.updated !== sources[i]?.updated) ||
          body.length > chatCanvasLimit ||
          !(await canvas.flush(true)) ||
          canvas.snapshot().document?.draft !== base ||
          studioPrincipalId() !== owner
        )
          return {
            failed:
              "The sources or canvas changed, or the draft is too long. No revision applied.",
          };
        canvas.edit({
          body,
          folded: false,
          cursor: 0,
          ...(fresh && { application: fresh }),
        });
        return { done: "Accepted changes applied to your private draft." };
      },
      {
        // Any unavailable source or failed sync blocks the entire replacement.
        failed: "Could not verify this revision. Your draft is unchanged.",
        // What came of the last one stays until this one is known.
        saying: checking.said,
      },
    );
  };
  return (
    <>
      {changes.length === 0 && (
        <span>No matching changed section. Your canvas is unchanged.</span>
      )}
      {changes.map((change, i) => (
        <Button
          key={i}
          type="button"
          size="sm"
          variant="outline"
          disabled={checking.running || !!conflict}
          onClick={() => {
            if (draft) setReview({ base: draft, change });
          }}
        >
          Review revision {i + 1}
        </Button>
      ))}
      {review && (
        <RewriteReview
          original={review.change.original}
          reply={review.change.reply}
          cancel={() => setReview(undefined)}
          apply={(text) => void apply(text)}
        />
      )}
      <StudioActionStatus inline state={checking.state} />
    </>
  );
}
