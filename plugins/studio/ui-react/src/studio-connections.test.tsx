/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import StudioConnections from "./studio-connections";

let dom: Window;
let restore: RestoreGlobals;
let root: Root;

beforeEach(() => {
  dom = new Window({ url: "https://studio.test/studio" });
  Object.defineProperty(dom, "isSecureContext", {
    value: true,
    configurable: true,
  });
  restore = installDomGlobals(dom, {
    HTMLInputElement: dom.HTMLInputElement,
    HTMLFormElement: dom.HTMLFormElement,
    ResizeObserver: dom.ResizeObserver,
    getComputedStyle: dom.getComputedStyle.bind(dom),
    Event: dom.Event,
    SubmitEvent: dom.SubmitEvent,
    FormData: dom.FormData,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
});

afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

const empty = {
  management: "owner",
  revision: 0,
  listening: false,
  applicationId: null,
  options: null,
};
async function show(
  view: unknown,
  post?: (request: RequestInit) => Response,
): Promise<void> {
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (url, init): Promise<Response> => {
      if (String(url) !== "/api/connections/discord")
        throw new Error("Unexpected endpoint");
      if (init?.method === "POST" && post) return post(init);
      return Response.json(view);
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioConnections />
      </StudioApiProvider>,
    ),
  );
}

for (const [management, message] of [
  ["operator", "operator manages"],
  ["missing-key", "encryption key"],
  ["unavailable", "unavailable"],
] as const) {
  it(`does not ask for a token when management is ${management}`, async () => {
    await show({ ...empty, management });
    expect(document.body.textContent).toContain(message);
    expect(document.querySelector("form")).toBeNull();
  });
}

it("never offers a token field on an insecure origin", async () => {
  Object.defineProperty(dom, "isSecureContext", { value: false });
  await show(empty);
  expect(document.body.textContent).toContain("HTTPS");
  expect(document.querySelector("input")).toBeNull();
});

it("tests without saving and clears the write-only token after a successful save", async () => {
  const requests: RequestInit[] = [];
  const channel = "123456789012345678";
  await show(empty, (request) => {
    requests.push(request);
    const verifiedApplication = "Test bot";
    if (requests.length === 1)
      return Response.json({ ...empty, verifiedApplication });
    return Response.json({
      ...empty,
      revision: 1,
      listening: true,
      verifiedApplication,
      applicationId: "123",
      options: {
        allowedChannels: [channel],
        allowDMs: false,
        requireMention: true,
        useThreads: true,
        captureUrls: false,
      },
    });
  });
  const token = document.querySelector<HTMLInputElement>("#discord-token");
  const channels =
    document.querySelector<HTMLInputElement>("#discord-channels");
  if (!token || !channels) throw new Error("Missing Discord form");
  expect(token.type).toBe("password");
  expect(token.name).toBe("");
  token.value = "synthetic-only";
  channels.value = channel;
  for (const action of ["test", "save"]) {
    const button = document.querySelector<HTMLButtonElement>(
      `button[value=${action}]`,
    );
    if (!button) throw new Error("Missing button");
    await act(async () => button.click());
    const request = requests.at(-1);
    expect(request?.redirect).toBe("error");
    expect(JSON.parse(String(request?.body))).toMatchObject({
      action,
      revision: 0,
      botToken: "synthetic-only",
      options: { allowedChannels: [channel], allowDMs: false },
    });
    if (action === "test")
      expect(document.body.textContent).toContain("Nothing was sent or saved");
  }
  expect(
    document.querySelector<HTMLInputElement>("#discord-token")?.value,
  ).toBe("");
  expect(document.body.textContent).toContain("Listener started");
  expect(document.body.textContent).toContain("Disconnect");
});
