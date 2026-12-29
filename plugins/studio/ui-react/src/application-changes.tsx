import { useState, useSyncExternalStore, type ReactElement } from "react";
import { Button } from "@brains/app-ui-react";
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
  const [notice, tell] = useState("");
  const [checking, busy] = useState(false);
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
    if (!review || checking) return;
    const { base, change } = review;
    setReview(undefined);
    busy(true);
    try {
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
      ) {
        tell(
          "The sources or canvas changed, or the draft is too long. No revision applied.",
        );
        return;
      }
      canvas.edit({
        body,
        folded: false,
        cursor: 0,
        ...(fresh && { application: fresh }),
      });
      tell("Accepted changes applied to your private draft.");
    } catch {
      // Any unavailable source or failed sync blocks the entire replacement.
      tell("Could not verify this revision. Your draft is unchanged.");
    } finally {
      busy(false);
    }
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
          disabled={checking || !!conflict}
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
      {notice && <span role="status">{notice}</span>}
    </>
  );
}
