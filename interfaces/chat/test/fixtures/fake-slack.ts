import { z } from "@brains/utils/zod";

export const TEAM = "C0TEAM0001";
export const GUESTS = "C0GUESTS01";
export const PARTNERS = "C0PARTNER1";
export const BOT_USER = "U0BOT00001";
export const INES = "U0INES0001";
export const TOMAS = "U0TOMAS001";

interface Said {
  ts: string;
  user?: string;
  text: string;
  thread_ts?: string;
  [more: string]: unknown;
}
type Values = Record<string, string>;
interface Call {
  method: string;
  values: Values;
}

const SCOPES =
  "chat:write,chat:write.customize,users:read,channels:history,files:write";
const refuse = (error: string): Response => Response.json({ ok: false, error });
const ok = (body: object = {}, init?: ResponseInit): Response =>
  Response.json({ ok: true, ...body }, init);

/**
 * Slack as its documentation describes it: newest first, threads apart from
 * the channel, and refusals in an answer that is fine by itself.
 */
export class FakeSlack {
  readonly said: Said[] = [];
  readonly calls: Call[] = [];
  readonly uploads: Map<string, { name: string; body?: string }> = new Map();
  readonly deletedFiles: string[] = [];
  scopes: string = SCOPES;
  members: Set<string> = new Set([TEAM, GUESTS, PARTNERS]);
  /** Answers instead of Slack, once, where it answers at all. */
  instead: ((call: Call) => Response | undefined) | undefined;
  /** What a page holds at most, whatever is asked for. */
  mostOnPage = 1000;
  fileAnswer: () => Response = () => new Response("a file");
  private at = 1_700_000_000;

  say(text: string, more: Partial<Said> = {}): string {
    this.at += 1;
    const ts = `${this.at}.000100`;
    this.said.push({ ts, user: INES, text, ...more });
    return ts;
  }

  /** What was sent with one method. */
  sent(method: string): Values[] {
    return this.calls
      .filter((call) => call.method === method)
      .map(({ values }) => values);
  }

  fetch = async (
    input: string | URL | Request,
    init?: RequestInit,
  ): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.hostname === "files.slack.com") {
      const upload = this.uploads.get(url.pathname.slice(1));
      if (!upload) return this.fileAnswer();
      upload.body = await new Response(init?.body).text();
      return new Response("OK");
    }
    const method = url.pathname.replace("/api/", "");
    const values = Object.fromEntries(
      new URLSearchParams(z.instanceof(URLSearchParams).parse(init?.body)),
    );
    const call = { method, values };
    this.calls.push(call);
    return this.instead?.(call) ?? this.answer(method, values);
  };

  private answer(method: string, values: Values): Response {
    const { channel = "", ts = "" } = values;
    if (channel && !(channel in CHANNELS)) return refuse("channel_not_found");
    const found = this.said.find((one) => one.ts === ts);
    switch (method) {
      case "auth.test":
        return ok(
          { user_id: BOT_USER, bot_id: "B0BRAIN" },
          { headers: { "x-oauth-scopes": this.scopes } },
        );
      case "users.info":
        return values["user"] === TOMAS
          ? ok({ user: { profile: { display_name: "", real_name: "Tomas" } } })
          : ok({ user: { name: "x", profile: { display_name: "ines.m" } } });
      case "conversations.info":
        return ok({
          channel: {
            id: channel,
            is_member: this.members.has(channel),
            ...CHANNELS[channel],
          },
        });
      case "conversations.history":
        return this.page(
          this.said
            .filter(({ thread_ts: thread, ts: at }) => !thread || thread === at)
            .map((one) => this.withThread(one))
            .reverse(),
          values,
        );
      case "conversations.replies": {
        if (!found) return refuse("thread_not_found");
        const parent = found.thread_ts ?? found.ts;
        // Asked for an answer, Slack gives that one only.
        const thread = this.said.filter(
          (one) =>
            (one.ts === parent || one.thread_ts === parent) &&
            (parent === ts || one.ts === ts),
        );
        return this.page(
          thread.map((one) => this.withThread(one)),
          values,
          parent,
        );
      }
      case "chat.postMessage": {
        const { text = "", username, thread_ts: thread } = values;
        return ok({ ts: this.fromBrain(text, username, thread) });
      }
      case "chat.update":
        if (!found) return refuse("message_not_found");
        found.text = values["text"] ?? "";
        return ok();
      case "chat.delete":
        if (!found) return refuse("message_not_found");
        this.said.splice(this.said.indexOf(found), 1);
        return ok();
      case "files.getUploadURLExternal": {
        const id = `F${this.uploads.size + 1}`;
        this.uploads.set(id, { name: values["filename"] ?? "" });
        return ok({ upload_url: `https://files.slack.com/${id}`, file_id: id });
      }
      case "files.completeUploadExternal": {
        const {
          username,
          thread_ts: thread,
          files = "[]",
          initial_comment: comment = "",
        } = values;
        const [file] = z
          .array(z.object({ id: z.string(), title: z.string() }))
          .parse(JSON.parse(files));
        const shared = this.fromBrain(comment, username, thread);
        const message = this.said.at(-1);
        if (message)
          message["files"] = [{ id: file?.id, name: file?.title, size: 6 }];
        this.shares.set(file?.id ?? "", shared);
        return ok();
      }
      case "files.info": {
        const shared = this.shares.get(values["file"] ?? "");
        return ok({
          file: {
            shares: shared ? { public: { [TEAM]: [{ ts: shared }] } } : {},
          },
        });
      }
      case "files.delete":
        this.deletedFiles.push(values["file"] ?? "");
        return ok();
      default:
        return refuse("unknown_method");
    }
  }
  private readonly shares = new Map<string, string>();

  private fromBrain(text: string, username?: string, thread?: string): string {
    return this.say(text, {
      user: BOT_USER,
      bot_id: "B0BRAIN",
      ...(username && { username }),
      ...(thread && { thread_ts: thread }),
    });
  }

  private withThread(message: Said): Said {
    const latest = this.said
      .filter(
        ({ thread_ts: thread, ts }) => thread === message.ts && ts !== thread,
      )
      .at(-1);
    return latest
      ? { ...message, thread_ts: message.ts, latest_reply: latest.ts }
      : message;
  }

  private page(messages: Said[], values: Values, parent?: string): Response {
    const { oldest = "0", latest = "9", inclusive, limit = "100" } = values;
    const end = latest === "9" ? Infinity : Number(latest);
    const isIn = ({ ts }: Said): boolean =>
      ts === parent ||
      (inclusive === "true"
        ? Number(ts) >= Number(oldest) && Number(ts) <= end
        : Number(ts) > Number(oldest) && Number(ts) < end);
    const found = messages.filter(isIn);
    const size = Math.min(Number(limit), this.mostOnPage);
    return ok({
      messages: found.slice(0, size),
      has_more: found.length > size,
    });
  }
}

const CHANNELS: Record<string, object> = {
  [TEAM]: { name: "team" },
  [GUESTS]: { name: "guests" },
  [PARTNERS]: { name: "partners", is_ext_shared: true },
};
