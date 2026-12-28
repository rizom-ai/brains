import type { MessageInterfaceOutput } from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import type { CardElement } from "chat";
import { rendersCards } from "./chat-platform";
import { agentTurnFailedMessage } from "@brains/contracts";

export interface ChatCardOutput {
  card: CardElement;
  fallbackText?: string;
}

const chatCardElementSchema = z.looseObject({
  type: z.literal("card"),
  children: z.array(z.looseObject({ type: z.string() })),
  imageUrl: z.string().optional(),
  subtitle: z.string().optional(),
  title: z.string().optional(),
});

const chatCardOutputSchema = z.object({
  card: z.custom<CardElement>(
    (value) => chatCardElementSchema.safeParse(value).success,
  ),
  fallbackText: z.string().optional(),
});

export function toChatCardOutput(
  output: MessageInterfaceOutput,
): ChatCardOutput | undefined {
  const parsed = chatCardOutputSchema.safeParse(output);
  if (!parsed.success) return undefined;

  const { card, fallbackText } = parsed.data;
  return fallbackText === undefined ? { card } : { card, fallbackText };
}

export function toPlatformPostOutput(
  channelId: string | null,
  output: MessageInterfaceOutput,
): ChatCardOutput | string | undefined {
  if (typeof output === "string") return undefined;
  const cardOutput = toChatCardOutput(output);
  if (!cardOutput) return undefined;
  if (!rendersCards(channelId) && cardOutput.fallbackText) {
    return cardOutput.fallbackText;
  }
  return cardOutput;
}

export function formatChatNoticePayload(
  message: string,
  title = "Approval notice",
): ChatCardOutput {
  return {
    card: {
      type: "card",
      title,
      children: [{ type: "text", content: message }],
    },
    fallbackText: message,
  };
}

/** Says only that it failed: the error itself belongs in the log. */
export function formatChatErrorPayload(): MessageInterfaceOutput {
  return {
    card: {
      type: "card",
      title: "Message failed",
      children: [{ type: "text", content: agentTurnFailedMessage }],
    },
    fallbackText: agentTurnFailedMessage,
  };
}
