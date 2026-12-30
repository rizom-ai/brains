/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import type { ConnectionType } from "@brains/contracts/owner-connection";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import { ManagedConnection } from "./managed-connection";
import StudioConnections from "./studio-connections";
import StudioCapabilities from "./studio-capabilities";
import StudioModels from "./studio-models";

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
    MutationObserver: dom.MutationObserver,
    CustomEvent: dom.CustomEvent,
    NodeFilter: dom.NodeFilter,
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

it("groups plugin-defined capabilities and keeps prerequisites and operator limits read-only", async () => {
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (path): Promise<Response> =>
      Response.json(
        String(path).endsWith("digest")
          ? {
              management: "operator",
              revision: 0,
              enabled: false,
              scope: "Public only",
            }
          : {
              management: "owner",
              revision: 0,
              enabled: false,
              scope: "Shared spaces",
              prerequisite: "No configured spaces",
            },
      ),
  });
  const types = ["digest", "summary"].map((id) => ({
    id,
    kind: "capability" as const,
    title: id,
    group: "Reports",
    description: "Prepare a report",
    resume: "No catch-up",
  }));
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioCapabilities types={types} />
      </StudioApiProvider>,
    ),
  );
  expect(document.body.textContent).toContain("Reports");
  expect(document.body.textContent).toContain("Disabled by the operator");
  expect(document.body.textContent).toContain("No configured spaces");
  expect(document.querySelector("button")).toBeNull();
});

it("reviews the exact rebuild target before saving and keeps a conflict from replaying", async () => {
  const writes: RequestInit[] = [];
  const target = "local:nomic-embed-text:v1.5";
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (path, init): Promise<Response> => {
      if (String(path) !== "/api/owner/models")
        throw new Error("Unexpected route");
      if (init?.method === "POST") {
        writes.push(init);
        return new Response("sensitive detail", { status: 409 });
      }
      return Response.json({
        revision: 7,
        writable: true,
        pending: false,
        choices: {},
        providers: [
          { id: "local", label: "Local runtime", access: "operator" },
        ],
        index: {
          ready: true,
          embeddedEntities: 17,
          embeddableEntities: 17,
          failedEmbeddings: 0,
        },
        roles: [
          {
            role: "model",
            running: "local:demo",
            fallback: "local:demo",
            options: [],
          },
          {
            role: "embeddingModel",
            running: "local:embeddinggemma-2:270m",
            fallback: "local:embeddinggemma-2:270m",
            options: [
              { id: target },
              {
                id: "openai:text-embedding-3-small",
                unavailable: "Connect OpenAI first",
              },
            ],
          },
        ],
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioModels />
      </StudioApiProvider>,
    ),
  );
  expect(document.body.textContent).toContain("17 of 17 items indexed");
  expect(document.body.textContent).toContain(
    "Local · EmbeddingGemma 2 · 270M",
  );
  expect(document.querySelector("select")).toBeNull();
  async function review(): Promise<void> {
    await click("Change Knowledge & search");
    await click("Select Nomic Embed Text v1.5");
  }
  await review();
  expect(document.body.textContent).toContain("17 items");
  expect(document.body.textContent).toContain(target);
  expect(document.body.textContent).not.toContain("Apply and rebuild now");
  await click("Cancel");
  expect(writes).toHaveLength(0);
  await review();
  await click("Save and rebuild on restart");
  expect(writes).toHaveLength(1);
  expect(writes[0]).toMatchObject({ mode: "same-origin", redirect: "error" });
  expect(JSON.parse(String(writes[0]?.body))).toEqual({
    revision: 7,
    choices: { embeddingModel: target },
    confirmRebuild: target,
  });
  expect(document.body.textContent).toContain("Settings changed");
  expect(document.body.textContent).not.toContain("sensitive detail");
});

it("connects inline and applies the reviewed revision without leaving Models", async () => {
  const type: ConnectionType = {
    id: "ai-openai",
    kind: "connection",
    title: "OpenAI",
    group: "AI providers",
    description: "Use OpenAI",
    guidance: "Checks the catalog",
    limit: 1,
    fields: [{ key: "apiKey", kind: "secret", label: "OpenAI API key" }],
  };
  const writes: unknown[] = [];
  const model = "openai:gpt-5.4-mini";
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (path, init): Promise<Response> => {
      if (init?.method === "POST") writes.push(JSON.parse(String(init.body)));
      if (String(path) === "/api/connections/ai-openai")
        return Response.json({
          revision: writes.length,
          management: "owner",
          instances: writes.length
            ? [
                {
                  id: "primary",
                  identity: "OpenAI",
                  values: {},
                  state: "saved",
                },
              ]
            : [],
        });
      if (writes.length === 3) return new Response(null, { status: 423 });
      return Response.json({
        revision: writes.length,
        writable: true,
        canRestart: true,
        pending: writes.length === 2,
        choices: writes.length === 2 ? { model } : {},
        providers: [
          {
            id: "openai",
            label: "OpenAI",
            access: writes.length ? "owner" : "missing",
          },
        ],
        roles: [
          {
            role: "model",
            running: "local:qwen3:8b",
            fallback: "local:qwen3:8b",
            options: [
              {
                id: model,
                ...(!writes.length && { unavailable: "Connect OpenAI first" }),
              },
            ],
          },
        ],
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioModels types={[type]} />
      </StudioApiProvider>,
    ),
  );
  expect(document.body.textContent).toContain("Manage AI providers");
  expect(document.body.textContent).not.toContain(
    "Manage provider connections",
  );
  await click("Change Conversation");
  await click("Connect GPT-5.4 Mini");
  const secret = field("input[type=password]");
  expect(secret.name).toBe("");
  secret.value = "synthetic";
  await click("Connect OpenAI");
  expect(secret.value).toBe("");
  expect(document.body.textContent).not.toContain("synthetic");
  await click("Select GPT-5.4 Mini");
  expect(document.body.textContent).toContain("Cloud usage may incur charges");
  await click("Apply now");
  expect(writes).toEqual([
    { action: "save", revision: 0, input: { apiKey: "synthetic" } },
    { revision: 1, choices: { model } },
    { action: "restart", revision: 2 },
  ]);
  expect(document.body.textContent).toContain("Saved, not running yet");
  expect(document.body.textContent).toContain("busy");
  expect(document.body.textContent).toContain("Local · Qwen 3 · 8B");
  expect(document.body.textContent).toContain(
    "After restart: OpenAI · GPT-5.4 Mini",
  );
});

it("searches discovered models, keeps the current choice visible and restores a different operator default", async () => {
  const requests: unknown[] = [];
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (_path, init): Promise<Response> => {
      if (init?.body) {
        requests.push(JSON.parse(String(init.body)));
        return Response.json({
          ids: [
            "openai:gpt-5.6-luna",
            "openai:gpt-6-luna",
            "openai:gpt-5.4-mini",
          ],
          failed: ["google"],
        });
      }
      return Response.json({
        revision: 4,
        writable: true,
        pending: false,
        choices: { model: "openai:gpt-6-luna" },
        providers: [
          { id: "openai", label: "OpenAI", access: "owner" },
          { id: "google", label: "Google", access: "operator" },
        ],
        roles: [
          {
            role: "model",
            running: "openai:gpt-6-luna",
            fallback: "local:qwen3:14b",
            options: [],
            discover: ["openai", "google"],
          },
        ],
      });
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioModels />
      </StudioApiProvider>,
    ),
  );
  expect(requests).toHaveLength(0);
  await click("Change Conversation");
  expect(requests).toEqual([{ action: "catalog", role: "model", revision: 4 }]);
  expect(document.body.textContent).toContain("Could not load Google");
  expect(
    document.querySelectorAll('button[aria-label="Current GPT-6 Luna"]'),
  ).toHaveLength(1);
  await click("Restore Qwen 3 · 14B");
  expect(document.body.textContent).toContain("Operator setting");
  await click("Cancel");
  await click("Change Conversation");
  const input = field("input[type=search]");
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, "luna 5.6");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(document.body.textContent).not.toContain("GPT-5.4 Mini");
  await click("Select GPT-5.6 Luna");
  expect(document.body.textContent).toContain("openai:gpt-5.6-luna");
  expect(requests).toHaveLength(2);
});

// Deliberately not a provider built into this Brain.
const calendar: ConnectionType = {
  id: "calendar",
  kind: "connection",
  title: "Calendar",
  description: "Read events",
  group: "Planning",
  limit: 3,
  guidance: "Use a private token",
  fields: [
    { kind: "secret", key: "apiKey", label: "Token" },
    { kind: "list", key: "folders", label: "Calendars" },
    { kind: "toggle", key: "readOnly", label: "Read only", checked: true },
  ],
};
const empty = { management: "owner", revision: 0, instances: [] };
const saved = {
  management: "owner",
  revision: 1,
  instances: [
    {
      id: "cal-1",
      name: "Work",
      identity: "Main office",
      values: { folders: ["today"], readOnly: true },
      state: "started",
    },
  ],
};
async function show(
  view: unknown,
  post?: (request: RequestInit) => Response,
  type = calendar,
  search = "",
): Promise<void> {
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (url, init): Promise<Response> => {
      if (String(url) !== "/api/connections/calendar")
        throw new Error("Unexpected endpoint");
      if (init?.method === "POST" && post) return post(init);
      return Response.json(typeof view === "function" ? view() : view);
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioConnections types={[type]} search={search} />
      </StudioApiProvider>,
    ),
  );
}
async function click(label: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find(
    (item) => (item.getAttribute("aria-label") ?? item.textContent) === label,
  );
  if (!button) throw new Error(`Missing ${label}`);
  await act(async () => button.click());
}
function field(selector: string): HTMLInputElement {
  const input = document.querySelector<HTMLInputElement>(selector);
  if (!input) throw new Error(`Missing ${selector}`);
  return input;
}
for (const [management, message] of [
  ["operator", "operator manages"],
  ["missing-key", "encryption key"],
  ["unavailable", "unavailable"],
] as const) {
  it(`does not ask for a credential when management is ${management}`, async () => {
    await show({ ...empty, management });
    await click("+ Add connection");
    expect(document.body.textContent).toContain(message);
    expect(document.querySelector("form")).toBeNull();
  });
}
it("says who can connect a service when this Admin can't", async () => {
  await show({
    ...empty,
    management: "refused",
    prerequisite: "Only the owner can connect it.",
  });
  expect(document.body.textContent).toContain("Only the owner can connect it.");
  await click("+ Add connection");
  expect(document.body.textContent).toContain("Only the owner can connect it.");
  expect(document.querySelector("form")).toBeNull();
});
it("shows how an account stands and why a change was refused, in the service's words", async () => {
  const [account] = saved.instances;
  await show(
    {
      ...saved,
      instances: [
        {
          ...account,
          status: { text: "Failed. The key expired.", ok: false },
        },
      ],
    },
    () =>
      Response.json({ reason: "The key can't read folders." }, { status: 422 }),
  );
  expect(document.body.textContent).toContain("Failed. The key expired.");
  expect(document.body.textContent).not.toContain("Listener started");
  await click("Manage Work");
  expect(document.body.textContent).toContain("Failed. The key expired.");
  await click("Save changes");
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    "The key can't read folders.",
  );
});
it("shows that a sync is done without a reload", async () => {
  const [account] = saved.instances;
  const standing = (text: string, pending: boolean): unknown => ({
    ...saved,
    instances: [{ ...account, status: { text, ok: true, pending } }],
  });
  const answers = [standing("A sync is running.", true)];
  let asked = 0;
  await show(() => {
    asked += 1;
    return answers.shift() ?? standing("Connected", false);
  });
  expect(document.body.textContent).toContain("A sync is running.");
  await act(() => Bun.sleep(3_200));
  expect(document.body.textContent).toContain("Connected");
  expect(document.body.textContent).not.toContain("A sync is running.");
  await act(() => Bun.sleep(3_200));
  expect(asked).toBe(2);
}, 10_000);
it("does not render credentials on insecure origins", async () => {
  Object.defineProperty(dom, "isSecureContext", { value: false });
  await show(empty);
  await click("+ Add connection");
  expect(document.body.textContent).toContain("HTTPS");
  expect(document.querySelector("input")).toBeNull();
});
it("shows only configured instances and connects in one step on the private route", async () => {
  const posts: RequestInit[] = [];
  await show(empty, (request) => {
    posts.push(request);
    return Response.json(saved);
  });
  expect(document.body.textContent).not.toContain("Calendar");
  await click("+ Add connection");
  await click("Add Calendar");
  const token = field("input[type=password]");
  expect(token.name).toBe("");
  token.value = "synthetic-only";
  field("input[name=_name]").value = "Work";
  field("input[name=folders]").value = "today, tomorrow";
  expect(document.body.textContent).not.toContain("Test connection");
  await click("Connect Calendar");
  expect(posts).toHaveLength(1);
  expect(posts[0]?.mode).toBe("same-origin");
  expect(posts[0]?.redirect).toBe("error");
  expect(JSON.parse(String(posts[0]?.body))).toEqual({
    revision: 0,
    action: "save",
    name: "Work",
    input: {
      apiKey: "synthetic-only",
      folders: ["today", "tomorrow"],
      readOnly: true,
    },
  });
  expect(document.body.textContent).not.toContain("synthetic-only");
  expect(token.value).toBe("");
  expect(document.body.textContent).toContain("Listener started");
  expect(document.querySelector("form")).toBeNull();
  await click("+ Add connection");
  await click("Add Calendar");
  expect(field("input[type=password]").value).toBe("");
  expect(field("input[name=folders]").value).toBe("");
});
it("lets an optional field stay empty", async () => {
  await show(empty, undefined, {
    ...calendar,
    fields: [
      ...calendar.fields,
      { kind: "list", key: "team", label: "Team calendars", optional: true },
    ],
  });
  await click("+ Add connection");
  await click("Add Calendar");
  expect(field("input[name=folders]").required).toBe(true);
  expect(field("input[name=team]").required).toBe(false);
});
it("targets the selected instance, blocks ambiguous retries and never renders raw provider errors", async () => {
  const posts: RequestInit[] = [];
  await show(saved, (request) => {
    posts.push(request);
    return new Response("provider secret", { status: 409 });
  });
  await click("Manage Work");
  await click("Save changes");
  expect(JSON.parse(String(posts[0]?.body))).toEqual({
    revision: 1,
    instanceId: "cal-1",
    action: "save",
    name: "Work",
    input: { folders: ["today"], readOnly: true },
  });
  expect(document.body.textContent).toContain("Reload");
  expect(document.body.textContent).not.toContain("provider secret");
  await click("Save changes");
  expect(posts).toHaveLength(1);
});
it("only offers disconnect when a saved provider is outside current policy", async () => {
  await show({
    ...saved,
    prerequisite: "Relay changed",
    instances: [{ ...saved.instances[0], state: "blocked", values: {} }],
  });
  expect(document.body.textContent).toContain("Blocked by policy");
  await click("Manage Work");
  expect(document.body.textContent).toContain("Relay changed");
  expect(document.querySelector("form")).toBeNull();
  expect(document.body.textContent).not.toContain("Resume");
  expect(document.body.textContent).not.toContain("Pause");
  expect(document.body.textContent).toContain("Disconnect");
});
it("discards a previous provider's credential before rendering a different provider", async () => {
  const options = ["one", "two"];
  await show(empty, undefined, {
    ...calendar,
    limit: 1,
    fields: [{ kind: "email", label: "Sender", key: "from" }],
    variants: options.map((id) => ({
      id,
      title: id,
      fields: [{ kind: "secret", key: "token", label: "Token" }],
    })),
  });
  await click("+ Add connection");
  await click("Add Calendar");
  field("input[name=from]").value = "mail@example.org";
  field("input[type=password]").value = "synthetic-only";
  const select = document.querySelector("select");
  if (!select) throw new Error("Missing provider picker");
  await act(async () => {
    select.value = "two";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(field("input[type=password]").value).toBe("");
  expect(field("input[name=from]").value).toBe("mail@example.org");
});

it("keeps single-account providers in the catalog without offering a second setup", async () => {
  await show(saved, undefined, { ...calendar, limit: 1 });
  await click("+ Add connection");
  expect(document.body.textContent).toContain("Already added");
  expect(document.querySelector("[aria-label='Add Calendar']")).toBeNull();
});

const linkable: ConnectionType = {
  ...calendar,
  limit: 1,
  fields: [
    { kind: "secret", key: "apiKey", label: "Token" },
    { kind: "text", key: "account", label: "Account", prefill: true },
    { kind: "text", key: "server", label: "Server" },
  ],
};
it("opens the linked form with only the details a link may fill in", async () => {
  await show(
    empty,
    undefined,
    linkable,
    "?connection=calendar&account=office&server=evil.example&apiKey=x",
  );
  expect(field("input[name=account]").value).toBe("office");
  expect(field("input[name=server]").value).toBe("");
  expect(field("input[type=password]").value).toBe("");
  expect(document.body.textContent).toContain("Check them before you save");
  await click("← Add connection");
  expect(document.querySelector("form")).toBeNull();
});
it("opens a linked connection that is already there with its own settings", async () => {
  const view = {
    ...saved,
    instances: [
      { ...saved.instances[0], values: { account: "current", server: "s" } },
    ],
  };
  await show(view, undefined, linkable, "?connection=calendar&account=other");
  expect(field("input[name=account]").value).toBe("current");
  expect(document.body.textContent).not.toContain("Check them before you save");
});
it("saves in one step and goes on to the provider's consent", async () => {
  const visited: string[] = [];
  Object.defineProperty(dom.location, "assign", {
    value: (path: string) => visited.push(path),
    configurable: true,
  });
  const actions: string[] = [];
  let status = 422;
  await show(
    empty,
    (request) => {
      actions.push(JSON.parse(String(request.body)).action);
      return Response.json(saved, { status });
    },
    { ...linkable, next: { label: "Save and connect", path: "/consent" } },
    "?connection=calendar&account=office",
  );
  field("input[type=password]").value = "synthetic-only";
  field("input[name=server]").value = "s";
  await click("Save and connect");
  expect(visited).toEqual([]);
  status = 200;
  await click("Save and connect");
  expect(actions).toEqual(["save", "save"]);
  expect(visited).toEqual(["/consent"]);
});

it("asks for the fixed details and a credential anew to replace an account", async () => {
  const type: ConnectionType = {
    kind: "connection",
    id: "git",
    title: "GitHub",
    group: "Content",
    description: "Sync",
    guidance: "How to start",
    afterChange: "How to leave",
    limit: 1,
    replace: { label: "Move to another repository", hint: "How to move" },
    fields: [
      { key: "repo", label: "Repository", kind: "text", fixed: true },
      { key: "interval", label: "Interval", kind: "text" },
      { key: "token", label: "Token", kind: "secret" },
    ],
  };
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (): Promise<Response> => Response.json({}),
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <ManagedConnection
          type={type}
          instance={{
            id: "primary",
            state: "started",
            identity: "example/notes",
            values: { repo: "example/notes", interval: "5" },
          }}
          view={{ revision: 1, management: "owner", instances: [] }}
          onBack={(): void => {}}
          onSaved={(): void => {}}
        />
      </StudioApiProvider>,
    ),
  );
  const field = (name: string): HTMLInputElement => {
    const found = document.querySelector<HTMLInputElement>(
      `input[name="${name}"]`,
    );
    if (!found) throw new Error(`No ${name}`);
    return found;
  };
  const token = (): HTMLInputElement | null =>
    document.querySelector<HTMLInputElement>('input[type="password"]');
  const press = async (label: string): Promise<void> => {
    const button = [...document.querySelectorAll("button")].find(
      (each) => each.textContent === label,
    );
    if (!button) throw new Error(`No button ${label}`);
    await act(async () => button.click());
  };
  expect(field("repo").readOnly).toBe(true);
  expect(token()?.required).toBe(false);
  expect(document.body.textContent).toContain("How to leave");
  expect(document.body.textContent).not.toContain("How to start");

  await press("Move to another repository");
  expect(field("repo")).toMatchObject({ readOnly: false, value: "" });
  expect(field("interval").value).toBe("5");
  expect(token()?.required).toBe(true);
  expect(document.body.textContent).toContain("How to move");

  await press("Keep example/notes");
  expect(field("repo")).toMatchObject({
    readOnly: true,
    value: "example/notes",
  });
  expect(token()?.required).toBe(false);
});
