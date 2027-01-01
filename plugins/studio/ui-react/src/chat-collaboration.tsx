import { StudioStatus } from "./studio-status";
import { useQuery } from "@tanstack/react-query";
import { useState, type ReactElement } from "react";
import { Button, NativeSelect, useAction } from "@brains/app-ui-react";
import { stepped } from "@brains/utils/state-machine";
import { z } from "@brains/utils/zod";
import type { ChatClient } from "@brains/contracts/chat";
import {
  studioChatWorkspacePath,
  studioRoomPath,
} from "../../src/chat-workspace";
import { destination } from "../../src/chat-request";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { ApiError } from "./api-errors";
import { ApplicationChanges } from "./application-changes";
import { applicationBody } from "./application-revision";
import {
  colleagueMessageMachine,
  type ColleagueMessage,
} from "./colleague-message-machine";
import { colleagueRoom, directRooms, roomLabels } from "./direct-rooms";
import { useRoomPlan } from "./use-room-plan";
import { useChatCanvas, type ChatCanvas } from "./use-chat-canvas";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import type { PageResults } from "./page-presentation";

const receipt: z.ZodType<Offer> = z.object({
  collaboration: z.object({
    project: z.string().min(1),
    opportunity: z.string().optional(),
    request: z.string().max(1500).optional(),
    colleague: z.string().optional(),
  }),
  mode: z.string(),
  sources: z
    .array(
      z.object({
        entityType: z.string(),
        id: z.string(),
        updated: z.string(),
        title: z.string(),
        number: z.number(),
      }),
    )
    .min(1)
    .max(41),
  requirements: z.array(
    z.object({
      requirement: z.string(),
      draft: z.string().optional(),
      evidence: z.array(z.object({ source: z.number() })),
    }),
  ),
});
interface Offer {
  collaboration: {
    project: string;
    opportunity?: string | undefined;
    request?: string | undefined;
    colleague?: string | undefined;
  };
  mode: string;
  sources: {
    entityType: string;
    id: string;
    updated: string;
    title: string;
    number: number;
  }[];
  requirements: {
    requirement: string;
    draft?: string | undefined;
    evidence: { source: number }[];
  }[];
}
interface PrivateOffer {
  session: string;
  owner: string;
  review: Offer;
  key: string;
}
export function useCollaboration(): {
  offer: PrivateOffer | undefined;
  receive: (session: string, results: PageResults) => void;
  dismiss: () => void;
} {
  const [offer, set] = useState<PrivateOffer>();
  const owner = studioPrincipalId();
  return {
    offer: offer?.owner === owner ? offer : undefined,
    receive: (session: string, results: PageResults): void => {
      const reviews = results.filter(
        (r) => r.toolName === "studio_project-review",
      );
      const first = reviews[0];
      if (!owner || reviews.length !== 1 || !first || first.error) return;
      const review = receipt.safeParse(first.data).data;
      if (review) set({ session, owner, review, key: crypto.randomUUID() });
    },
    dismiss: (): void => set(undefined),
  };
}
export function Collaboration({
  offer,
  chatClient,
  canvas: current,
  dismiss,
}: {
  offer: PrivateOffer;
  chatClient: ChatClient;
  canvas?: ChatCanvas;
  dismiss: () => void;
}): ReactElement | null {
  const { session, owner, review } = offer;
  const { project, opportunity, request, colleague } = review.collaboration;
  const api = useStudioApi();
  const { plan, save } = useRoomPlan();
  const other = useChatCanvas({
    chatClient,
    principal: owner,
    session: current ? null : session,
  });
  const { canvas } = current ?? other;
  const { data: list, isPending: listing } = useQuery({
    queryKey: ["studio", "direct-rooms", owner],
    queryFn: () => api.rooms.listRooms(),
    retry: false,
    gcTime: 0,
  });
  // Only a brain with team chat says whose rooms these are.
  const teamChat = list?.owner === owner;
  const rooms = teamChat ? directRooms(list.rooms) : [];
  const labels = roomLabels(rooms);
  // Asked to ask someone, the question is ready to look at straight away.
  const [composing, compose] = useState(request !== undefined);
  const [chosen, choose] = useState<string>();
  const roomId = chosen ?? colleagueRoom(rooms, colleague)?.id ?? "";
  const [text, edit] = useState(request ?? "");
  const [message, setMessage] = useState<ColleagueMessage>({ kind: "writing" });
  const move = (
    step: Parameters<typeof colleagueMessageMachine.next>[1],
    next: ColleagueMessage,
  ): void =>
    setMessage((now) => stepped(colleagueMessageMachine, now, step, next));
  const pending = message.kind === "writing" ? undefined : message.proposal;
  const doing = useAction();
  const [opened, open] = useState(false);
  const [follow, show] = useState(false);
  const selected = rooms.find((r) => r.id === roomId);
  const run = async (
    work: () => Promise<{ failed: string } | void>,
  ): Promise<void> => {
    if (studioPrincipalId() === owner)
      await doing.run(work, {
        failed: "Unavailable or changed. Check the sources and try again.",
      });
  };
  const send = async (id: string): Promise<{ failed: string } | void> => {
    try {
      const { proposal } = await api.rooms.roomPlan(owner, {
        kind: "send",
        session,
        id,
      });
      if (!proposal?.messageId) throw new Error("Unconfirmed");
      move("arrive", { kind: "sent", proposal });
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.code !== "unconfirmed"
      ) {
        // The brain refused it before anything left.
        move("takeBack", { kind: "writing" });
        return {
          failed:
            "Not sent: ten minutes passed or the conversation changed. Review it again.",
        };
      }
      if (pending) move("doubt", { kind: "unconfirmed", proposal: pending });
      return {
        failed:
          "Delivery unconfirmed. Check the conversation before sending anything else.",
      };
    }
  };
  const body = applicationBody(review.requirements);
  const refs = review.sources.map(({ entityType, id, updated, number }) => ({
    entityType,
    id,
    updated,
    requirements: review.requirements.flatMap((r, i) =>
      entityType === "opportunity" ||
      r.evidence.some((e) => e.source === number)
        ? [i + 1]
        : [],
    ),
  }));
  const monitor = plan?.monitoring;
  const button = (
    label: string,
    action: () => void,
    disabled = false,
    isMain = false,
  ): ReactElement => (
    <Button
      size="sm"
      type="button"
      variant={isMain ? "default" : "outline"}
      disabled={doing.running || disabled}
      onClick={action}
    >
      {label}
    </Button>
  );
  const start = async (): Promise<{ failed: string } | void> => {
    if (!(await canvas.flush(true)) || canvas.hasDocument())
      return {
        failed: "Check the open canvas first. Your draft is unchanged.",
      };
    const entries = await Promise.all(
      refs.map((r) => api.fetchEntity(r.entityType, r.id, owner)),
    );
    const call = entries.find(
      (e) => e.entityType === "opportunity" && e.id === opportunity,
    );
    if (
      !call ||
      entries.some((e, i) => e.updated !== refs[i]?.updated) ||
      canvas.hasDocument() ||
      studioPrincipalId() !== owner
    )
      throw new Error("Changed");
    canvas.application(call, body, refs);
    if (!canvas.hasDocument() || !(await canvas.flush()))
      throw new Error("Canvas unavailable");
    open(true);
  };
  const hasDraft =
    opportunity !== undefined &&
    review.requirements.length > 0 &&
    (review.mode === "reassess"
      ? current?.canvasOpen && review.requirements.some((r) => r.draft)
      : review.requirements.every((r) => r.draft));
  const canFollow = plan !== undefined && !monitor;
  // Nothing to do next: no box with only a way to close it.
  if (!composing && !doing.failure && !rooms.length && !hasDraft && !canFollow)
    return null;
  return (
    <section
      aria-label="Project review options"
      className={chatClass("", chatLayout.nextSteps)}
    >
      <div className={chatClass("", chatLayout.actions)}>
        {!composing && !follow && (
          <>
            {rooms.length > 0 && button("Prepare request", () => compose(true))}
            {hasDraft &&
              !opened &&
              (current?.canvasOpen &&
              (review.mode === "revise" || review.mode === "reassess") ? (
                <ApplicationChanges
                  canvas={canvas}
                  project={project}
                  opportunity={opportunity}
                  requirements={review.requirements}
                  {...(review.mode === "reassess" && { fresh: refs })}
                  owner={owner}
                />
              ) : (
                button("Work on draft", () => void run(start))
              ))}
            {opened && !current && (
              <a href={studioChatWorkspacePath("", session)}>
                Open canvas in Chat
              </a>
            )}
            {canFollow && button("Follow this", () => show(true))}

            {button("Dismiss", dismiss)}
          </>
        )}
        {follow && plan && (
          <>
            <span>
              Follow {refs.length} reviewed sources and project membership
              privately for 28 days. Check every 15 minutes. No briefings or
              messages sent.
            </span>
            {button(
              "Start following",
              () =>
                void run(async () => {
                  const first = Date.now() + 3600000;
                  if (
                    !(await save({
                      kind: "monitor",
                      revision: plan.revision,
                      first,
                      weekly: first + 6 * 86400000,
                      project,
                      follow: {
                        session,
                        requirements: review.requirements.map((r) =>
                          r.requirement.slice(0, 160),
                        ),
                        sources: refs,
                      },
                    }))
                  )
                    throw new Error("Unavailable");
                  show(false);
                }),
            )}
            {button("Cancel", () => show(false))}
          </>
        )}
        {composing && !pending && (
          <>
            {rooms.length ? (
              <>
                <NativeSelect
                  aria-label="Direct conversation"
                  value={roomId}
                  onChange={(e) => choose(e.target.value)}
                >
                  <option value="">Choose a colleague</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {labels.get(r.id)}
                    </option>
                  ))}
                </NativeSelect>
                <textarea
                  className={chatClass("", chatLayout.findField)}
                  aria-label="Proposed message"
                  maxLength={1500}
                  disabled={doing.running}
                  value={text}
                  onChange={(e) => edit(e.target.value)}
                />
                {button(
                  "Review message",
                  () =>
                    void run(async () => {
                      if (!selected?.directRecipient) return;
                      const result = await api.rooms.roomPlan(owner, {
                        kind: "prepare",
                        session,
                        roomId,
                        recipient: selected.directRecipient,
                        text,
                      });
                      if (
                        !result.proposal ||
                        result.proposal.audience !==
                          destination(rooms, roomId, selected.directRecipient)
                      )
                        throw new Error("Recipient changed");
                      move("review", {
                        kind: "reviewing",
                        proposal: result.proposal,
                      });
                    }),
                  !selected || !text.trim(),
                  true,
                )}
              </>
            ) : (
              <StudioStatus inline tone={listing ? "busy" : "info"}>
                {listing
                  ? "Loading conversations…"
                  : teamChat
                    ? "You have no direct conversation to send this in. Start one in Chat first."
                    : "This brain has no team chat to send it with. You can copy the question from the answer."}
              </StudioStatus>
            )}
            {button("Cancel", () => compose(false))}
          </>
        )}
        {pending && (
          <>
            <strong>
              To {labels.get(pending.roomId) ?? pending.recipient}
            </strong>
            {pending.messageId ? (
              <a href={studioRoomPath(pending.roomId, pending.messageId)}>
                Sent · Open message
              </a>
            ) : (
              <textarea
                aria-label="Message to send"
                className={chatClass("", chatLayout.findField)}
                readOnly
                rows={Math.min(
                  6,
                  1 +
                    Math.ceil(pending.text.length / 60) +
                    (pending.text.match(/\n/g)?.length ?? 0),
                )}
                value={pending.text}
              />
            )}
            {message.kind === "reviewing" ? (
              <>
                {button(
                  "Send",
                  () => void run(() => send(pending.id)),
                  false,
                  true,
                )}
                {["Edit", "Cancel"].map((label) => (
                  <span key={label}>
                    {button(
                      label,
                      () =>
                        void run(async () => {
                          await api.rooms.roomPlan(owner, {
                            kind: "cancel",
                            id: pending.id,
                            session,
                          });
                          move("takeBack", { kind: "writing" });
                          if (label === "Cancel") compose(false);
                        }),
                    )}
                  </span>
                ))}
              </>
            ) : (
              button("Close", dismiss)
            )}
          </>
        )}
      </div>
      {doing.failure && (
        <StudioStatus tone="error">{doing.failure}</StudioStatus>
      )}
    </section>
  );
}
