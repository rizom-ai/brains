import { describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import {
  DEFAULT_TRUSTED_PROXY,
  visitorAddress,
  type TrustedProxy,
} from "@brains/utils/network";
import {
  FormAdmission,
  FormIntake,
  resolveFormPolicy,
  type FormPolicyOverrides,
} from "@brains/forms";
import { CONTACT_ADMISSION, CONTACT_SLOTS, contactRequestTarget } from "../src";
import { createContactRequestPlugin } from "./contact-plugins";
import { contactDefinition, contactHandlers, input } from "./intake-fixture";

const origin = "https://brain.test";

type Handlers = ReturnType<typeof contactHandlers>;
type Visitor = Parameters<Handlers["handle"]>[1];

/** What the host makes of a request from the proxy on the container network. */
function through(
  headers: Record<string, string>,
  proxy: TrustedProxy = DEFAULT_TRUSTED_PROXY,
): Visitor {
  const remoteAddress = "172.18.0.2";
  const visitor = visitorAddress(remoteAddress, new Headers(headers), proxy);
  return { remoteAddress, ...(visitor ? { visitorAddress: visitor } : {}) };
}

// The generated deployment, which sets no proxy: Cloudflare names the visitor,
// and Kamal's proxy passes that on beside the edge it saw itself.
const busy = through({
  "cf-connecting-ip": "203.0.113.5",
  "x-forwarded-for": "172.68.10.20",
});
const other = through({
  "cf-connecting-ip": "198.51.100.9",
  "x-forwarded-for": "172.68.10.20",
});

async function contactForm(
  overrides: FormPolicyOverrides = {},
): Promise<Handlers> {
  const harness = createPluginHarness();
  await harness.installPlugin(createContactRequestPlugin());
  const state = harness.getMockShell().getRuntimeState();
  const policy = resolveFormPolicy(overrides, origin);
  const admission = new FormAdmission(
    state,
    policy.admission,
    CONTACT_ADMISSION,
  );
  const intake = new FormIntake({
    form: contactDefinition,
    target: contactRequestTarget,
    admission,
    entities: harness.getEntityService(),
    state,
    slots: CONTACT_SLOTS,
    enqueueNotification: async (): Promise<void> => {},
  });
  return contactHandlers(admission, intake, {
    ...policy.http,
    trustForwardedProto: undefined,
  });
}

const open = (form: Handlers, visitor: Visitor): Promise<Response> =>
  form.handle(new Request(`${origin}/contact`), visitor);

async function send(
  form: Handlers,
  visitor: Visitor,
  message: string,
): Promise<number> {
  const page = await (await open(form, visitor)).text();
  const token = /name="token" value="([a-f0-9]{64})"/.exec(page)?.[1] ?? "";
  const response = await form.handle(
    new Request(`${origin}/contact`, {
      method: "POST",
      body: new URLSearchParams({
        token,
        ...input,
        message,
        website: "",
      }).toString(),
      headers: {
        origin,
        "content-type": "application/x-www-form-urlencoded",
      },
    }),
    visitor,
  );
  return response.status;
}

/** How often it works before it is refused, at most `most` times. */
async function untilRefused(
  attempt: (count: number) => Promise<boolean>,
  most: number,
  count = 0,
): Promise<number> {
  return count < most && (await attempt(count))
    ? untilRefused(attempt, most, count + 1)
    : count;
}

describe("one visitor of the contact form", () => {
  it("cannot close it for everyone by opening its page", async () => {
    const form = await contactForm();
    const opened = await untilRefused(
      async () => (await open(form, busy)).status === 200,
      1100,
    );
    expect(opened).toBe(250);
    expect((await open(form, other)).status).toBe(200);
    expect(await send(form, other, "From someone else")).toBe(303);
  });

  it("cannot close it for everyone by sending notes", async () => {
    const form = await contactForm();
    const sent = await untilRefused(
      async (count) => (await send(form, busy, `Note ${count}`)) === 303,
      120,
    );
    expect(sent).toBe(25);
    expect(await send(form, other, "From someone else")).toBe(303);
  });
});

describe("the contact form behind a proxy the brain was not told about", () => {
  // nginx, Caddy or Traefik: every visitor in the world has the proxy's address.
  const anyone = through({ "x-forwarded-for": "203.0.113.5" });

  it("takes as many page views as the whole form does, not one network's", async () => {
    const form = await contactForm({
      admission: {
        globalRequests: 40,
        globalForms: 40,
        networkRequests: 10,
        networkForms: 10,
      },
    });
    const opened = await untilRefused(
      async () => (await open(form, anyone)).status === 200,
      50,
    );
    expect(opened).toBe(40);
  });

  it("takes as many notes as the whole form does, not one network's", async () => {
    const form = await contactForm();
    const sent = await untilRefused(
      async (count) => (await send(form, anyone, `Note ${count}`)) === 303,
      120,
    );
    expect(sent).toBe(100);
  });

  it("limits each network again once it is told", async () => {
    const form = await contactForm();
    const told = through({ "x-forwarded-for": "203.0.113.5" }, "reverse-proxy");
    const sent = await untilRefused(
      async (count) => (await send(form, told, `Note ${count}`)) === 303,
      120,
    );
    expect(sent).toBe(25);
  });
});
