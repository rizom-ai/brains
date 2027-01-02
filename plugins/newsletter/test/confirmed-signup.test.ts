import { afterEach, describe, expect, it, setSystemTime } from "bun:test";
import { newsletterConfirmedContract } from "@brains/contracts/newsletter-subscribers";
import {
  newsletterSubscribersContract,
  notificationsSendContract,
  sendNotificationSchema,
} from "@brains/contracts";
import {
  createServicePluginContext,
  type Plugin,
  type WebRouteDefinition,
} from "@brains/plugins";
import { createPluginHarness, expectSuccess } from "@brains/plugins/test";
import {
  siteBuilderSlotsContract,
  type SiteSlotContribution,
} from "@brains/site-composition";
import { createMockLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import type { ButtondownFetch } from "../src/provider/lib/buttondown-client";
import type { ResendFetch } from "../src/provider/resend/resend-client";
import {
  createButtondownPlugin,
  createResendPlugin,
} from "./newsletter-plugins";

const SITE = "https://brain.test";
const GONE = "gone@example.com";
const config = {
  apiKey: "resend-key",
  segmentId: "segment-1",
  from: "Rizom <newsletter@example.com>",
  topicId: "topic-1",
};

interface Contact {
  unsubscribed: boolean;
  inSegment: boolean;
  /** Left the newsletter's topic, and still a contact of its list. */
  leftTopic?: boolean;
}

interface Mail {
  to: string | undefined;
  title: string;
  body: string;
  html: string | undefined;
  sensitivity: string;
}

interface Brain {
  harness: ReturnType<typeof createPluginHarness>;
  plugin: Plugin;
  /** What Resend holds, by address. */
  contacts: Map<string, Contact>;
  /** Every request made to Resend. */
  calls: string[];
  mails: Mail[];
  transport: { works: boolean };
  resend: { works: boolean };
  signUp(
    email: string,
  ): ReturnType<ReturnType<typeof createPluginHarness>["executeTool"]>;
  ask(
    email: string,
    options?: { confirmed?: boolean },
  ): Promise<string | undefined>;
  slots(): Promise<SiteSlotContribution[]>;
  link(index?: number): string;
  open(link: string): Promise<Response>;
  confirm(link: string): Promise<Response>;
}

const harnesses: ReturnType<typeof createPluginHarness>[] = [];
afterEach(async () => {
  setSystemTime();
  for (const harness of harnesses.splice(0)) await harness.reset();
});

/** A brain with a Resend newsletter, its own mail unless told otherwise, and
 * one contact who unsubscribed. */
async function brain(
  options: {
    mail?: boolean;
    plugin?: (fetch: ResendFetch) => Plugin;
  } = {},
): Promise<Brain> {
  const contacts = new Map<string, Contact>([
    [GONE, { unsubscribed: true, inSegment: false }],
    ["reader@example.com", { unsubscribed: false, inSegment: true }],
  ]);
  const calls: string[] = [];
  const mails: Mail[] = [];
  const transport = { works: true };
  const resend = { works: true };
  const fetchFn: ResendFetch = async (url, init) => {
    const method = init.method ?? "GET";
    const path = decodeURIComponent(new URL(url).pathname);
    calls.push(`${method} ${path}`);
    if (!resend.works) return Response.json({}, { status: 500 });
    if (method === "POST" && path === "/contacts") {
      const { email } = z
        .object({ email: z.string() })
        .parse(JSON.parse(String(init.body)));
      contacts.set(email, { unsubscribed: false, inSegment: true });
      return Response.json({ id: `contact-${email}` });
    }
    const email = path.split("/")[2] ?? "";
    const contact = contacts.get(email);
    if (!contact) return Response.json({}, { status: 404 });
    if (method === "PATCH" && path === `/contacts/${email}`)
      contact.unsubscribed = false;
    if (method === "POST" && path.includes("/segments/"))
      contact.inSegment = true;
    if (method === "GET" && path.endsWith("/segments"))
      return Response.json({
        data: contact.inSegment ? [{ id: "segment-1" }] : [],
      });
    if (method === "GET" && path.endsWith("/topics"))
      return Response.json({
        data: [
          {
            id: "topic-1",
            subscription: contact.leftTopic ? "opt_out" : "opt_in",
          },
        ],
      });
    return Response.json({ id: `contact-${email}`, email, ...contact });
  };

  const harness = createPluginHarness({ domain: "brain.test" });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  if (options.mail !== false) {
    const registry = shell.getChannelRegistry();
    registry.registerDescriptor("email-transport", {
      type: "email",
      displayName: "Email",
      subjectLabel: "Email address",
    });
    registry.registerDeliveryProvider("email-transport", {
      channelType: "email",
      isAvailable: async () => true,
      send: async () => ({ status: "sent" }),
    });
    registry.finalize();
  }
  harness.subscribe<unknown>(
    notificationsSendContract.name,
    async (message) => {
      const sent = sendNotificationSchema.parse(message.payload);
      if (options.mail === false || !transport.works)
        return {
          success: true,
          data: { status: "failed", failure: "transport-missing" },
        };
      mails.push({
        to: sent.recipient?.address,
        title: sent.title,
        body: sent.body,
        html: sent.html,
        sensitivity: sent.sensitivity,
      });
      return { success: true, data: { status: "sent" } };
    },
  );
  const plugin =
    options.plugin?.(fetchFn) ?? createResendPlugin(config, { fetch: fetchFn });
  await harness.installPlugin(plugin);

  const route = (method: "GET" | "POST"): WebRouteDefinition => {
    const found = plugin
      .getWebRoutes?.()
      .find(
        (candidate) =>
          candidate.path === "/subscribe/confirm" &&
          candidate.method === method,
      );
    if (!found) throw new Error(`No ${method} confirmation route`);
    return found;
  };
  return {
    harness,
    plugin,
    contacts,
    calls,
    mails,
    transport,
    resend,
    signUp: (email) => harness.executeTool("newsletter_signup", { email }),
    ask: async (email, { confirmed } = {}): Promise<string | undefined> => {
      const asked = await createServicePluginContext(
        shell,
        "paperstage-paste",
      ).messaging.request(newsletterSubscribersContract, {
        action: "subscribe",
        email,
        ...(confirmed !== undefined && { confirmed }),
      });
      return asked.status === "answered" ? asked.data.status : undefined;
    },
    slots: async (): Promise<SiteSlotContribution[]> =>
      (
        await shell.getMessageBus().collect({
          type: siteBuilderSlotsContract.name,
          payload: {},
          sender: "site-builder",
        })
      ).flatMap((answer) =>
        "data" in answer
          ? siteBuilderSlotsContract.response.parse(answer.data)
          : [],
      ),
    link: (index = -1): string => {
      const found = mails.at(index)?.body.match(/https?:\/\/\S+/)?.[0];
      if (!found) throw new Error("No link mailed");
      return found;
    },
    open: async (link): Promise<Response> =>
      route("GET").handler(new Request(link)),
    confirm: async (link): Promise<Response> =>
      route("POST").handler(
        new Request(`${SITE}/subscribe/confirm`, {
          method: "POST",
          headers: { "content-type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            t: new URL(link).searchParams.get("t") ?? "",
          }).toString(),
        }),
      ),
  };
}

/** What Resend was asked to change, of all it was asked. */
const changes = (b: Brain): string[] =>
  b.calls.filter((call) => !call.startsWith("GET "));

describe("a public newsletter sign-up on Resend", () => {
  it("changes nothing for someone who unsubscribed until they follow the mailed link", async () => {
    const b = await brain();
    expectSuccess(await b.signUp(GONE));
    expect(b.calls).toEqual([]);
    expect(b.contacts.get(GONE)).toEqual({
      unsubscribed: true,
      inSegment: false,
    });
    expect(b.mails).toHaveLength(1);
    expect(b.mails[0]).toMatchObject({ to: GONE, sensitivity: "secret" });

    // Opening the link, as a mail scanner does, only shows the button.
    const page = await b.open(b.link());
    expect(page.status).toBe(200);
    expect(page.headers.get("cache-control")).toBe("no-store");
    expect(await page.text()).toContain('method="post"');
    expect(b.calls).toEqual([]);

    expect((await b.confirm(b.link())).status).toBe(200);
    expect(b.contacts.get(GONE)).toEqual({
      unsubscribed: false,
      inSegment: true,
    });
    expect(b.calls).toContain(`PATCH /contacts/${GONE}/topics`);
  });

  it("answers a new, a subscribed and an unsubscribed address alike, mailing each", async () => {
    const b = await brain();
    const answers = [
      await b.signUp("new@example.com"),
      await b.signUp("reader@example.com"),
      await b.signUp(GONE),
    ];
    expect(answers[0]).toMatchObject({
      success: true,
      data: { received: true },
    });
    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
    expect(b.mails.map((mail) => mail.title)).toEqual(
      Array(3).fill(b.mails[0]?.title),
    );
    expect(b.calls).toEqual([]);
  });

  it("mails a link on the brain's configured address, and keeps the token only hashed", async () => {
    const b = await brain();
    await b.signUp("new@example.com");
    const link = b.link();
    expect(link.startsWith(`${SITE}/subscribe/confirm?t=`)).toBe(true);
    expect(b.mails[0]?.html).toContain(link);
    const token = new URL(link).searchParams.get("t") ?? "";
    expect(token.length).toBeGreaterThanOrEqual(32);
    const kept = await b.harness
      .getMockShell()
      .getRuntimeState()
      .scoped({ namespace: "newsletter.signup.links", schema: z.unknown() })
      .list();
    expect(kept).toHaveLength(1);
    expect(JSON.stringify(kept)).not.toContain(token);
  });

  it("takes a link once, and not after a day", async () => {
    const b = await brain();
    await b.signUp("new@example.com");
    expect((await b.confirm(b.link())).status).toBe(200);
    const made = b.calls.length;
    expect((await b.confirm(b.link())).status).toBe(410);

    await b.signUp(GONE);
    setSystemTime(Date.now() + 24 * 3_600_000 + 1);
    expect((await b.confirm(b.link())).status).toBe(410);
    expect(
      (await b.confirm(`${SITE}/subscribe/confirm?t=made-up`)).status,
    ).toBe(410);
    expect(b.calls).toHaveLength(made);
    expect(b.contacts.get(GONE)?.unsubscribed).toBe(true);
  });

  it("tells the brain's other plugins who confirmed, once they have and not before", async () => {
    const b = await brain();
    const confirmed: unknown[] = [];
    b.harness.subscribe<unknown>(
      newsletterConfirmedContract.name,
      async (message) => {
        confirmed.push(message.payload);
        return { success: true };
      },
    );
    await b.ask("new@example.com");
    await b.open(b.link());
    b.resend.works = false;
    expect((await b.confirm(b.link())).status).toBe(503);
    expect(confirmed).toEqual([]);
    b.resend.works = true;
    expect((await b.confirm(b.link())).status).toBe(200);
    expect((await b.confirm(b.link())).status).toBe(410);
    expect(confirmed).toEqual([{ email: "new@example.com" }]);
  });

  it("confirms a reader all the same when a plugin that hears of it fails", async () => {
    const b = await brain();
    b.harness.subscribe<unknown>(newsletterConfirmedContract.name, async () => {
      throw new Error("Not now");
    });
    await b.ask("new@example.com");
    expect((await b.confirm(b.link())).status).toBe(200);
    expect(b.contacts.get("new@example.com")).toEqual({
      unsubscribed: false,
      inSegment: true,
    });
  });

  it("voids an address's other links once one is used", async () => {
    const b = await brain();
    await b.signUp(GONE);
    await b.signUp(GONE);
    expect((await b.confirm(b.link(0))).status).toBe(200);
    expect((await b.confirm(b.link(1))).status).toBe(410);
  });

  it("keeps the link good when the provider fails, so it can be tried again", async () => {
    const b = await brain();
    await b.signUp(GONE);
    b.resend.works = false;
    expect((await b.confirm(b.link())).status).toBe(503);
    b.resend.works = true;
    expect((await b.confirm(b.link())).status).toBe(200);
  });

  it("mails one address three times a day at most, however it is written, answering as before", async () => {
    const b = await brain();
    const answers = await Promise.all(
      [GONE, "Gone@Example.com", GONE, "GONE@example.com", GONE].map((email) =>
        b.signUp(email),
      ),
    );
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(
      1,
    );
    expect(b.mails).toHaveLength(3);
    setSystemTime(Date.now() + 24 * 3_600_000 + 1);
    await b.signUp(GONE);
    expect(b.mails).toHaveLength(4);
  });

  it("mails a hundred addresses an hour at most", async () => {
    const b = await brain();
    for (const index of Array(100).keys())
      expectSuccess(await b.signUp(`reader${index}@example.com`));
    expect(await b.signUp("late@example.com")).toMatchObject({
      success: false,
    });
    expect(b.mails).toHaveLength(100);
  });

  it("still mails a visitor after ten networks posted all they can", async () => {
    const b = await brain();
    const route = b.plugin.getApiRoutes?.()[0];
    if (!route?.admit) throw new Error("No signup admission");
    const { admit } = route;
    /** One post of the form, as the host handles it. */
    const post = async (email: string, visitor: string): Promise<boolean> => {
      if ((await admit(visitor)) !== null) return false;
      const taken = await b.signUp(email);
      return "success" in taken && taken.success;
    };
    for (const index of Array(100).keys())
      await post(`made-up${index}@example.com`, `198.51.${index % 10}.1`);
    expect(b.mails).toHaveLength(30);

    expect(await post("new@example.com", "203.0.113.7")).toBe(true);
    expect(b.mails.at(-1)?.to).toBe("new@example.com");

    setSystemTime(Date.now() + 3_600_000 + 1);
    expect(await post("later@example.com", "198.51.0.1")).toBe(true);
    expect(await post("again@example.com", "198.51.0.1")).toBe(true);
  });

  it("does not count a mail that was not sent", async () => {
    const b = await brain();
    b.transport.works = false;
    for (const _ of Array(4).keys())
      expect(await b.signUp(GONE)).toMatchObject({ success: false });
    b.transport.works = true;
    expectSuccess(await b.signUp(GONE));
    expect(b.mails).toHaveLength(1);
  });

  it("offers no sign-up form while the brain sends no mail, and refuses a posted one", async () => {
    const b = await brain({ mail: false });
    expect(await b.slots()).toEqual([]);
    expect(await b.signUp(GONE)).toMatchObject({ success: false });
    expect(b.calls).toEqual([]);

    const mailing = await brain();
    const [slot] = await mailing.slots();
    expect(slot?.render()?.props).toMatchObject({
      action: "/api/resend/subscribe",
      successMessage:
        "Check your email for a link to confirm your subscription.",
    });
  });

  it("subscribes at once when an admin adds an address", async () => {
    const b = await brain();
    const result = await b.harness.executeTool("newsletter_subscribers", {
      action: "subscribe",
      email: GONE,
    });
    expectSuccess(result);
    expect(b.contacts.get(GONE)?.unsubscribed).toBe(false);
    expect(b.mails).toEqual([]);
  });
});

describe("what the operator is told", () => {
  it("says at the start why the sign-up form is missing, and what turns it on", async () => {
    const logger = createMockLogger();
    const harness = createPluginHarness({ logger, domain: "brain.test" });
    harnesses.push(harness);
    harness.getMockShell().getChannelRegistry().finalize();
    const plugin = createResendPlugin(config);
    await harness.installPlugin(plugin);
    await plugin.ready?.();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining("Newsletter sign-up is off"),
    );
  });
});

describe("another plugin adding a reader on Resend", () => {
  it("has the address confirm first, unless the asker already confirmed it", async () => {
    const b = await brain();
    expect(await b.ask(GONE)).toBe("confirming");
    expect(changes(b)).toEqual([]);
    expect(b.mails).toHaveLength(1);

    expect(await b.ask(GONE, { confirmed: true })).toBe("done");
    expect(b.contacts.get(GONE)?.unsubscribed).toBe(false);
    expect(b.mails).toHaveLength(1);
  });

  it("mails no link to someone who is on the list already, and changes nothing", async () => {
    const b = await brain();
    expect(await b.ask("reader@example.com")).toBe("done");
    expect(b.mails).toEqual([]);
    expect(changes(b)).toEqual([]);
  });

  it("mails a link to someone new, or who left the list, its topic or every mail", async () => {
    const b = await brain();
    b.contacts.set("off@example.com", {
      unsubscribed: false,
      inSegment: false,
    });
    b.contacts.set("out@example.com", { unsubscribed: true, inSegment: true });
    b.contacts.set("quiet@example.com", {
      unsubscribed: false,
      inSegment: true,
      leftTopic: true,
    });
    const asked = [
      "new@example.com",
      "off@example.com",
      "out@example.com",
      "quiet@example.com",
    ];
    for (const email of asked) expect(await b.ask(email)).toBe("confirming");
    expect(b.mails.map((mail) => mail.to)).toEqual(asked);
    expect(changes(b)).toEqual([]);
  });

  it("mails a link when Resend cannot say who is on the list", async () => {
    const b = await brain();
    b.resend.works = false;
    expect(await b.ask("reader@example.com")).toBe("confirming");
    expect(b.mails).toHaveLength(1);
  });

  it("is refused while the brain sends no mail, so the asker keeps it", async () => {
    const b = await brain({ mail: false });
    expect(await b.ask(GONE)).toBe("failed");
    expect(changes(b)).toEqual([]);
  });
});

describe("a public newsletter sign-up on Buttondown", () => {
  it("goes to Buttondown, which mails its own confirmation, and the form promises a new address one only", async () => {
    const bodies: unknown[] = [];
    const b = await brain({
      mail: false,
      plugin: () =>
        createButtondownPlugin(
          { apiKey: "key" },
          {
            fetch: async (_url, init) => {
              bodies.push(JSON.parse(String(init.body)));
              return Response.json({
                id: "sub",
                email: GONE,
                subscriber_type: "unactivated",
              });
            },
          },
        ),
    });
    expect(await b.ask(GONE)).toBe("done");
    expect(bodies).toEqual([{ email_address: GONE, type: "unactivated" }]);
    expect(b.mails).toEqual([]);
    const [slot] = await b.slots();
    expect(slot?.render()?.props).toMatchObject({
      successMessage:
        "Thanks, we have your request. If you're new here or coming back, check your email to confirm.",
    });
  });

  /** Buttondown with one address that unsubscribed, one on its list and one it
   * stopped mailing. `current` answers as the API does since 2024-08-01. */
  /** Buttondown as documented, answering a key of `keyVersion` unless the
   * request names a version itself. */
  function buttondown(keyVersion = "2026-11-10"): {
    types: Map<string, string>;
    confirmations: string[];
    fetch: ButtondownFetch;
    failing: { patch?: string };
  } {
    const types = new Map([
      [GONE, "unsubscribed"],
      ["reader@example.com", "regular"],
      ["paying@example.com", "premium"],
      ["complained@example.com", "complained"],
      ["pending@example.com", "unactivated"],
    ]);
    const confirmations: string[] = [];
    const failing: { patch?: string } = {};
    const refused = (code: string, status = 400): Response =>
      Response.json({ code, detail: "Refused" }, { status });
    return {
      types,
      confirmations,
      failing,
      fetch: async (url, init): Promise<Response> => {
        const version =
          new Headers(init.headers).get("x-api-version") ?? keyVersion;
        const renamed = version >= "2024-08-01";
        const shown = (email: string): Record<string, unknown> => ({
          id: `sub-${email}`,
          metadata: { source: { page: 1 } },
          ...(renamed
            ? { email_address: email, type: types.get(email) }
            : { email, subscriber_type: types.get(email) }),
        });
        const sent = z
          .record(z.string(), z.unknown())
          .parse(JSON.parse(String(init.body ?? "{}")));
        const type = z
          .string()
          .optional()
          .parse(sent[renamed ? "type" : "subscriber_type"]);
        const [, , , , , id, action] = url.split("/");
        const email = decodeURIComponent(id ?? "");

        if (!id) {
          if (init.method !== "POST")
            return Response.json({
              results: [...types.keys()].map(shown),
              count: types.size,
            });
          const added = z
            .string()
            .safeParse(sent[renamed ? "email_address" : "email"]);
          if (!added.success) return refused("email_invalid", 422);
          if (types.has(added.data)) return refused("email_already_exists");
          types.set(added.data, type ?? "unactivated");
          if (type !== "regular") confirmations.push(added.data);
          return Response.json(shown(added.data));
        }
        const held = types.get(email);
        if (!held) return refused("not_found", 404);
        if (action === "send-reminder") {
          if (held !== "unactivated") return refused("not_unactivated");
          confirmations.push(email);
          return Response.json({});
        }
        if (init.method === "DELETE") {
          if (version >= "2024-09-30") types.delete(email);
          else types.set(email, "unsubscribed");
          return new Response(null, { status: 204 });
        }
        if (init.method === "PATCH") {
          if (failing.patch) return refused(failing.patch);
          const allowed =
            type === "unsubscribed"
              ? ["regular", "premium"].includes(held)
              : held === "unsubscribed";
          if (!type || !allowed) return refused("subscriber_type_invalid");
          types.set(email, type);
          if (type === "unactivated") confirmations.push(email);
        }
        return Response.json(shown(email));
      },
    };
  }

  const KEY_VERSIONS = ["2024-07-01", "2024-08-01", "2024-09-30", "2026-11-10"];

  for (const version of KEY_VERSIONS)
    it(`has Buttondown ask an address that unsubscribed to confirm, with a key of ${version}`, async () => {
      const list = buttondown(version);
      const b = await brain({
        plugin: () => createButtondownPlugin({ apiKey: "key" }, list),
      });
      const asked = ["new@example.com", GONE, ...list.types.keys()];
      const answers = await Promise.all(
        [...new Set(asked)].map((email) => b.signUp(email)),
      );

      // Subscribed only once Buttondown's own mail is followed.
      expect(list.types.get(GONE)).toBe("unactivated");
      expect([...list.confirmations].sort()).toEqual([
        GONE,
        "new@example.com",
        "pending@example.com",
      ]);
      expect(b.mails).toEqual([]);
      // Nobody else's subscription changes, and nobody can tell them apart.
      expect(list.types.get("reader@example.com")).toBe("regular");
      expect(list.types.get("paying@example.com")).toBe("premium");
      expect(list.types.get("complained@example.com")).toBe("complained");
      answers.forEach((answer) => expectSuccess(answer));
      expect(
        new Set(answers.map((answer) => JSON.stringify(answer))).size,
      ).toBe(1);
    });

  it("mails an address that never confirmed again, three times a day at most", async () => {
    const list = buttondown();
    const b = await brain({
      plugin: () => createButtondownPlugin({ apiKey: "key" }, list),
    });
    const answers = await Promise.all(
      Array.from({ length: 5 }, () => b.signUp("pending@example.com")),
    );
    answers.forEach((answer) => expectSuccess(answer));
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(
      1,
    );
    expect(list.confirmations).toEqual(Array(3).fill("pending@example.com"));
    expect(list.types.get("pending@example.com")).toBe("unactivated");

    setSystemTime(Date.now() + 24 * 3_600_000 + 1);
    expectSuccess(await b.signUp("pending@example.com"));
    expect(list.confirmations).toHaveLength(4);
  });

  it("does not count a sign-up that Buttondown did not take", async () => {
    const list = buttondown();
    list.failing.patch = "newsletter_not_accepting_subscribers";
    const b = await brain({
      plugin: () => createButtondownPlugin({ apiKey: "key" }, list),
    });
    for (const _ of Array(4)) await b.signUp(GONE);
    delete list.failing.patch;
    expectSuccess(await b.signUp(GONE));
    expect(list.confirmations).toEqual([GONE]);
  });

  describe.each(KEY_VERSIONS)("an admin, with a key of %s", (version) => {
    const admin = async (): Promise<{
      list: ReturnType<typeof buttondown>;
      run: (input: Record<string, unknown>) => ReturnType<Brain["signUp"]>;
    }> => {
      const list = buttondown(version);
      const b = await brain({
        plugin: () => createButtondownPlugin({ apiKey: "key" }, list),
      });
      return {
        list,
        run: (input) => b.harness.executeTool("newsletter_subscribers", input),
      };
    };

    it("unsubscribes a reader, who stays on record as unsubscribed", async () => {
      const { list, run } = await admin();
      for (const email of ["reader@example.com", "paying@example.com", GONE]) {
        expectSuccess(await run({ action: "unsubscribe", email }));
        expect(list.types.get(email)).toBe("unsubscribed");
      }
    });

    it("says so when an address cannot be unsubscribed, and leaves it", async () => {
      const { list, run } = await admin();
      for (const [email, type] of [
        ["pending@example.com", "unactivated"],
        ["complained@example.com", "complained"],
      ] as const) {
        expect(await run({ action: "unsubscribe", email })).toMatchObject({
          success: false,
          error: expect.stringContaining(type),
        });
        expect(list.types.get(email)).toBe(type);
      }
    });

    it("lists every subscriber with the status Buttondown gives", async () => {
      const { list, run } = await admin();
      list.types.set("later@example.com", "a_status_of_tomorrow");
      const listed = await run({ action: "list" });
      expectSuccess(listed);
      expect(listed.data).toMatchObject({
        count: list.types.size,
        subscribers: [...list.types].map(([email, status]) => ({
          email,
          status,
        })),
      });
    });
  });

  it("has an address that unsubscribed confirm even where new ones need not", async () => {
    const list = buttondown();
    const b = await brain({
      plugin: () =>
        createButtondownPlugin({ apiKey: "key", doubleOptIn: false }, list),
    });
    expectSuccess(await b.signUp("new@example.com"));
    expectSuccess(await b.signUp(GONE));
    expect(list.types.get("new@example.com")).toBe("regular");
    expect(list.types.get(GONE)).toBe("unactivated");
    expect(list.confirmations).toEqual([GONE]);
  });

  it("takes a sign-up that another one just before it already handled", async () => {
    const list = buttondown();
    list.failing.patch = "subscriber_type_invalid";
    const b = await brain({
      plugin: () => createButtondownPlugin({ apiKey: "key" }, list),
    });
    expectSuccess(await b.signUp(GONE));
  });

  it("does not claim a confirmation that Buttondown could not send", async () => {
    const list = buttondown();
    list.failing.patch = "newsletter_not_accepting_subscribers";
    const b = await brain({
      plugin: () => createButtondownPlugin({ apiKey: "key" }, list),
    });
    expect(await b.ask(GONE)).toBe("failed");
    expect(list.types.get(GONE)).toBe("unsubscribed");
  });
});
