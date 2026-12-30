/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { deferred, type Deferred } from "@brains/utils/deferred";
import { afterEach, beforeEach, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { StudioApi } from "../api";
import { StudioApiProvider } from "../studio-api-context";
import { useAccountPush } from "./account-push";

const scope = "https://studio.test/studio";
const subscription = {
  endpoint: "https://push.test/device",
  toJSON: (): unknown => ({
    endpoint: "https://push.test/device",
    keys: { auth: "a", p256dh: "p" },
  }),
  unsubscribe: async (): Promise<boolean> => true,
};

let dom: Window;
let restore: RestoreGlobals;
let root: Root;
let subscribed: boolean;
/** What the person answers when the browser asks. */
let permission: NotificationPermission;
/** The brain's answers to what is asked after the first look. */
let answer: Deferred<Response>;
let asked: string[];

const registration = {
  scope,
  active: {
    scriptURL: `${scope}/sw.js`,
    postMessage: (_message: unknown, [port]: MessagePort[]): void =>
      port?.postMessage(true),
  },
  pushManager: {
    getSubscription: async (): Promise<unknown> =>
      subscribed ? subscription : null,
    subscribe: async (): Promise<unknown> => {
      subscribed = true;
      return subscription;
    },
  },
};

beforeEach(() => {
  dom = new Window({ url: scope });
  const notification = {
    permission: "default",
    requestPermission: async (): Promise<NotificationPermission> => permission,
  };
  Object.defineProperties(dom, {
    isSecureContext: { value: true },
    Notification: { value: notification },
    PushManager: { value: {} },
  });
  Object.defineProperty(dom.navigator, "serviceWorker", {
    value: { getRegistration: async (): Promise<unknown> => registration },
  });
  restore = installDomGlobals(dom, { Notification: notification });
  root = createRoot(document.body.appendChild(document.createElement("div")));
  subscribed = false;
  permission = "granted";
  asked = [];
});
afterEach(async () => {
  await act(async () => root.unmount());
  await dom.happyDOM.abort();
  dom.close();
  restore();
});

function Probe(): ReactElement | null {
  const push = useAccountPush("/studio", true);
  return push ? (
    <>
      <b>{push.summary}</b>
      {push.control}
    </>
  ) : null;
}
async function open(enabled: boolean): Promise<void> {
  subscribed = enabled;
  const api = new StudioApi({
    basePath: "/studio",
    fetch: async (_path, init): Promise<Response> => {
      const { action } = JSON.parse(String(init?.body));
      if (action === "status")
        return Response.json({
          available: true,
          enabled,
          publicKey: "key",
          inbox: true,
          approvals: false,
        });
      asked.push(action);
      answer = deferred();
      return answer.promise;
    },
  });
  await act(async () =>
    root.render(
      <StudioApiProvider api={api}>
        <Probe />
      </StudioApiProvider>,
    ),
  );
  // The worker says over a message channel whether it can show a test.
  await act(async () => Bun.sleep(10));
}
function button(label: string): HTMLButtonElement {
  const found = [...document.querySelectorAll("button")].find(
    (each) => each.textContent === label,
  );
  if (!found) throw new Error(`Missing ${label}`);
  return found;
}
const click = (label: string): Promise<void> =>
  act(async () => button(label).click());
const reply = (response: Response): Promise<void> =>
  act(async () => answer.resolve(response));
const summary = (): string | undefined =>
  document.querySelector("b")?.textContent;
const problem = (): string | undefined =>
  document.querySelector("[role=alert]")?.textContent;
const testing = (): string | undefined =>
  document.querySelector("[role=status]")?.textContent;

it("turns reminders on, and says why when it could not", async () => {
  await open(false);
  expect(summary()).toBe("Off");
  permission = "denied";
  await click("Turn on");
  expect(problem()).toContain("Allow notifications in your browser settings");
  expect(asked).toEqual([]);

  permission = "granted";
  await click("Turn on");
  expect(problem()).toBeUndefined();
  expect(summary()).toBe("Updating…");
  expect(button("Updating…").disabled).toBe(true);
  await reply(new Response("private detail", { status: 500 }));
  expect(problem()).toBe(
    "Could not update notifications. Reload Account and try again.",
  );
  expect(summary()).toBe("Off");

  await click("Turn on");
  await reply(Response.json({ enabled: true }));
  expect(problem()).toBeUndefined();
  expect(summary()).toBe("On");
});

it("turns reminders off", async () => {
  await open(true);
  await click("Turn off");
  expect(summary()).toBe("Updating…");
  await reply(Response.json({ enabled: false }));
  expect(asked).toEqual(["disable"]);
  expect(summary()).toBe("Off");
  expect(problem()).toBeUndefined();
});

it("sends one test at a time, and never claims one failed", async () => {
  await open(true);
  await click("Send test notification");
  expect(testing()).toContain("Sending in five seconds.");
  expect(button("Send test notification").disabled).toBe(true);
  await reply(new Response(null, { status: 429 }));
  expect(testing()).toContain("Wait 30 seconds");

  await click("Send test notification");
  await act(async () => answer.reject(new Error("Offline")));
  expect(testing()).toContain("Studio couldn’t confirm the test.");

  await click("Send test notification");
  await reply(Response.json({ accepted: true }));
  expect(testing()).toContain("Push service accepted the test.");
  expect(asked).toEqual(["test", "test", "test"]);
});

it("turns the switch off when a test finds the device no longer subscribed", async () => {
  await open(true);
  await click("Send test notification");
  await reply(new Response(null, { status: 409 }));
  expect(summary()).toBe("Off");
  expect(problem()).toBe(
    "Notifications are off on this device. Turn them on to test again.",
  );
  expect(button("Turn on").disabled).toBe(false);
});
