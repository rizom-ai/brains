import type {
  ClassRuntimeState,
  WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import type {
  ActionEvent,
  Channel,
  Message,
  MessageContext,
  Thread,
} from "chat";
import type { ChatWebhookMap } from "./types";
import type { SlackChatAdapterConfig } from "./config";

/**
 * The slice of the Chat SDK app the interface drives. Handler registration
 * (the turn-routing binding) stays with the interface; this owns the HTTP
 * surface (the webhook routes) and initialize/shutdown.
 *
 * Type-only "chat" imports here — this module pulls in no SDK at runtime, so it
 * (and its unit test) stay free of Chat SDK module mocks. Construction lives in
 * `createChatSdkApp`, injected via `buildApp`.
 */
/**
 * Slack keeps 40,000 characters of a message and sends them as text and as
 * blocks; of an edited message, also as it was. JSON may write each in six
 * bytes.
 */
const SLACK_MAX_BODY_BYTES = 4 * 1024 * 1024;

export interface ChatSdkApp {
  initialize(): Promise<void>;
  shutdown(): Promise<void>;
  webhooks?: ChatWebhookMap;
  onDirectMessage(
    handler: (
      thread: Thread,
      message: Message,
      channel: Channel,
      context?: MessageContext,
    ) => Promise<void>,
  ): void;
  onNewMention(
    handler: (
      thread: Thread,
      message: Message,
      context?: MessageContext,
    ) => Promise<void>,
  ): void;
  onNewMessage(
    pattern: RegExp,
    handler: (
      thread: Thread,
      message: Message,
      context?: MessageContext,
    ) => Promise<void>,
  ): void;
  onSubscribedMessage(
    handler: (
      thread: Thread,
      message: Message,
      context?: MessageContext,
    ) => Promise<void>,
  ): void;
  onAction(handler: (event: ActionEvent) => Promise<void>): void;
  onAction(
    actionIds: string[] | string,
    handler: (event: ActionEvent) => Promise<void>,
  ): void;
  /** A channel to post into outside a received message, by its chat SDK id. */
  channel(channelId: string): Channel;
  /** A thread to post into outside a received message, by its chat SDK id. */
  thread(threadId: string): Thread;
}

/** The messages waiting for a turn, across starts and stops of the app. */
export interface LeftWaiting {
  /** Answers those of an instance that crashed, once the app runs. */
  answerLeftWaiting(): Promise<void>;
  /** Answers this app's own, while it can still reach the platforms. */
  leave(): Promise<void>;
}

export interface BuiltChatApp {
  app: ChatSdkApp;
  waiting: LeftWaiting;
}

interface ChatSdkAppHostDeps {
  /** The Slack adapter's mode gates its webhook route. */
  slack: SlackChatAdapterConfig | undefined;
  /** Construct the Chat SDK app (see createChatSdkApp); injected so this stays SDK-free. */
  buildApp: (runtimeState: ClassRuntimeState) => BuiltChatApp;
}

/** Owns the multi-adapter Chat SDK lifecycle and HTTP surface. */
export class ChatSdkAppHost {
  private readonly deps: ChatSdkAppHostDeps;
  private built: BuiltChatApp | undefined;

  constructor(deps: ChatSdkAppHostDeps) {
    this.deps = deps;
  }

  /** Construct the Chat SDK app. Returns it so the interface can register handlers. */
  build(runtimeState: ClassRuntimeState): ChatSdkApp {
    this.built = this.deps.buildApp(runtimeState);
    return this.built.app;
  }

  /** The built app, for handler registration by the interface. Undefined before build(). */
  get instance(): ChatSdkApp | undefined {
    return this.built?.app;
  }

  async answerLeftWaiting(): Promise<void> {
    await this.built?.waiting.answerLeftWaiting();
  }

  async leave(): Promise<void> {
    await this.built?.waiting.leave();
  }

  async initialize(): Promise<void> {
    if (!this.instance) throw new Error("Chat SDK app not initialized");
    await this.instance.initialize();
  }

  async shutdown(): Promise<void> {
    await this.instance?.shutdown();
  }

  getWebRoutes(
    ownerDiscord?: (request: Request) => Promise<ChatSdkApp | undefined>,
  ): WebRouteDefinition[] {
    return [
      {
        path: "/api/webhooks/chat/discord",
        method: "POST",
        public: true,
        handler: async (request: Request): Promise<Response> => {
          const app = (await ownerDiscord?.(request)) ?? this.instance;
          if (!app?.webhooks?.discord) {
            return new Response("Discord chat webhook not configured", {
              status: 404,
            });
          }
          return app.webhooks.discord(request);
        },
      },
      {
        path: "/api/webhooks/chat/slack",
        method: "POST",
        public: true,
        maxBodyBytes: SLACK_MAX_BODY_BYTES,
        handler: async (request: Request): Promise<Response> => {
          if (
            this.deps.slack?.mode !== "webhook" ||
            !this.instance?.webhooks?.slack
          ) {
            return new Response("Slack chat webhook not configured", {
              status: 404,
            });
          }
          return this.instance.webhooks.slack(request);
        },
      },
    ];
  }
}
