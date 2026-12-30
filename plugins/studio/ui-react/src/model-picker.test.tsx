/** @jsxImportSource react */
import type { ConnectionType } from "@brains/contracts/owner-connection";
import type { ModelView } from "@brains/contracts/owner-models";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { ModelPicker } from "./model-picker";
import { ModelProviderEditor } from "./model-providers";
import { StudioApiProvider } from "./studio-api-context";

const role: ModelView["roles"][number] = {
  role: "model",
  running: "openai:gpt-5.4-mini",
  fallback: "openai:gpt-5.4-mini",
  options: [],
  discover: ["openai"],
};
const view: ModelView = {
  revision: 4,
  writable: true,
  pending: false,
  choices: {},
  providers: [{ id: "openai", label: "OpenAI", access: "owner" }],
  roles: [role],
};
const openai: ConnectionType = {
  id: "ai-openai",
  kind: "connection",
  title: "OpenAI",
  group: "AI providers",
  description: "Use OpenAI",
  guidance: "Checks the catalog",
  limit: 1,
  fields: [{ key: "apiKey", kind: "secret", label: "OpenAI API key" }],
};
const account = {
  management: "owner",
  revision: 4,
  instances: [
    { id: "primary", identity: "Main account", values: {}, state: "saved" },
  ],
};

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
let answers: Deferred<Response>[];

beforeEach(() => {
  dom = new Window({ url: "https://studio.test/studio" });
  Object.defineProperty(dom, "isSecureContext", { value: true });
  restore = installDomGlobals(dom, {
    HTMLInputElement: dom.HTMLInputElement,
    HTMLFormElement: dom.HTMLFormElement,
    MutationObserver: dom.MutationObserver,
    getComputedStyle: dom.getComputedStyle.bind(dom),
    Event: dom.Event,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  answers = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

function show(element: ReactElement): Promise<void> {
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (): Promise<Response> => {
      const answer = deferred<Response>();
      answers.push(answer);
      return answer.promise;
    },
  });
  return act(async () =>
    root.render(<StudioApiProvider api={api}>{element}</StudioApiProvider>),
  );
}
const answer = (response: Response): Promise<void> =>
  act(async () => answers.at(-1)?.resolve(response));
const shown = (): string => document.body.textContent;

it("reads the models again when they could not be read", async () => {
  await show(
    <ModelPicker
      task={role}
      view={view}
      types={[]}
      onSaved={async () => undefined}
      select={() => undefined}
      back={() => undefined}
    />,
  );
  expect(shown()).toContain("Checking available models…");
  await answer(new Response("private detail", { status: 503 }));
  expect(shown()).toContain("Could not load the model catalog. Try again");
  expect(shown()).not.toContain("Checking available models…");
  expect(shown()).not.toContain("private detail");
  expect(
    document.querySelector('button[aria-label="Current GPT-5.4 Mini"]'),
  ).not.toBeNull();

  const retry = [...document.querySelectorAll("button")].find(
    (each) => each.textContent === "Try again",
  );
  await act(async () => retry?.click());
  expect(shown()).toContain("Checking available models…");
  expect(shown()).not.toContain("Could not load");
  await answer(Response.json({ ids: ["openai:gpt-6-luna"], failed: [] }));
  expect(answers).toHaveLength(2);
  expect(shown()).not.toContain("Checking available models…");
  expect(
    document.querySelector('button[aria-label="Select GPT-6 Luna"]'),
  ).not.toBeNull();
});

const editor = (
  <ModelProviderEditor
    provider="openai"
    view={view}
    types={[openai]}
    back={() => undefined}
    onSaved={async () => undefined}
  />
);

it("opens a provider's account", async () => {
  await show(editor);
  expect(shown()).toBe("Loading provider…");
  await answer(Response.json(account));
  expect(shown()).toContain("Main account");
});

it("opens no account that does not match the settings on screen", async () => {
  await show(editor);
  await answer(Response.json({ ...account, revision: 5 }));
  expect(document.querySelector("[role=alert]")?.textContent).toBe(
    "Could not open this provider. Reload to check the latest settings.",
  );
  expect(shown()).toContain("← Models");
});
