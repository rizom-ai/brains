import { randomUUID } from "node:crypto";
import {
  a2aAskContract,
  consultationInterfaceType,
  consultationPeersContract,
  networkAskMessage,
  type AuthPrincipal,
  type ConnectedBrains,
} from "@brains/contracts";
import { getGuestSourceCards } from "@brains/contracts/chat";
import type {
  ChatContext,
  InterfaceRuntime,
} from "@brains/sdk/internal/interface-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import type {
  ConsultationRequest,
  ConsultationResponse,
} from "./consultation-contract";

type Peers = ConnectedBrains["brains"];
type Decision = Extract<ConsultationRequest, { action: "decide" }>;
interface Review {
  id: string;
  userId: string;
  personId: string;
  sessionBinding: string;
  approvalId: string;
  expiresAt: number;
  peers: Peers;
}
interface Offer {
  digest: string;
  expiresAt: number;
  candidates?: Promise<Peers>;
  reviewing?: boolean;
  attempts: number;
  review?: Review;
}
const resultSchema = z.object({
  answers: z
    .array(
      z.object({
        agent: z.string(),
        answer: z.string().trim().min(1).max(64000),
        sources: z.array(z.unknown()),
      }),
    )
    .max(3),
});

/** No operator cards, machine addresses, tool errors, raw peer metadata or
 * guest transcript are part of the account response. Attribute by domain. */
function project(peers: Peers, data: unknown): ConsultationResponse {
  const result = resultSchema.safeParse(data);
  if (!result.success) return { state: "unverified" };
  const replies = peers.flatMap((peer) => {
    const matches = result.data.answers.filter(
      (row) => row.agent === peer.domain,
    );
    const [reply] = matches;
    if (matches.length !== 1 || !reply) return [];
    const cards = getGuestSourceCards([
      {
        kind: "sources",
        id: "sources:tool-results",
        title: "Sources",
        sources: reply.sources,
      },
    ]);
    const sources = cards.flatMap((card) =>
      card.sources.flatMap(({ title, url }) =>
        title &&
        url?.startsWith("https://") &&
        !/\/a2a\/?$/i.test(new URL(url).pathname)
          ? [{ title, url }]
          : [],
      ),
    );
    return [{ ...peer, answer: reply.answer, sources }];
  });
  if (!replies.length) return { state: "unverified" };
  return {
    state: "answered",
    replies,
    unanswered: peers.filter(
      (peer) => !replies.some((reply) => reply.domain === peer.domain),
    ),
  };
}

function context(user: AuthPrincipal, id: string): ChatContext {
  return {
    interfaceType: consultationInterfaceType,
    interfaceId: "web-chat",
    channelId: id,
    channelName: "Ask consultation",
    userPermissionLevel: "public",
    isAnchor: false,
    actor: {
      role: "user",
      interfaceType: consultationInterfaceType,
      identity: {
        kind: "user",
        userId: user.userId,
        ...(user.canonicalId && { canonicalId: user.canonicalId }),
      },
      displayName: user.displayName,
    },
  };
}

type Runtime = Pick<InterfaceRuntime, "auth" | "request" | "hasOwner"> & {
  agent: Pick<InterfaceRuntime["agent"], "chat" | "confirmPendingAction">;
  conversations: Pick<InterfaceRuntime["conversations"], "start" | "get">;
};

/** At most one outbound consultation per admitted, settled and screened
 * question. This bounded, short-lived index grants no authority: ownership,
 * session and the agent's approval gate are checked independently. Restart
 * loses offers, never replays sends. No guest id is used for account chat. */
export class Consultations {
  private readonly offers = new Map<string, Offer>();
  private readonly runtime: Runtime;
  private readonly now: () => number;
  constructor(runtime: Runtime, now: () => number = Date.now) {
    this.runtime = runtime;
    this.now = now;
  }

  available(): boolean {
    return (
      !!this.runtime.auth() &&
      this.runtime.hasOwner(consultationPeersContract) &&
      this.runtime.hasOwner(a2aAskContract)
    );
  }

  forget(id: string): void {
    this.offers.delete(id);
  }

  answered(id: string, question: string): void {
    const now = this.now();
    for (const [key, offer] of this.offers)
      if (offer.expiresAt <= now) this.offers.delete(key);
    if (this.offers.size >= 1024 || question.length > 4000) return;
    this.offers.set(id, {
      digest: sha256Hex(question.trim()),
      expiresAt: now + 10 * 60_000,
      attempts: 0,
    });
  }

  private async peers(question: string): Promise<Peers> {
    const result = await this.runtime.request(consultationPeersContract, {
      question,
    });
    if (result.status !== "answered") return [];
    return result.data.brains.map(({ domain, name }) => ({
      domain,
      name: name.trim().slice(0, 120) || domain,
    }));
  }

  async handle(
    request: Request,
    input: ConsultationRequest,
    retentionSeconds: number,
  ): Promise<ConsultationResponse> {
    const { id } = input;
    const offer = this.offers.get(id);
    const unavailable = { state: "unavailable" } as const;
    if (!offer || offer.expiresAt <= this.now() || !this.available())
      return unavailable;
    const user = await this.runtime.auth()?.resolveSession(request);
    const signedIn =
      user?.status === "active" && !!user.userId && !!user.personId;
    if (this.offers.get(id) !== offer || offer.expiresAt <= this.now())
      return unavailable;
    if (input.action === "decide")
      return signedIn ? this.decide(request, input, user, offer) : unavailable;
    if (offer.digest !== sha256Hex(input.question)) return unavailable;
    const peers = await (offer.candidates ??= this.peers(input.question));
    if (
      !peers.length ||
      this.offers.get(id) !== offer ||
      offer.expiresAt <= this.now()
    )
      return unavailable;
    if (input.action === "offer" || !signedIn)
      return { state: "offer", peers, signedIn };
    if (
      offer.reviewing ||
      offer.attempts >= 3 ||
      (offer.review && offer.review.expiresAt > this.now())
    )
      return unavailable;
    offer.reviewing = true;
    offer.attempts++;
    try {
      request.signal.throwIfAborted();
      const channel = `consultation-${randomUUID()}`;
      await this.runtime.conversations.start({
        sessionId: channel,
        interfaceType: consultationInterfaceType,
        channelId: channel,
        personId: user.personId,
        metadata: {
          channelName: "Ask consultation",
          channelId: channel,
          interfaceType: consultationInterfaceType,
          reviewerId: user.userId,
          consultationUntil: new Date(
            this.now() + retentionSeconds * 1000,
          ).toISOString(),
        },
      });
      const response = await this.runtime.agent.chat(
        input.question,
        channel,
        context(user, channel),
        request.signal,
      );
      const [pending] = response.pendingConfirmations ?? [];
      const recipients = z
        .object({
          question: z.literal(input.question),
          recipients: z.array(z.hostname()),
        })
        .safeParse(pending?.args);
      if (
        this.offers.get(id) !== offer ||
        offer.expiresAt <= this.now() ||
        !pending ||
        response.pendingConfirmations?.length !== 1 ||
        pending.toolName !== "network_ask" ||
        pending.preview !== networkAskMessage(input.question) ||
        !recipients.success ||
        recipients.data.recipients.length !== peers.length ||
        peers.some((peer, i) => recipients.data.recipients[i] !== peer.domain)
      )
        return unavailable;
      const expiresAt = Math.min(offer.expiresAt, this.now() + 120_000);
      // Additional continuity check only: resolveSession remains authoritative.
      // Reject changed browser credentials even for a new login of the same user.
      offer.review = {
        id: channel,
        approvalId: pending.id,
        userId: user.userId,
        personId: user.personId,
        sessionBinding: sha256Hex(request.headers.get("cookie") ?? ""),
        expiresAt,
        peers,
      };
      return {
        state: "review",
        approvalId: pending.id,
        peers,
        message: pending.preview,
        account: user.displayName,
        expiresAt,
      };
    } finally {
      offer.reviewing = false;
    }
  }

  private async decide(
    request: Request,
    input: Decision,
    user: AuthPrincipal,
    offer: Offer,
  ): Promise<ConsultationResponse> {
    const review = offer.review;
    if (
      review?.approvalId !== input.approvalId ||
      review.userId !== user.userId ||
      review.personId !== user.personId ||
      review.sessionBinding !==
        sha256Hex(request.headers.get("cookie") ?? "") ||
      review.expiresAt <= this.now()
    )
      return { state: "unavailable" };
    const channel = await this.runtime.conversations.get(review.id);
    if (
      channel?.interfaceType !== consultationInterfaceType ||
      channel.channelId !== review.id ||
      channel.personId !== user.personId ||
      this.offers.get(input.id) !== offer ||
      review !== offer.review ||
      review.expiresAt <= this.now()
    )
      return { state: "unavailable" };
    // Consume before yielding. A lost acknowledgement is never permission
    // to resubmit, and two concurrent decisions cannot both reach the agent.
    request.signal.throwIfAborted();
    delete offer.review;
    if (input.confirmed) this.forget(input.id);
    const response = await this.runtime.agent.confirmPendingAction(
      review.id,
      input.confirmed,
      review.approvalId,
      context(user, review.id),
      request.signal,
    );
    if (response.approvalState) return { state: "unavailable" };
    if (!input.confirmed) return { state: "cancelled" };
    const result = response.toolResults?.find(
      (tool) => tool.toolName === "network_ask",
    );
    return project(review.peers, result?.data);
  }
}
