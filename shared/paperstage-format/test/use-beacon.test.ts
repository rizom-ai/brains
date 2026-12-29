import { describe, expect, it } from "bun:test";
import { z } from "@brains/utils/zod";
import {
  BROWSER_USE_KINDS,
  USE_BEACON_SCRIPT,
  USE_EVENTS_PATH,
} from "../src/use-beacon";

type Listener = (event: {
  type: string;
  target?: unknown;
  detail?: unknown;
}) => void;

interface Sent {
  url: string;
  init: RequestInit;
}

/** The script as a page runs it, over a page with these elements. */
function page(options: { has: string[]; path?: string; agent?: string }): {
  sent: Sent[];
  click(selector: string): void;
  seen: unknown[];
  emit(kind: string): void;
} {
  const listeners: Record<string, Listener[]> = {};
  const seen: unknown[] = [];
  const document = {
    readyState: "complete",
    addEventListener: (type: string, listener: Listener): void => {
      (listeners[type] ??= []).push(listener);
    },
    dispatchEvent: (event: { type: string; detail?: unknown }): boolean => {
      seen.push(event.detail);
      for (const listener of listeners[event.type] ?? []) listener(event);
      return true;
    },
    querySelector: (selector: string): object | null =>
      options.has.includes(selector) ? {} : null,
  };
  class CustomEvent {
    readonly type: string;
    readonly detail: unknown;
    constructor(type: string, init: { detail: unknown }) {
      this.type = type;
      this.detail = init.detail;
    }
  }
  const sent: Sent[] = [];
  const fetch = async (url: string, init: RequestInit): Promise<Response> => {
    sent.push({ url, init });
    return new Response(null, { status: 204 });
  };
  new Function(
    "document",
    "location",
    "navigator",
    "fetch",
    "CustomEvent",
    USE_BEACON_SCRIPT,
  )(
    document,
    { pathname: options.path ?? "/paperstage/abc" },
    {
      userAgent: options.agent ?? "Mozilla/5.0 (X11; Linux x86_64)",
      platform: "Linux x86_64",
      maxTouchPoints: 0,
    },
    fetch,
    CustomEvent,
  );
  return {
    sent,
    seen,
    emit: (kind): void => {
      document.dispatchEvent({ type: "paperstage:use", detail: { kind } });
    },
    click: (selector): void => {
      const target = {
        closest: (asked: string): object | null =>
          asked
            .split(",")
            .map((part) => part.trim())
            .includes(selector)
            ? {}
            : null,
      };
      for (const listener of listeners["click"] ?? [])
        listener({ type: "click", target });
    },
  };
}

const bodies = (sent: Sent[]): unknown[] =>
  sent.map(({ init }) => JSON.parse(String(init.body)));

describe("the use beacon", () => {
  it("counts a talk's page as played, by its path", () => {
    const { sent } = page({
      has: [".paperstage"],
      path: "/paperstages/a-talk",
    });
    expect(bodies(sent)).toEqual([
      { kind: "played", path: "/paperstages/a-talk" },
    ]);
    expect(sent[0]?.url).toBe(USE_EVENTS_PATH);
    // Fire and forget, and no cookie goes with it.
    expect(sent[0]?.init).toMatchObject({
      method: "POST",
      keepalive: true,
      credentials: "omit",
    });
  });

  it("records page-local milestones once without a draft, full referrer or identifier", () => {
    const { sent, emit } = page({
      has: [".ps-editor__frame:not([data-edit])", "[data-paperstage-preview]"],
      path: "/write",
    });
    for (const kind of [
      "first-change",
      "first-change",
      "create-request",
      "create-request",
      "private text",
    ])
      emit(kind);
    expect(bodies(sent)).toEqual([
      { kind: "editor-open" },
      { kind: "first-change" },
      { kind: "create-request" },
    ]);
    expect(
      sent.every(
        ({ init }) =>
          init.referrerPolicy === "origin" && init.credentials === "omit",
      ),
    ).toBe(true);
  });

  it("omits unlisted keys and excludes the creation receipt from link opens", () => {
    const has = [".paperstage", "[data-owner-only]"];
    const shared = page({ has, path: "/paperstage/private-key" });
    expect(bodies(shared.sent)).toEqual([{ kind: "shared-open" }]);
    const receipt = page({ has: [...has, "details[data-new]"] });
    receipt.emit("link-copied");
    receipt.emit("link-copied");
    expect(bodies(receipt.sent)).toEqual([{ kind: "link-copied" }]);
  });

  it("counts no play in the editor, whose stage is a draft", () => {
    const { sent } = page({
      has: [".paperstage", "[data-paperstage-preview]"],
    });
    expect(sent).toEqual([]);
  });

  it("counts the player's saves and the editor's, and Play", () => {
    const { sent, click, seen } = page({ has: [] });
    click(".ps-save-pdf");
    click("[data-menu-pdf]");
    click(".ps-save-video");
    click("[data-menu-video]");
    click(".ps-download");
    click("[data-play-open]");
    click(".something-else");
    expect(bodies(sent)).toEqual([
      { kind: "pdf-print" },
      { kind: "pdf-print" },
      { kind: "video" },
      { kind: "video" },
      { kind: "download" },
      { kind: "play-open" },
    ]);
    // Each is a DOM event first, for anything else on the page to hear.
    expect(seen).toHaveLength(6);
  });

  it("tells a phone's PDF, its pages drawn 16:9, from a computer's print", () => {
    const { sent, click } = page({
      has: [],
      agent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)",
    });
    click(".ps-save-pdf");
    expect(bodies(sent)).toEqual([{ kind: "pdf-phone" }]);
  });

  it("sends only kinds on the fixed list", () => {
    const { sent, click } = page({ has: [".paperstage"] });
    for (const selector of [
      ".ps-save-pdf",
      ".ps-save-video",
      ".ps-download",
      "[data-play-open]",
    ])
      click(selector);
    const kinds = z.array(z.object({ kind: z.string() })).parse(bodies(sent));
    expect(kinds).toHaveLength(5);
    for (const { kind } of kinds)
      expect<readonly string[]>(BROWSER_USE_KINDS).toContain(kind);
  });
});
