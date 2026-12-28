import { useState, type ReactElement } from "react";
import { Button, NativeSelect } from "@brains/app-ui-react";
import { z } from "@brains/utils/zod";
import type { ChatClient } from "@brains/contracts/chat";
import type { Room } from "@brains/contracts";
import {
  studioChatWorkspacePath,
  studioRoomPath,
} from "../../src/chat-workspace";
import { destination, type Proposal } from "../../src/chat-request";
import { useStudioApi } from "./studio-api-context";
import { studioPrincipalId } from "./ui-utils";
import { ApplicationChanges } from "./application-changes";
import { useRoomPlan } from "./use-room-plan";
import { useChatCanvas, type ChatCanvas } from "./use-chat-canvas";
import { chatClass, chatLayout } from "./studio-chat-layout.styles";
import type { PageResults } from "./page-presentation";

const receipt: z.ZodType<Offer> = z.object({
  collaboration: z.object({
    project: z.string().min(1),
    opportunity: z.string().optional(),
    request: z.string().max(1500).optional(),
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
}): ReactElement {
  const { session, owner, review } = offer;
  const { project, opportunity, request } = review.collaboration;
  const api = useStudioApi();
  const { plan, save } = useRoomPlan();
  const other = useChatCanvas({
    chatClient,
    principal: owner,
    session: current ? null : session,
  });
  const { canvas } = current ?? other;
  const [rooms, setRooms] = useState<Room[]>();
  const [roomId, choose] = useState("");
  const [text, edit] = useState(request ?? "");
  const [pending, setPending] = useState<Proposal>();
  const [busy, wait] = useState(false);
  const [notice, tell] = useState("");
  const [uncertain, lock] = useState(false);
  const [opened, open] = useState(false);
  const [follow, show] = useState(false);
  const selected = rooms?.find((r) => r.id === roomId);
  const run = async (
    work: () => Promise<void>,
    sending = false,
  ): Promise<void> => {
    if (busy || studioPrincipalId() !== owner) return;
    wait(true);
    tell("");
    try {
      await work();
    } catch {
      if (sending) lock(true);
      tell(
        sending
          ? "Delivery unconfirmed. Check the conversation before sending anything else."
          : "Unavailable or changed. Check the sources and try again.",
      );
    } finally {
      wait(false);
    }
  };
  const body = review.requirements
    .map((r) => `## ${r.requirement}\n\n${r.draft ?? ""}`)
    .join("\n\n");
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
  ): ReactElement => (
    <Button
      size="sm"
      type="button"
      variant="outline"
      disabled={busy || disabled}
      onClick={action}
    >
      {label}
    </Button>
  );
  const start = async (): Promise<void> => {
    if (!(await canvas.flush(true)) || canvas.hasDocument()) {
      tell("Check the open canvas first. Your draft is unchanged.");
      return;
    }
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
  return (
    <section
      aria-label="Project review options"
      className={chatClass("", chatLayout.canvas)}
    >
      <div className={chatClass("", chatLayout.actions)}>
        {!rooms && !follow && (
          <>
            {button(
              "Prepare request",
              () =>
                void run(async () => {
                  const list = await api.rooms.listRooms();
                  if (list.owner !== owner) throw new Error("Account changed");
                  setRooms(
                    list.rooms.filter(
                      (r) =>
                        r.directRecipient &&
                        destination([r], r.id, r.directRecipient),
                    ),
                  );
                }),
            )}
            {opportunity &&
              body &&
              review.requirements.every((r) => r.draft) &&
              !opened &&
              (current?.canvasOpen && review.mode === "revise" ? (
                <ApplicationChanges
                  canvas={canvas}
                  project={project}
                  opportunity={opportunity}
                  requirements={review.requirements}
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
            {plan && !monitor && button("Follow this", () => show(true))}

            {button("Dismiss", dismiss)}
          </>
        )}
        {follow && plan && (
          <>
            <span>
              Follow {refs.length} reviewed sources and project membership
              privately for 28 days. Check every 15 minutes, with daily and
              weekly project briefings. No messages sent.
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
                        sources: refs,
                      },
                    }))
                  )
                    throw new Error("Unavailable");
                  show(false);
                  tell("Following privately for 28 days.");
                }),
            )}
            {button("Cancel", () => show(false))}
          </>
        )}
        {rooms && !pending && (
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
                      {r.name} · {r.directRecipient} · {r.id}
                    </option>
                  ))}
                </NativeSelect>
                <textarea
                  className={chatClass("", chatLayout.findField)}
                  aria-label="Proposed message"
                  maxLength={1500}
                  disabled={busy}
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
                      setPending(result.proposal);
                    }),
                  !selected || !text.trim(),
                )}
              </>
            ) : (
              <span>No joined one-to-one conversations available.</span>
            )}
            {button("Cancel", () => setRooms(undefined))}
          </>
        )}
        {pending && (
          <>
            <strong>
              {selected?.name} · {pending.recipient} · {pending.roomId}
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
                rows={5}
                value={pending.text}
              />
            )}
            {!pending.claimed && !uncertain ? (
              <>
                {button(
                  "Send",
                  () =>
                    void run(async () => {
                      const result = await api.rooms.roomPlan(owner, {
                        kind: "send",
                        session,
                        id: pending.id,
                      });
                      if (!result.proposal?.messageId)
                        throw new Error("Unconfirmed");
                      setPending(result.proposal);
                    }, true),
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
                          setPending(undefined);
                          if (label === "Cancel") setRooms(undefined);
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
      {notice && <p role="status">{notice}</p>}
    </section>
  );
}
