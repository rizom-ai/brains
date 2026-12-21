/** @jsxImportSource react */
import { useState, type ReactElement } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogTitle,
} from "@brains/app-ui-react";
import {
  isPeerMessageTool,
  type ChatCard,
  type ChatHistoryMessage,
} from "@brains/contracts/chat";
import type { StudioChatApproval } from "./chat-workspace-model";
import { ApprovalCard } from "./studio-chat-thread";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";

interface Proposal {
  approval: StudioChatApproval;
  preview?: string | undefined;
}
export function reviewQueue(
  messages: ChatHistoryMessage[],
  resolved: ReadonlySet<ChatCard>,
  live: StudioChatApproval[],
): Proposal[] {
  const items = new Map<string, Proposal>();
  for (const message of messages)
    for (const card of message.cards ?? []) {
      if (
        card.kind !== "tool-approval" ||
        card.state !== "approval-requested" ||
        resolved.has(card)
      )
        continue;
      items.set(card.id, {
        approval: {
          approvalId: card.id,
          playbookLabel: card.playbookLabel,
          toolName: card.toolName,
          toolCallId: card.toolCallId ?? card.id,
          ...(card.input ? { input: card.input } : {}),
          ...(card.summary ? { title: card.summary } : {}),
        },
        preview: card.preview,
      });
    }
  for (const approval of live)
    if (!items.has(approval.approvalId))
      items.set(approval.approvalId, { approval });
  return [...items.values()];
}
export function BatchReview({
  items,
  decide,
}: {
  items: Proposal[];
  decide: (selected: StudioChatApproval[], approved: boolean) => void;
}): ReactElement {
  const [open, setOpen] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [confirm, setConfirm] = useState<boolean>();
  const selected = items.filter(({ approval }) =>
    ids.includes(approval.approvalId),
  );
  const change = (value: boolean): void => {
    setOpen(value);
    setIds([]);
    setConfirm(undefined);
  };
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => change(true)}
      >
        Review together
      </Button>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent aria-describedby={undefined}>
          <DialogTitle>
            {confirm === undefined
              ? "Review pending actions"
              : confirm
                ? "Approve selected actions?"
                : "Decline selected actions?"}
          </DialogTitle>
          <p>
            Unselected requests stay pending. Actions run separately and may
            have different outcomes.
          </p>
          {items.some(({ approval }) => approval.playbookLabel) && (
            <p>
              Batch approval saves without advancing a guide. To save for a
              guide, use its button in the conversation.
            </p>
          )}
          <div className={chatClass("", chatLayout.batchList)}>
            {(confirm === undefined ? items : selected).map(
              ({ approval, preview }) => {
                const id = approval.approvalId;
                return (
                  <div key={id}>
                    {confirm === undefined &&
                      (isPeerMessageTool(approval.toolName) ? (
                        <p>
                          Review outgoing messages individually in the
                          conversation.
                        </p>
                      ) : (
                        <label className={chatClass("", chatLayout.pick)}>
                          <input
                            type="checkbox"
                            checked={ids.includes(id)}
                            onChange={(event) =>
                              setIds(
                                event.target.checked
                                  ? [...ids, id]
                                  : ids.filter((value) => value !== id),
                              )
                            }
                          />
                          Select{" "}
                          {approval.title?.split("\n")[0] ?? approval.toolName}
                        </label>
                      ))}
                    <ApprovalCard
                      approval={approval}
                      preview={preview}
                      disabled
                    />
                  </div>
                );
              },
            )}
          </div>
          <div className={chatClass("", chatLayout.actions)}>
            <Button
              type="button"
              variant="ghost"
              onClick={() =>
                confirm === undefined ? change(false) : setConfirm(undefined)
              }
            >
              {confirm === undefined ? "Cancel" : "Back"}
            </Button>
            {confirm === undefined ? (
              <>
                <Button
                  type="button"
                  disabled={!selected.length}
                  variant="outline"
                  onClick={() => setConfirm(false)}
                >
                  Decline selected
                </Button>
                <Button
                  type="button"
                  disabled={!selected.length}
                  onClick={() => setConfirm(true)}
                >
                  Approve selected
                </Button>
              </>
            ) : (
              <Button
                type="button"
                disabled={!selected.length}
                onClick={() => {
                  change(false);
                  decide(
                    selected.map((item) => item.approval),
                    confirm,
                  );
                }}
              >
                Confirm {confirm ? "approval" : "decline"} · {selected.length}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
