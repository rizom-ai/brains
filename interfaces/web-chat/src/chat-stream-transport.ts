import type {
  JobProgressEvent,
  MessageInterfaceOutput,
  MessageTransport,
  MessageTransportEdit,
  MessageTransportSend,
  ToolStatusUpdate,
} from "@brains/sdk/internal/interface-runtime";
import { type ActiveStream, writeText as writeStreamText } from "./chat-stream";
import { webChatInterfaceType } from "./config";
import { toProgressData, toToolStatusData } from "./event-data";
import type { StreamWriter } from "./stream-writer";

/**
 * The chat streams open in the browser, and how the runtime's message
 * coordination writes to them: messages, edits, job progress and tool statuses.
 */
export class ChatStreamTransport {
  readonly activeStreams: Map<string, ActiveStream> = new Map();
  private readonly createId: (prefix: string) => string;

  constructor(createId: (prefix: string) => string) {
    this.createId = createId;
  }

  /** How the runtime's message coordination writes to an open chat stream. */
  transport(): MessageTransport {
    return {
      send: (request): void => {
        this.sendToStream(request);
      },
      sendWithId: (request) => this.sendToStreamWithId(request),
      edit: (request) => this.editInStream(request),
      progressEvent: (event) => this.writeProgress(event),
      toolStatus: (update) => this.writeToolStatus(update),
    };
  }

  private sendToStream(request: MessageTransportSend): void {
    const stream = this.getActiveStream(request.channelId);
    if (!stream) return;
    this.writeText(
      stream.writer,
      this.toTextOutput(request.message),
      "progress",
    );
  }

  private async sendToStreamWithId(
    request: MessageTransportSend,
  ): Promise<string | undefined> {
    const stream = this.getActiveStream(request.channelId);
    if (!stream) return undefined;
    return this.writeText(
      stream.writer,
      this.toTextOutput(request.message),
      "progress",
    );
  }

  private async editInStream(request: MessageTransportEdit): Promise<boolean> {
    const stream = this.getActiveStream(request.channelId);
    if (!stream) return false;
    stream.writer.write({
      type: "data-progress",
      id: request.messageId,
      data: { message: this.toTextOutput(request.message) },
      transient: true,
    });
    return true;
  }

  private toTextOutput(output: MessageInterfaceOutput): string {
    return typeof output === "string" ? output : (output.fallbackText ?? "");
  }

  /** A job's progress, written to its conversation's open stream, as the class handled it in place of the runtime. */
  private async writeProgress(event: JobProgressEvent): Promise<void> {
    if (
      event.metadata.interfaceType !== webChatInterfaceType ||
      typeof event.metadata.conversationId !== "string"
    ) {
      return;
    }

    const stream = this.getActiveStream(event.metadata.conversationId);
    if (!stream) return;

    stream.writer.write({
      type: "data-progress",
      id: `progress:${event.id}`,
      data: toProgressData(event),
      transient: event.status === "processing" || event.status === "pending",
    });
  }

  private async writeToolStatus(update: ToolStatusUpdate): Promise<void> {
    if (
      update.interfaceType !== webChatInterfaceType ||
      typeof update.channelId !== "string"
    ) {
      return;
    }

    const stream = this.getActiveStream(update.channelId);
    if (!stream) return;

    stream.writer.write({
      type: "data-status",
      id: this.createId("tool-status"),
      data: toToolStatusData(update),
      transient: true,
    });
  }

  private getActiveStream(channelId: string | null): ActiveStream | undefined {
    if (!channelId) return undefined;
    return this.activeStreams.get(channelId);
  }

  writeText(writer: StreamWriter, text: string, prefix: string): string {
    return writeStreamText(writer, text, prefix, (nextPrefix) =>
      this.createId(nextPrefix),
    );
  }
}
