import { describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { FormAdmission, FormIntake, resolveFormPolicy } from "@brains/forms";
import { CONTACT_ADMISSION, CONTACT_SLOTS, contactRequestTarget } from "../src";
import { createContactRequestPlugin } from "./contact-plugins";
import { contactDefinition, contactHandlers, input } from "./intake-fixture";

const origin = "https://brain.test";

type Handlers = ReturnType<typeof contactHandlers>;
type Visitor = Parameters<Handlers["handle"]>[1];

// Behind the proxy: one socket peer, and each visitor as the host resolved it.
const busy: Visitor = {
  remoteAddress: "10.0.0.2",
  visitorAddress: "203.0.113.5",
};
const other: Visitor = {
  remoteAddress: "10.0.0.2",
  visitorAddress: "198.51.100.9",
};

async function contactForm(): Promise<Handlers> {
  const harness = createPluginHarness();
  await harness.installPlugin(createContactRequestPlugin());
  const state = harness.getMockShell().getRuntimeState();
  const policy = resolveFormPolicy({}, origin);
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
