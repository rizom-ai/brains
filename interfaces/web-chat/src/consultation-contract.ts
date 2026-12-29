import { z } from "@brains/utils/zod";

// This is intentionally not a chat/tool API. A decision names one server-held
// review. It cannot carry a message, recipient, role or confirmation token.
const locator = z.string().min(1).max(256);
const question = z.string().trim().min(1).max(4000);
export type ConsultationRequest = { id: string } & (
  | { action: "offer" | "review"; question: string }
  | { action: "decide"; approvalId: string; confirmed: boolean }
);
export const consultationRequest: z.ZodType<ConsultationRequest> =
  z.discriminatedUnion("action", [
    z.strictObject({ action: z.literal("offer"), id: locator, question }),
    z.strictObject({ action: z.literal("review"), id: locator, question }),
    z.strictObject({
      action: z.literal("decide"),
      id: locator,
      approvalId: locator,
      confirmed: z.boolean(),
    }),
  ]);
interface Peer {
  domain: string;
  name: string;
}
const peer = z.strictObject({
  domain: z.hostname(),
  name: z.string().min(1).max(120),
});
const peers = z.array(peer).min(1).max(3);
export type ConsultationResponse =
  | { state: "unavailable" | "cancelled" | "unverified" }
  | { state: "offer"; peers: Peer[]; signedIn: boolean }
  | {
      state: "review";
      peers: Peer[];
      approvalId: string;
      message: string;
      expiresAt: number;
      account: string;
    }
  | {
      state: "answered";
      replies: (Peer & {
        answer: string;
        sources: { title: string; url: string }[];
      })[];
      unanswered: Peer[];
    };
export const consultationResponse: z.ZodType<ConsultationResponse> =
  z.discriminatedUnion("state", [
    z.strictObject({ state: z.literal("unavailable") }),
    z.strictObject({ state: z.literal("offer"), peers, signedIn: z.boolean() }),
    z.strictObject({
      state: z.literal("review"),
      peers,
      approvalId: locator,
      message: z.string().min(1),
      expiresAt: z.number(),
      account: z.string(),
    }),
    z.strictObject({ state: z.literal("cancelled") }),
    z.strictObject({ state: z.literal("unverified") }),
    z.strictObject({
      state: z.literal("answered"),
      replies: z
        .array(
          peer.extend({
            answer: z.string().min(1),
            sources: z.array(
              z.strictObject({
                title: z.string(),
                url: z.url({ protocol: /^https$/ }),
              }),
            ),
          }),
        )
        .min(1)
        .max(3),
      unanswered: z.array(peer).max(3),
    }),
  ]);
