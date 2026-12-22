import type { InterfaceRuntime } from "@brains/sdk/internal/interface-runtime";

export type ChatRead = "sessions" | "history" | "draft" | "canvas";
export type ChatReadOutcome = "ok" | "partial" | "failed";
export type ReportChatRead = (read: ChatRead, outcome: ChatReadOutcome) => void;
export async function observeChatRead(
  read: ChatRead,
  run: () => Promise<Response>,
  report?: ReportChatRead,
): Promise<Response> {
  try {
    const response = await run();
    if (response.ok)
      report?.(read, response.headers.has("X-Chat-Omitted") ? "partial" : "ok");
    else if (response.status >= 500) report?.(read, "failed");
    return response;
  } catch (cause) {
    report?.(read, "failed");
    throw cause;
  }
}

/** Per-process evidence from real, authorized reads. No caller, conversation,
 * response, exception or timing data is included. Don't log every autosave. */
export function chatReadChecks(
  logger: Pick<InterfaceRuntime["logger"], "info" | "warn">,
): ReportChatRead {
  const seen = new Map<ChatRead, ChatReadOutcome>();
  return (read, outcome): void => {
    if (seen.get(read) === outcome) return;
    seen.set(read, outcome);
    const message = `studio-chat-read ${read} ${outcome}`;
    if (outcome === "ok") logger.info(message);
    else logger.warn(message);
  };
}
