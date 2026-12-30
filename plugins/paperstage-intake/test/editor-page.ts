import {
  Window,
  type HTMLElement,
  type HTMLInputElement,
  type HTMLTextAreaElement,
} from "happy-dom";
import { formDefinitionSchema } from "@brains/forms";
import { PASTE_FORM } from "../src";
import { EDITOR_SCRIPT, renderEditor } from "../src/editor";

/** The editor's page with its whole script running, its clock and its server in the test's hands. */

const ORIGIN = "https://paperstage.example";
const NOON = Date.parse("2026-12-10T12:00:00Z");

/** Something the page asked the server. */
export interface Asked {
  address: string;
  method: string;
  body: unknown;
}

/** What the server answers; an error is a lost connection. */
export type Answer = Response | Error | Promise<Response>;

/** A form sent as a browser sends it: the page is left for what it leads to. */
export interface Posted {
  token: string;
  markdown: string;
}

export interface EditorPage {
  readonly window: Window;
  /** The outline's own field. */
  readonly text: HTMLTextAreaElement;
  readonly asked: Asked[];
  readonly posted: Posted[];
  /** Where the page went by itself. */
  readonly visited: string[];
  /** What the browser keeps for the site, for another page to open with. */
  readonly storage: Map<string, string>;
  find(selector: string): HTMLElement;
  /** Whether it is there and nothing it stands in is hidden. */
  shown(selector: string): boolean;
  said(selector: string): string;
  /** Types in the outline, in place of what it says. */
  type(outline: string): Promise<void>;
  press(selector: string): Promise<void>;
  /** Puts a value in a field, as if typed there. */
  fill(selector: string, value: string): void;
  /** Asks the brain to write an outline, and waits until it has. */
  write(): Promise<void>;
  /** Chooses a file to import. */
  choose(file: { name: string; size?: number }): Promise<void>;
  /** Lets the page's clock run. */
  wait(ms: number): Promise<void>;
  /** The page goes into the browser's history, and comes back as it was left. */
  away(): void;
  back(): Promise<void>;
}

/** What the page's importer makes of a file. */
export interface Importer {
  maxBytes: number;
  importDeck(
    bytes: Uint8Array,
    options: { name: string; pdfjs(): Promise<unknown> },
  ): Promise<unknown>;
}

export interface EditorPageOptions {
  /** What the browser kept from before. */
  storage?: Map<string, string>;
  /** How many characters the browser keeps under one name before it refuses. */
  room?: number;
  /** The page as the server drew it: its form's token, an outline it was sent, a word on why. */
  token?: string;
  outline?: string;
  notice?: string;
  /** The talk it opens to edit. */
  edit?: string;
  search?: string;
  answers?: (asked: Asked) => Answer | undefined;
  /** The importer, when the page has it already. */
  importer?: Importer;
  /** What a script the page loads leaves in it; undefined when it does not load. */
  loads?: () => Importer | undefined | Promise<Importer | undefined>;
}

interface Timer {
  id: number;
  at: number;
  every: number | undefined;
  run: () => void;
}

/** Everything that was under way in the page gets to run. */
const settle = async (rounds = 6): Promise<void> => {
  if (rounds === 0) return;
  await Bun.sleep(0);
  await settle(rounds - 1);
};

/** Timers that go off only as the test lets time pass. */
class Clock {
  now: number = NOON;
  private timers: Timer[] = [];
  private last = 0;

  readonly set = (run: () => void, ms = 0): number => this.add(run, ms);
  readonly repeat = (run: () => void, ms = 0): number => this.add(run, ms, ms);
  readonly clear = (id: number | undefined): void => {
    this.timers = this.timers.filter((timer) => timer.id !== id);
  };

  async pass(ms: number): Promise<void> {
    const until = this.now + ms;
    await this.runUntil(until);
    this.now = until;
  }

  private async runUntil(until: number): Promise<void> {
    await settle();
    const next = this.timers
      .filter((timer) => timer.at <= until)
      .sort((a, b) => a.at - b.at || a.id - b.id)[0];
    if (!next) return;
    this.now = Math.max(this.now, next.at);
    this.timers = this.timers.flatMap((timer) =>
      timer.id !== next.id
        ? [timer]
        : timer.every === undefined
          ? []
          : [{ ...timer, at: this.now + timer.every }],
    );
    next.run();
    await this.runUntil(until);
  }

  private add(run: () => void, ms: number, every?: number): number {
    this.last += 1;
    this.timers.push({ id: this.last, at: this.now + ms, every, run });
    return this.last;
  }
}

const parsed = (body: unknown): unknown => {
  if (typeof body !== "string") return undefined;
  return JSON.parse(body);
};

/** What the server says, as JSON. */
export const reply = (body: unknown, status = 200): Response =>
  Response.json(body, { status });

export async function openEditor(
  options: EditorPageOptions = {},
): Promise<EditorPage> {
  const window = new Window({
    url: `${ORIGIN}/write${options.search ?? ""}`,
    settings: {
      disableJavaScriptFileLoading: true,
      disableCSSFileLoading: true,
      disableIframePageLoading: true,
      handleDisabledFileLoadingAsSuccess: true,
      navigation: { disableMainFrameNavigation: true },
    },
  });
  const { document } = window;
  const storage = options.storage ?? new Map<string, string>();
  const clock = new Clock();
  const asked: Asked[] = [];
  const posted: Posted[] = [];
  const visited: string[] = [];
  document.body.innerHTML = renderEditor(
    formDefinitionSchema.parse(PASTE_FORM.definition),
    {
      token: options.token ?? "",
      ...(options.notice !== undefined && { notice: options.notice }),
      draft: {
        ...(options.outline !== undefined && { markdown: options.outline }),
        ...(options.edit !== undefined && { edit: options.edit }),
      },
    },
  );
  const find = (selector: string): HTMLElement => {
    const found = document.querySelector<HTMLElement>(selector);
    if (!found) throw new Error(`Nothing at ${selector}`);
    return found;
  };
  const text = document.querySelector<HTMLTextAreaElement>(
    'textarea[name="markdown"]',
  );
  if (!text) throw new Error("No outline field");
  // The browser's own sending of the form, unless the script holds it back.
  document.addEventListener("submit", (event) => {
    if (event.defaultPrevented) return;
    event.preventDefault();
    posted.push({
      token:
        document.querySelector<HTMLInputElement>('input[name="token"]')
          ?.value ?? "",
      markdown: text.value,
    });
  });
  const scope = {
    localStorage: {
      getItem: (key: string): string | null => storage.get(key) ?? null,
      setItem: (key: string, value: string): void => {
        if (value.length > (options.room ?? Number.POSITIVE_INFINITY))
          throw new Error("QuotaExceededError");
        storage.set(key, value);
      },
      removeItem: (key: string): void => {
        storage.delete(key);
      },
    },
    location: {
      get href(): string {
        return window.location.href;
      },
      get pathname(): string {
        return window.location.pathname;
      },
      get search(): string {
        return window.location.search;
      },
      get hash(): string {
        return window.location.hash;
      },
      assign: (address: string): void => {
        visited.push(address);
      },
      reload: (): void => {
        visited.push("reload");
      },
    },
    fetch: async (
      address: string,
      init: { method?: string; body?: unknown } = {},
    ): Promise<Response> => {
      const request = {
        address,
        method: init.method ?? "GET",
        body: parsed(init.body),
      };
      asked.push(request);
      const answer = await (options.answers?.(request) ??
        reply({ error: "not-found" }, 404));
      if (answer instanceof Error) throw answer;
      return answer;
    },
    Date: { now: (): number => clock.now },
    setTimeout: clock.set,
    setInterval: clock.repeat,
    clearTimeout: clock.clear,
    clearInterval: clock.clear,
    requestAnimationFrame: (run: () => void): number => clock.set(run),
    cancelAnimationFrame: clock.clear,
  };
  Object.assign(window, {
    PaperstageLive: { render: (): void => {} },
    ...(options.importer && { PaperstageImport: options.importer }),
  });
  // A script the page adds is loaded by the test.
  const { head } = document;
  const append = head.append.bind(head);
  head.append = (...nodes): void => {
    const [script] = nodes;
    if (!(script instanceof window.HTMLScriptElement)) return append(...nodes);
    void Promise.resolve(options.loads?.()).then((importer) => {
      if (importer) Object.assign(window, { PaperstageImport: importer });
      script.dispatchEvent(new window.Event(importer ? "load" : "error"));
    });
  };
  new Function(
    "page",
    "scope",
    `with (page) with (scope) { ${EDITOR_SCRIPT} }`,
  )(window, scope);
  await settle();
  const pageshow = (persisted: boolean): void => {
    const event = new window.Event("pageshow");
    Object.defineProperty(event, "persisted", { value: persisted });
    window.dispatchEvent(event);
  };
  const page: EditorPage = {
    window,
    text,
    asked,
    posted,
    visited,
    storage,
    find,
    shown: (selector) => {
      const element = document.querySelector<HTMLElement>(selector);
      return element !== null && element.closest("[hidden]") === null;
    },
    said: (selector) => find(selector).textContent.trim(),
    type: async (outline) => {
      text.value = outline;
      text.dispatchEvent(new window.Event("input"));
      await clock.pass(2000);
    },
    press: async (selector) => {
      find(selector).click();
      await settle();
    },
    fill: (selector, value) => {
      const field = find(selector);
      if (!("value" in field)) throw new Error(`No field at ${selector}`);
      field.value = value;
    },
    write: async () => {
      page.fill(
        "[data-writer] textarea",
        "A talk about how brains work together",
      );
      await page.press("[data-writer-go]");
      await clock.pass(3000);
    },
    choose: async ({ name, size = 1000 }) => {
      const field = find("[data-import-file]");
      Object.defineProperty(field, "files", {
        configurable: true,
        value: [
          {
            name,
            size,
            type: "",
            arrayBuffer: async (): Promise<ArrayBuffer> => new ArrayBuffer(8),
          },
        ],
      });
      field.dispatchEvent(new window.Event("change"));
      await settle();
    },
    wait: (ms) => clock.pass(ms),
    away: () => {
      window.dispatchEvent(new window.Event("pagehide"));
    },
    back: async () => {
      pageshow(true);
      await settle();
    },
  };
  return page;
}
