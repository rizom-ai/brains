import { installDomGlobals } from "@brains/test-utils";
import {
  QueryClient,
  QueryClientProvider,
  environmentManager,
} from "@tanstack/react-query";
import { Window } from "happy-dom";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { AppFetchProvider, type AppFetch } from "@brains/app-ui-react";
import { StudioChatWorkspace } from "./studio-chat-workspace";
import type { ChatCard } from "@brains/contracts/chat";
import type { StudioChatDraftStore } from "./studio-chat-drafts";
import {
  untilShown,
  watchRequests,
  type RequestWatch,
} from "../../test/fixtures/settled";

export interface StudioChatFixture extends RequestWatch {
  root: Root;
  queryClient: QueryClient;
  windowInstance: Window;
  navigations: string[];
  chatFetch: AppFetch;
  mountChat(
    store: StudioChatDraftStore,
    sessionId?: string | null,
    apiPath?: string,
    question?: string | null,
    canSearchEntries?: boolean,
  ): Promise<void>;
  openDetails(): Promise<void>;
  serveCard(card: ChatCard, job?: () => Response): void;
  close(): Promise<void>;
}

export function click(element: unknown, description: string): void {
  if (
    typeof element !== "object" ||
    element === null ||
    !("click" in element) ||
    typeof element.click !== "function"
  ) {
    throw new Error(`${description} is not interactive`);
  }
  const activate = element.click.bind(element);
  void act(() => activate());
}

export const waitForSessions = (): Promise<void> =>
  untilShown(
    () => document.querySelectorAll(".studio-chat-session").length === 2,
    "the Studio Chat sessions",
  );

/** One DOM, transport, and request tracker per mounted conversation test. */
export function createStudioChatFixture(): StudioChatFixture {
  const originalIsServer = environmentManager.isServer();
  const { watch, held, settle } = watchRequests();
  const windowInstance = new Window({ url: "http://brain.test/chat" });
  const navigations: string[] = [];
  const restoreGlobals = installDomGlobals(windowInstance, {
    HTMLInputElement: windowInstance.HTMLInputElement,
    NodeFilter: windowInstance.NodeFilter,
    HTMLFormElement: windowInstance.HTMLFormElement,
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
  });
  windowInstance.Element.prototype.scrollIntoView = (): void => {};
  const chatFetch: AppFetch = async (
    input: RequestInfo | URL,
  ): Promise<Response> => {
    const url = String(input);
    if (url === "/api/chat/sessions") {
      return Response.json({
        sessions: [
          {
            id: "conversation-1",
            title: "Launch narrative",
            lastActiveAt: "2026-09-02T09:48:00.000Z",
            contextHandoff: {
              version: 1,
              sourceId: "unified-inbox",
              itemId: "item-1",
              titleSeed: "Release decision",
            },
          },
          {
            id: "conversation-2",
            title: "Quarterly review",
            lastActiveAt: "2026-09-02T08:12:00.000Z",
          },
        ],
      });
    }
    if (url.startsWith("/api/chat/messages?id=")) {
      return Response.json({ messages: [] });
    }
    throw new Error(`Unexpected Studio Chat request: ${url}`);
  };

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);

  const fixture: StudioChatFixture = {
    watch,
    held,
    settle,
    root,
    queryClient,
    windowInstance,
    navigations,
    chatFetch,
    mountChat,
    openDetails,
    serveCard,
    close,
  };
  return fixture;

  async function close(): Promise<void> {
    await act(async () => root.unmount());
    fixture.queryClient.clear();
    await windowInstance.happyDOM.abort();
    windowInstance.close();
    environmentManager.setIsServer(() => originalIsServer);
    restoreGlobals();
  }

  async function openDetails(): Promise<void> {
    click(
      document.querySelector('[aria-label="Conversation details and options"]'),
      "Conversation details",
    );
    await settle();
  }
  async function mountChat(
    store: StudioChatDraftStore,
    sessionId: string | null = "conversation-1",
    apiPath = "/api/chat",
    question: string | null = null,
    canSearchEntries = false,
  ): Promise<void> {
    await act(async () =>
      root.render(
        createElement(
          AppFetchProvider,
          { fetch: watch((input, init) => fixture.chatFetch(input, init)) },
          createElement(
            QueryClientProvider,
            { client: fixture.queryClient },
            createElement(StudioChatWorkspace, {
              draftStore: store,
              canSearchEntries,
              apiPath,
              question,
              studioBasePath: "/studio",
              sessionId,
              handoff: null,
              types: [],
              workspaces: [],
              navigate: (href) => navigations.push(href),
              selectEntityType: () => {},
              selectWorkspace: () => {},
            }),
          ),
        ),
      ),
    );
    await settle();
  }

  function serveCard(
    card: ChatCard,
    job: () => Response = () =>
      Response.json({ id: "job-image", status: "completed" }),
  ): void {
    const previous = fixture.chatFetch;
    fixture.chatFetch = async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ): Promise<Response> => {
      const url = String(input);
      if (url.startsWith("/api/chat/messages?id="))
        return Response.json({
          messages: [
            {
              id: "generated",
              role: "assistant",
              content: "Here is your image.",
              cards: [card],
            },
          ],
        });
      if (url.startsWith("/api/chat/jobs/status?id=")) return job();
      return previous(input, init);
    };
  }
}
