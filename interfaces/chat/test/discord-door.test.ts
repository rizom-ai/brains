import { beforeEach, describe, expect, it } from "bun:test";
import { DiscordDoor } from "../src/discord-door";

const TEAM = "1001";
const GUESTS = "1002";
const BOT = { applicationId: "app-1", botToken: "synthetic" };
const at = { platform: "discord", channelId: TEAM } as const;

interface Call {
  method: string;
  path: string;
  body?: unknown;
}
type Handler = (call: Call) => Response | undefined;

let calls: Call[];
let teams: string[];
let handlers: Handler[];
let waits: number[];
let failures: string[];
let nextId: number;

const channels: Record<string, object> = {
  [TEAM]: {
    id: TEAM,
    type: 0,
    name: "team",
    guild_id: "9",
    last_message_id: "50",
  },
  [GUESTS]: { id: GUESTS, type: 0, name: "guests", guild_id: "9" },
};
const said = (id: string, more: object = {}): object => ({
  id,
  type: 0,
  content: `Message ${id}`,
  timestamp: "2027-01-01T10:00:00.000Z",
  author: { id: "77", username: "ines.m", global_name: null },
  mentions: [],
  attachments: [],
  ...more,
});

function discord({ method, path }: Call): Response {
  const channel = /^\/channels\/(\d+)$/.exec(path)?.[1];
  if (channel) {
    const found = channels[channel];
    return found ? Response.json(found) : new Response("{}", { status: 404 });
  }
  if (path === "/users/@me") return Response.json({ id: "bot-user" });
  if (path.endsWith("/messages?limit=1")) return Response.json([{ id: "50" }]);
  if (path.endsWith("/webhooks") && method === "GET") return Response.json([]);
  if (path.endsWith("/webhooks"))
    return Response.json({ id: "hook", name: "Brain room", token: "secret" });
  if (method === "DELETE") return new Response(null, { status: 204 });
  if (method === "PATCH") return Response.json({ id: path.split("/").at(-1) });
  if (method === "POST") return Response.json({ id: String(nextId++) });
  return new Response("{}", { status: 404 });
}

const door = (): DiscordDoor =>
  new DiscordDoor({
    botOf: (id) => (id in channels || id === "1003" ? BOT : undefined),
    channelIds: () => [TEAM, GUESTS, "1003"],
    isTeams: async ({ channelId }) => teams.includes(channelId),
    fetch: async (input, init): Promise<Response> => {
      const url = new URL(String(input));
      const { body } = init ?? {};
      const form = body instanceof FormData ? body : undefined;
      const call: Call = {
        method: init?.method ?? "GET",
        path: `${url.hostname === "discord.com" ? url.pathname.replace("/api/v10", "") : url.href}${url.search}`,
        ...(typeof body === "string" && { body: JSON.parse(body) }),
        ...(form && {
          body: {
            ...JSON.parse(String(form.get("payload_json"))),
            file: form.get("files[0]"),
          },
        }),
      };
      calls.push(call);
      return (
        handlers.map((handle) => handle(call)).find(Boolean) ?? discord(call)
      );
    },
    now: () => 0,
    wait: async (ms) => void waits.push(ms),
    failed: (message) => void failures.push(message),
  });
const sent = (): Call[] =>
  calls.filter(
    ({ method, path }) => method !== "GET" && !path.endsWith("/webhooks"),
  );

beforeEach(() => {
  calls = [];
  teams = [TEAM];
  handlers = [];
  waits = [];
  failures = [];
  nextId = 500;
});

describe("the channels a door can lead to", () => {
  it("names those the bot is in, and which are the team's", async () => {
    expect(await door().channels()).toEqual([
      { platform: "discord", channelId: TEAM, name: "team", isTeams: true },
      {
        platform: "discord",
        channelId: GUESTS,
        name: "guests",
        isTeams: false,
      },
    ]);
  });

  it("leaves out one it cannot look at now, and says so", async () => {
    handlers = [
      ({ path }): Response | undefined =>
        path === `/channels/${GUESTS}`
          ? new Response("{}", { status: 500 })
          : undefined,
    ];
    expect((await door().channels()).map(({ name }) => name)).toEqual(["team"]);
    expect(failures).toEqual(["Could not look at a Discord channel"]);
  });

  it("opens only the team's, from where the channel is now", async () => {
    expect(await door().open(at)).toEqual({
      status: "open",
      name: "team",
      newest: "50",
    });
    expect(await door().open({ ...at, channelId: GUESTS })).toEqual({
      status: "closed",
    });
  });

  it("says when the bot may not read back what was said", async () => {
    handlers = [
      ({ path }): Response | undefined =>
        path.endsWith("/messages?limit=1") ? Response.json([]) : undefined,
      ({ path }): Response | undefined =>
        path.endsWith("/messages/50")
          ? new Response("{}", { status: 403 })
          : undefined,
    ];
    expect(await door().open(at)).toEqual({
      status: "not-allowed",
      missing: ["Read Message History"],
    });
    // Or everything in it was deleted, which is no reason.
    handlers = handlers.slice(0, 1);
    expect((await door().open(at)).status).toBe("open");
  });

  it("says when the bot may not write under people's names", async () => {
    handlers = [
      ({ path }): Response | undefined =>
        path.endsWith("/webhooks")
          ? new Response("{}", { status: 403 })
          : undefined,
    ];
    expect(await door().open(at)).toEqual({
      status: "not-allowed",
      missing: ["Manage Webhooks"],
    });
  });

  it("says when Discord wants two-factor sign-in of the bot's owner", async () => {
    handlers = [
      ({ path }): Response | undefined =>
        path.endsWith("/webhooks")
          ? Response.json({ code: 60003 }, { status: 403 })
          : undefined,
    ];
    expect(await door().open(at)).toEqual({
      status: "not-allowed",
      missing: ["two-factor authentication for the bot’s owner"],
    });
  });

  it("does nothing any more once the channel is not the team's", async () => {
    const one = door();
    await one.open(at);
    teams = [];
    calls = [];
    expect(await one.read(at)).toEqual({ status: "closed" });
    expect(await one.write({ ...at, text: "hi", mentions: [] })).toEqual({
      status: "closed",
    });
    expect(calls).toEqual([]);
  });

  it("fails rather than closes while Discord is out of reach", async () => {
    handlers = [(): Response => new Response("{}", { status: 503 })];
    await expect(door().read(at)).rejects.toThrow("503");
  });
});

describe("reading the channel", () => {
  const page =
    (...messages: object[]): Handler =>
    ({ path }) =>
      path.includes("/messages?") ? Response.json(messages) : undefined;

  it("gives messages oldest first, with names for ids", async () => {
    handlers = [
      page(
        said("100", {
          content: "<@77> and <@!bot> see <#5> <:wave:123>",
          type: 19,
          message_reference: { message_id: "99" },
        }),
        said("99", {
          content: "Hi <@123>, <@456>",
          edited_timestamp: "2027-01-01T11:00:00.000Z",
          mentions: [
            { id: "123", username: "tomas", global_name: "Tomas" },
            { id: "bot-user", username: "brain" },
          ],
          attachments: [
            {
              id: "a1",
              filename: "plan.pdf",
              size: 9,
              url: "https://cdn.discordapp.com/x",
              content_type: "application/pdf",
            },
          ],
        }),
      ),
    ];
    const answer = await door().read({ ...at, after: "98" });
    expect(answer).toMatchObject({
      status: "open",
      messages: [
        {
          id: "99",
          author: { id: "77", name: "ines.m", isOwn: false },
          text: "Hi @Tomas, @someone",
          edited: "2027-01-01T11:00:00.000Z",
          mentions: [
            { id: "123", name: "Tomas", isBrain: false },
            { id: "bot-user", isBrain: true },
          ],
          files: [
            {
              id: "a1",
              name: "plan.pdf",
              mediaType: "application/pdf",
              bytes: 9,
            },
          ],
        },
        {
          id: "100",
          replyTo: "99",
          text: "@someone and <@!bot> see #channel :wave:",
        },
      ],
    });
    expect(calls.at(-2)?.path ?? "").toContain("after=98");
  });

  it("knows what the brain wrote itself, and leaves out who joined", async () => {
    handlers = [
      page(
        said("1", { author: { id: "bot-user", username: "brain" } }),
        said("2", { webhook_id: "hook", application_id: "app-1" }),
        said("3", { webhook_id: "other", application_id: "app-2" }),
        said("4", { type: 7, content: "" }),
      ),
    ];
    const answer = await door().read(at);
    const messages = answer.status === "open" ? answer.messages : [];
    expect(messages.map(({ author }) => author.isOwn)).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(messages[3]).toMatchObject({ text: "", files: [] });
  });

  it("says when a message is gone", async () => {
    expect(await door().find({ ...at, messageId: "9" })).toEqual({
      status: "open",
    });
  });

  it("fetches files from Discord only", async () => {
    const fileAt =
      (url: string): Handler =>
      ({ path }) =>
        path.endsWith("/messages/9")
          ? Response.json(
              said("9", {
                attachments: [{ id: "a", filename: "x.png", size: 3, url }],
              }),
            )
          : path.startsWith("https://")
            ? new Response("abc")
            : undefined;
    const ask = { ...at, messageId: "9", fileId: "a" };
    handlers = [fileAt("https://cdn.discordapp.com/x.png")];
    expect(await door().file(ask)).toMatchObject({
      status: "open",
      file: { name: "x.png", mediaType: "application/octet-stream" },
    });
    handlers = [fileAt("https://elsewhere.example/x.png")];
    calls = [];
    expect(await door().file(ask)).toEqual({ status: "open" });
    expect(calls.some(({ path }) => path.startsWith("https://"))).toBe(false);
  });
});

describe("writing in the channel", () => {
  const words = { ...at, as: "Mira", mentions: [] };

  it("says how far it came with a long message, and goes on from there", async () => {
    let posts = 0;
    handlers = [
      ({ method, path }): Response | undefined =>
        method === "POST" && path.includes("wait=true") && ++posts === 2
          ? new Response("{}", { status: 503 })
          : undefined,
    ];
    const text = "word ".repeat(900);
    const first = await door().write({ ...words, text });
    expect(first).toMatchObject({ messageIds: ["500"], isAll: false });
    const rest = await door().write({ ...words, text, sent: 1 });
    expect(rest).toMatchObject({ messageIds: ["501", "502"], isAll: true });
  });

  it("takes back what a moved webhook wrote elsewhere", async () => {
    let posts = 0;
    handlers = [
      ({ method, path }): Response | undefined =>
        method === "POST" && path.includes("wait=true") && ++posts === 1
          ? Response.json({ id: "400", channel_id: GUESTS })
          : undefined,
    ];
    const answer = await door().write({ ...words, text: "Our plans" });
    expect(answer).toMatchObject({ messageIds: ["500"], isAll: true });
    expect(
      calls.some(
        ({ method, path }) =>
          method === "DELETE" && path.endsWith("/messages/400"),
      ),
    ).toBe(true);
  });

  it("goes on after an edit Discord refuses", async () => {
    handlers = [
      ({ method }): Response | undefined =>
        method === "PATCH" ? new Response("{}", { status: 400 }) : undefined,
    ];
    const edit = { ...words, text: "", messageIds: ["500"] };
    expect(await door().edit(edit)).toEqual({
      status: "open",
      messageIds: ["500"],
    });
  });

  it("writes as a person through the webhook, about what they answer", async () => {
    const answer = await door().write({
      ...at,
      as: "Mira of Discord",
      text: "Yes @ines.m @everyone",
      answers: { messageId: "40", name: "ines.m", text: "Is it\n[on](x)?" },
      mentions: [{ id: "77", name: "ines.m" }],
    });
    expect(answer).toEqual({
      status: "open",
      messageIds: ["500"],
      isAll: true,
    });
    expect(sent()).toEqual([
      {
        method: "POST",
        path: "/webhooks/hook/secret?wait=true",
        body: {
          content:
            "-# ↪ [ines.m: Is it onx?](https://discord.com/channels/9/1001/40)\nYes <@77> @everyone",
          username: "Mira of Disc\u200bord",
          allowed_mentions: { parse: [], users: ["77"], replied_user: true },
        },
      },
    ]);
  });

  it("writes as the bot, in answer to the message itself", async () => {
    await door().write({
      ...at,
      text: "At seven.",
      answers: { messageId: "40", name: "ines.m", text: "When?" },
      mentions: [],
    });
    expect(sent()[0]).toMatchObject({
      path: `/channels/${TEAM}/messages`,
      body: {
        content: "At seven.",
        message_reference: { message_id: "40", fail_if_not_exists: false },
      },
    });
  });

  it("splits what is too long, and keeps what was said when a part fails", async () => {
    const text = "word ".repeat(900).trim();
    const whole = await door().write({ ...at, as: "Mira", text, mentions: [] });
    expect(whole).toMatchObject({ messageIds: ["500", "501", "502"] });
    const isSecond = { count: 0 };
    handlers = [
      ({ path, method }): Response | undefined =>
        method === "POST" &&
        path.startsWith("/webhooks/") &&
        ++isSecond.count === 2
          ? new Response("{}", { status: 500 })
          : undefined,
    ];
    const part = await door().write({ ...at, as: "Mira", text, mentions: [] });
    expect(part).toMatchObject({ messageIds: ["503"] });
  });

  it("makes a new webhook when somebody deleted it", async () => {
    let isGone = true;
    handlers = [
      ({ path, method }): Response | undefined => {
        if (method !== "POST" || !path.startsWith("/webhooks/") || !isGone)
          return undefined;
        isGone = false;
        return new Response("{}", { status: 404 });
      },
    ];
    const answer = await door().write({
      ...at,
      as: "Mira",
      text: "Hi",
      mentions: [],
    });
    expect(answer).toMatchObject({ status: "open", messageIds: ["500"] });
  });

  it("waits when Discord asks to slow down, and gives up in the end", async () => {
    handlers = [
      ({ method }): Response | undefined =>
        method === "POST"
          ? Response.json({ retry_after: 0.3 }, { status: 429 })
          : undefined,
    ];
    await expect(
      door().write({ ...at, text: "Hi", mentions: [] }),
    ).rejects.toThrow("429");
    await Bun.sleep(1);
    expect(waits).toEqual([300, 300, 300]);
  });

  it("sends a file, or says that Discord does not take it", async () => {
    const file = {
      name: "a.txt",
      mediaType: "text/plain",
      data: new Uint8Array([1]),
    };
    const words = { ...at, as: "Mira", text: "", mentions: [], file };
    await door().write(words);
    expect(sent()[0]?.body).toMatchObject({
      content: "",
      file: expect.any(Blob),
    });
    calls = [];
    handlers = [
      ({ body }): Response | undefined =>
        body && typeof body === "object" && "file" in body
          ? new Response("{}", { status: 413 })
          : undefined,
    ];
    await door().write(words);
    expect(sent().at(-1)?.body).toMatchObject({
      content: "a.txt (too large for Discord; it is in the room)",
    });
  });

  it("edits in place, adding or taking back what the length changes", async () => {
    const long = "word ".repeat(500).trim();
    const more = await door().edit({
      ...at,
      as: "Mira",
      text: long,
      mentions: [],
      messageIds: ["1"],
    });
    expect(more).toMatchObject({ messageIds: ["1", "500"] });
    calls = [];
    const less = await door().edit({
      ...at,
      as: "Mira",
      text: "Short",
      mentions: [],
      messageIds: ["1", "2"],
    });
    expect(less).toMatchObject({ messageIds: ["1"] });
    expect(sent().map(({ method, path }) => `${method} ${path}`)).toEqual([
      "PATCH /webhooks/hook/secret/messages/1",
      "DELETE /webhooks/hook/secret/messages/2",
    ]);
  });

  it("takes back what is gone already without a complaint", async () => {
    handlers = [
      ({ method }): Response | undefined =>
        method === "DELETE" ? new Response("{}", { status: 404 }) : undefined,
    ];
    expect(await door().delete({ ...at, messageIds: ["1", "2"] })).toEqual({
      status: "open",
      messageIds: ["1", "2"],
    });
  });
});
