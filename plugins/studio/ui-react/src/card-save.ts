import { z } from "@brains/utils/zod";
import type { RuntimeOperatorActionControl } from "@brains/sdk/internal/service-runtime";
import { ApiError, type StudioApi } from "./api";
import { studioPrincipalId } from "./ui-utils";

const words = z.object({
  id: z.string(),
  title: z.string(),
  text: z.string().optional(),
});

/** A lost reply isn't a failed write. Check the same card's visible words,
 * never replay the change or accept an unrelated revision as the receipt. */
export async function checkCardSave(
  api: Pick<StudioApi, "fetchWorkspace">,
  action: RuntimeOperatorActionControl,
  principal: string | undefined,
  error: unknown,
): Promise<void> {
  const conflict = error instanceof ApiError && error.status === 409;
  if (error instanceof ApiError && error.status < 500 && !conflict) throw error;
  const sent = words.safeParse(action.input);
  if (!sent.success || !principal || principal !== studioPrincipalId())
    throw error;
  const { id, title, text } = sent.data;
  const fresh = await api
    .fetchWorkspace(
      "action-board:board",
      { card: id },
      { principal, signal: AbortSignal.timeout(8000) },
    )
    .catch(() => null);
  if (fresh?.id === "action-board:board" && principal === studioPrincipalId()) {
    for (const block of fresh.data.view.blocks) {
      if (block.type !== "detail" || block.open?.forId !== id) continue;
      for (const item of block.open.blocks) {
        if (item.type !== "action" || item.actionId !== "reword") continue;
        const current = words.safeParse(item.input);
        if (
          current.success &&
          current.data.id === id &&
          current.data.title === title.replace(/\s+/g, " ").trim() &&
          current.data.text === (text ?? "").trim()
        )
          return;
      }
    }
  }
  if (conflict) throw error;
  throw new Error(
    "Could not confirm the save. Your edit is still here. Check the card before trying again.",
  );
}
