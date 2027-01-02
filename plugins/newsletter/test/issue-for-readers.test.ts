import { afterEach, describe, expect, it } from "bun:test";
import {
  publishRegisterContract,
  siteEntryLinksContract,
  type PublishProvider,
} from "@brains/contracts";
import { SYSTEM_CHANNELS, type BaseEntity, type Plugin } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import type { NewsletterCompositeConfigInput } from "../src";
import {
  createNewsletterPlugins,
  createResendPlugin,
} from "./newsletter-plugins";

const PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

interface Mail {
  html: string;
  text: string;
}

interface Brain {
  plugin: Plugin;
  send(content: string): Promise<Mail>;
}

const plugins: Plugin[] = [];
afterEach(async () => {
  for (const plugin of plugins.splice(0)) await plugin.shutdown?.();
});

const entry = (
  entityType: string,
  id: string,
  visibility: "public" | "restricted" = "public",
  content = "",
): BaseEntity => ({
  id,
  entityType,
  content,
  visibility,
  created: "2027-01-01T00:00:00.000Z",
  updated: "2027-01-01T00:00:00.000Z",
  contentHash: id,
  metadata: { title: id, slug: `${id}-page`, status: "published" },
});

const picture = (id: string, visibility: "public" | "restricted"): BaseEntity =>
  entry("image", id, visibility, PNG);

/**
 * A brain with a site at `brain.test` that gives posts and decks a page, and
 * what its provider was asked to mail.
 */
async function brain(
  options: { domain?: string | undefined } = { domain: "brain.test" },
): Promise<Brain> {
  const shell = createMockShell({
    ...(options.domain && { domain: options.domain }),
  });
  shell.addEntities([
    entry("post", "slow-tools"),
    entry("post", "harbor"),
    entry("deck", "harbor"),
    entry("deck", "pier"),
    entry("post", "secret", "restricted"),
    entry("note", "pageless"),
    picture("workshop", "public"),
    picture("a letter", "restricted"),
  ]);
  const bus = shell.getMessageBus();
  const registered: PublishProvider[] = [];
  bus.subscribe<{ provider: PublishProvider }, unknown>(
    publishRegisterContract.name,
    async ({ payload }) => {
      registered.push(payload.provider);
      return { success: true };
    },
  );
  bus.subscribe(siteEntryLinksContract.name, async () => ({
    success: true,
    data: { "@harbor.test/post/tides": "https://harbor.test/posts/tides" },
  }));
  const mails: Mail[] = [];
  const plugin = createResendPlugin(
    {
      apiKey: "resend-key",
      segmentId: "segment-1",
      from: "Rizom <newsletter@example.com>",
    },
    {
      fetch: async (_url, init) => {
        mails.push(
          z
            .object({ html: z.string(), text: z.string() })
            .parse(JSON.parse(String(init.body))),
        );
        return Response.json({ id: "broadcast-1" });
      },
    },
  );
  plugins.push(plugin);
  await plugin.register(shell, {
    entityDisplay: {
      post: { label: "Essay" },
      deck: { label: "Talk" },
      note: { label: "Note", pages: false },
    },
  });
  await bus.send({
    type: SYSTEM_CHANNELS.pluginsRegistered,
    payload: {},
    sender: "shell",
    broadcast: true,
  });
  return {
    plugin,
    send: async (content): Promise<Mail> => {
      await registered[0]?.publish(content, { subject: "Weekly" });
      const [mail] = mails.splice(0);
      if (!mail) throw new Error("Nothing was mailed");
      return {
        html: /<main[^>]*>([^]*)<\/main>/.exec(mail.html)?.[1]?.trim() ?? "",
        text: mail.text.split("\n\nUnsubscribe:")[0] ?? "",
      };
    },
  };
}

describe("an issue as its readers get it", () => {
  it.each([
    ["[[post/slow-tools|the piece]]", "/essays/slow-tools-page"],
    ["[[pier|the piece]]", "/talks/pier-page"],
    ["[the piece](entity://post/slow-tools)", "/essays/slow-tools-page"],
    ["[the piece](/about)", "/about"],
  ])("links %s to its page on the site", async (link, path) => {
    const { send } = await brain();
    const url = `https://brain.test${path}`;
    expect(await send(`Read ${link}.`)).toEqual({
      html: `<p>Read <a href="${url}">the piece</a>.</p>`,
      text: `Read the piece (${url}).`,
    });
  });

  it("links another brain's entry to the page that brain gave", async () => {
    const { send } = await brain();
    expect(await send("[[@harbor.test/post/tides|Tides]]")).toMatchObject({
      text: "Tides (https://harbor.test/posts/tides)",
    });
  });

  it.each([
    ["an entry that is not public", "[[post/secret|the piece]]"],
    ["an entry without a page", "[[note/pageless|the piece]]"],
    ["a name two entries have", "[[harbor|the piece]]"],
    ["an entry that is not there", "[[post/gone|the piece]]"],
    ["an entry of a brain that gave no page", "[[@far.test/post/x|the piece]]"],
    ["a picture that is not public", "![the piece](entity://image/a%20letter)"],
    ["a picture written out in the text", `![the piece](${PNG})`],
  ])("shows the words of %s", async (_what, written) => {
    const { send } = await brain();
    expect(await send(`Read ${written}.`)).toEqual({
      html: "<p>Read the piece.</p>",
      text: "Read the piece.",
    });
  });

  it("shows a picture, served to anyone who has the mail", async () => {
    const { plugin, send } = await brain();
    const { html, text } = await send(
      "![The workshop](entity://image/workshop)",
    );

    const src = z.string().parse(/<img src="([^"]+)"/.exec(html)?.[1]);
    expect(new URL(src).origin).toBe("https://brain.test");
    expect(text).toBe("The workshop");
    const picture = await open(plugin, src);
    expect(picture.status).toBe(200);
    expect(picture.headers.get("content-type")).toBe("image/png");
    expect(Buffer.from(await picture.arrayBuffer()).toString("base64")).toBe(
      PNG.split(",")[1] ?? "",
    );
  });

  it("serves no picture that is not public, and nothing but pictures", async () => {
    const { plugin, send } = await brain();
    const { html } = await send("![The workshop](entity://image/workshop)");
    const src = z.string().parse(/<img src="([^"]+)"/.exec(html)?.[1]);
    const statuses = await Promise.all(
      ["a%20letter", "gone", "slow-tools", "%E0%A4%A", ""].map(
        async (name) =>
          (await open(plugin, src.replace("workshop", name))).status,
      ),
    );
    expect(new Set(statuses)).toEqual(new Set([404]));
  });

  it("is words alone in a brain without an address", async () => {
    const { send } = await brain({});
    expect(
      await send(
        "[[post/slow-tools|One]], [two](/about) and [three](https://example.org)\n\n![Four](entity://image/workshop)",
      ),
    ).toMatchObject({
      text: "One, two and three (https://example.org)\n\nFour",
    });
  });
});

describe("the pictures of an issue that was sent", () => {
  it.each<[string, NewsletterCompositeConfigInput]>([
    ["Buttondown", { provider: { type: "buttondown", apiKey: "key" } }],
    [
      "Resend",
      {
        provider: {
          type: "resend",
          apiKey: "key",
          segmentId: "segment-1",
          from: "newsletter@example.com",
        },
      },
    ],
    ["a provider connected in Studio", { ownerDelivery: true }],
  ])("keep their address with %s", async (_provider, config) => {
    const plugin = z
      .custom<Plugin>(Boolean)
      .parse(createNewsletterPlugins(config).at(-1));
    plugins.push(plugin);
    const shell = createMockShell({ domain: "brain.test" });
    await plugin.register(shell);
    shell.addEntities([picture("workshop", "public")]);

    const served = await open(
      plugin,
      "https://brain.test/newsletter-pictures/workshop",
    );
    expect(served.status).toBe(200);
  });
});

async function open(plugin: Plugin, address: string): Promise<Response> {
  const route = plugin
    .getWebRoutes?.()
    .find(
      ({ path, match }) =>
        match === "prefix" && new URL(address).pathname.startsWith(`${path}/`),
    );
  if (!route) throw new Error(`Nothing serves ${address}`);
  expect(route.public).toBe(true);
  return route.handler(new Request(address));
}
