/** @jsxImportSource react */
import type { CapabilityView } from "@brains/contracts/owner-capability";
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "./api";
import { StudioApiProvider } from "./studio-api-context";
import StudioCapabilities from "./studio-capabilities";

const paused: CapabilityView = {
  management: "owner",
  revision: 4,
  enabled: false,
  scope: "Shared spaces",
};

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
let writes: unknown[];
/** The brain's answer to a change, given when the test says so. */
let change: Deferred<Response>;

beforeEach(() => {
  dom = new Window({ url: "https://studio.test/studio" });
  Object.defineProperty(dom, "isSecureContext", { value: true });
  restore = installDomGlobals(dom, {
    MutationObserver: dom.MutationObserver,
    CustomEvent: dom.CustomEvent,
    NodeFilter: dom.NodeFilter,
    getComputedStyle: dom.getComputedStyle.bind(dom),
    Event: dom.Event,
  });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  writes = [];
  change = deferred();
});
afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

async function open(
  read: () => Response = () => Response.json(paused),
): Promise<void> {
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (_path, init): Promise<Response> => {
      if (init?.method !== "POST") return read();
      writes.push(JSON.parse(String(init.body)));
      return change.promise;
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <StudioCapabilities
          types={[
            {
              id: "digest",
              kind: "capability",
              title: "Digest",
              group: "Reports",
              description: "Prepare a report",
              resume: "No catch-up",
            },
          ]}
        />
      </StudioApiProvider>,
    ),
  );
}
const buttons = (): HTMLButtonElement[] => [
  ...document.querySelectorAll("button"),
];
async function click(label: string): Promise<void> {
  const button = buttons().find((each) => each.textContent === label);
  if (!button) throw new Error(`Missing ${label}`);
  await act(async () => button.click());
}
const status = (): string | undefined =>
  document.querySelector("[role=status]")?.textContent;
const problem = (): string | undefined =>
  document.querySelector("[role=alert]")?.textContent;
const asked = (): boolean =>
  document.querySelector("[role=alertdialog]") !== null;

it("changes a capability only after a yes", async () => {
  await open();
  expect(status()).toBe("Paused");
  await click("Enable Digest");
  await click("Cancel");
  expect(asked()).toBe(false);
  expect(writes).toEqual([]);

  await click("Enable Digest");
  await click("Enable");
  expect(writes).toEqual([{ action: "enable", revision: 4 }]);
  expect(asked()).toBe(true);
  expect(buttons().every((each) => each.disabled)).toBe(true);
  await act(async () =>
    change.resolve(Response.json({ ...paused, revision: 5, enabled: true })),
  );
  expect(asked()).toBe(false);
  expect(status()).toBe("Enabled");
  expect(buttons().map((each) => each.textContent)).toEqual(["Pause Digest"]);
});

for (const [code, message] of [
  [409, "Another admin changed this setting."],
  [500, "Could not confirm the change."],
] as const)
  it(`offers no second try after a ${code}`, async () => {
    await open();
    await click("Enable Digest");
    await click("Enable");
    await act(async () =>
      change.resolve(new Response("private detail", { status: code })),
    );
    expect(asked()).toBe(false);
    expect(status()).toBe("Unknown");
    expect(problem()).toContain(message);
    expect(document.body.textContent).not.toContain("private detail");
    expect(document.body.textContent).toContain("Shared spaces");
    expect(buttons()).toHaveLength(0);
  });

it("offers no change of a policy it could not read", async () => {
  await open(() => new Response(null, { status: 503 }));
  expect(status()).toBe("Unknown");
  expect(problem()).toContain("Could not read the policy.");
  expect(buttons()).toHaveLength(0);
});
