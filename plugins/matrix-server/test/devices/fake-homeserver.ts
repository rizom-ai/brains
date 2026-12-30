import { z } from "@brains/utils/zod";

/**
 * As much of a Matrix homeserver as a device needs: keys, messages between
 * devices, rooms, account data and the key backup, over HTTP so devices in
 * other processes reach it too. Like a real one, it deletes messages for a
 * device once the device asks for what came after them.
 */

type Json = Record<string, unknown>;
const json = z.record(z.string(), z.unknown());
const jsonMap = z.record(z.string(), json);
const nested = z.record(z.string(), jsonMap);
const signaturesSchema = z.record(z.string(), z.record(z.string(), z.string()));

interface Session {
  userId: string;
  deviceId: string;
}

interface DeviceKeys {
  keys?: Json;
  oneTime: [string, unknown][];
  fallback?: { id: string; key: unknown; used: boolean } | undefined;
}

interface RoomEvent extends Json {
  event_id: string;
  type: string;
  sender: string;
  state_key?: string;
  content: Json;
}

interface Room {
  members: Map<string, string>;
  events: { at: number; event: RoomEvent }[];
}

interface Backup {
  version: string;
  auth: Json;
  rooms: Record<string, { sessions: Record<string, unknown> }>;
}

interface Account {
  devices: Map<string, DeviceKeys>;
  identity: Record<string, Json>;
  /** What an account confirms replacing its identity with, if it has to. */
  password?: string;
  data: Map<string, { at: number; content: unknown }>;
  backups: Backup[];
}

interface Request {
  session: Session;
  path: string[];
  query: URLSearchParams;
  body: Json;
}

class Refusal extends Error {
  readonly status: number;
  readonly code: string;
  readonly more: Json;

  constructor(status: number, code: string, more: Json = {}) {
    super(code);
    this.status = status;
    this.code = code;
    this.more = more;
  }
}

export class FakeHomeserver {
  readonly url: string;
  /** Requests answered, as "METHOD /path", for tests that count them. */
  readonly requests: string[] = [];
  /** Requests matching this fail as if the network did. */
  failing: ((request: string) => boolean) | undefined;
  /** Requests matching this are done, and their answer is lost. */
  losing: ((request: string) => boolean) | undefined;
  /** Requests matching this are refused, whenever they are made. */
  refusing: ((request: string) => boolean) | undefined;
  /** What a device must never do, if one did it. */
  readonly problems: string[] = [];
  private readonly oneTimeKeys = new Map<string, string>();
  private readonly server: Bun.Server<undefined>;
  private readonly sessions = new Map<string, Session>();
  private readonly accounts = new Map<string, Account>();
  private readonly rooms = new Map<string, Room>();
  private readonly transactions = new Map<string, Json>();
  private inbox: { at: number; to: Session; event: Json }[] = [];
  private readonly keyChanges: { at: number; userId: string }[] = [];
  private clock = 0;
  /** The point each device last asked for news since. */
  private readonly read = new Map<string, number>();
  private waiting: (() => void)[] = [];

  constructor() {
    this.server = Bun.serve({
      port: 0,
      hostname: "127.0.0.1",
      idleTimeout: 120,
      fetch: (request) => this.answer(request),
    });
    this.url = `http://127.0.0.1:${this.server.port}`;
  }

  async stop(): Promise<void> {
    this.tick();
    await this.server.stop(true);
  }

  signIn(
    userId: string,
    deviceId: string = crypto.randomUUID().slice(0, 8),
  ): { matrixUserId: string; deviceId: string; accessToken: string } {
    const accessToken = crypto.randomUUID();
    this.sessions.set(accessToken, { userId, deviceId });
    this.account(userId).devices.set(deviceId, { oneTime: [] });
    return { matrixUserId: userId, deviceId, accessToken };
  }

  signOut(accessToken: string): void {
    const session = this.sessions.get(accessToken);
    if (!session) return;
    this.sessions.delete(accessToken);
    this.account(session.userId).devices.delete(session.deviceId);
    this.keysChanged(session.userId);
  }

  accountData(userId: string, type: string): unknown {
    return this.account(userId).data.get(type)?.content;
  }

  /** What another app of the person's keeps there, or nothing any more. */
  setAccountData(userId: string, type: string, content?: unknown): void {
    const { data } = this.account(userId);
    if (content === undefined) data.delete(type);
    else data.set(type, { at: this.tick(), content });
  }

  /** From now on the account's identity is replaced only with its password. */
  setPassword(userId: string, password: string): void {
    this.account(userId).password = password;
  }

  /** The public key of the account's identity. */
  identityOf(userId: string): string | undefined {
    const key = this.account(userId).identity["master_key"];
    return key && Object.values(json.parse(key["keys"])).map(String)[0];
  }

  /** The devices that signed the account's identity. */
  identitySigners(userId: string): string[] {
    const key = this.account(userId).identity["master_key"];
    const signatures = signaturesSchema.parse(key?.["signatures"] ?? {});
    return Object.keys(signatures[userId] ?? {}).map((id) =>
      id.replace("ed25519:", ""),
    );
  }

  deviceIds(userId: string): string[] {
    return [...this.account(userId).devices.keys()];
  }

  /** Whether the account's own identity signed this device. */
  isCrossSigned(userId: string, deviceId: string): boolean {
    const account = this.account(userId);
    const signer = Object.keys(
      z
        .record(z.string(), z.string())
        .parse(account.identity["self_signing_key"]?.["keys"] ?? {}),
    )[0];
    const signatures = signaturesSchema.safeParse(
      account.devices.get(deviceId)?.keys?.["signatures"],
    ).data?.[userId];
    return signer !== undefined && signatures?.[signer] !== undefined;
  }

  createRoom(userIds: string[], options: { encrypted?: boolean } = {}): string {
    const roomId = `!${crypto.randomUUID()}:test`;
    this.rooms.set(roomId, { members: new Map(), events: [] });
    const [creator = "", ...others] = userIds;
    if (options.encrypted ?? true) {
      this.setState(roomId, creator, "m.room.encryption", "", {
        algorithm: "m.megolm.v1.aes-sha2",
      });
    }
    this.join(roomId, creator);
    for (const userId of others) this.join(roomId, userId);
    return roomId;
  }

  join(roomId: string, userId: string): void {
    this.room(roomId).members.set(userId, "join");
    this.setState(roomId, userId, "m.room.member", userId, {
      membership: "join",
    });
  }

  leave(roomId: string, userId: string): void {
    this.room(roomId).members.set(userId, "leave");
    this.setState(roomId, userId, "m.room.member", userId, {
      membership: "leave",
    });
  }

  /**
   * Whether every device of the account has taken in all there is: a device
   * asks for what came after a point once it has handled what came before.
   */
  hasCaughtUp(userId: string): boolean {
    return this.deviceIds(userId).every(
      (deviceId) => (this.read.get(deviceId) ?? -1) >= this.clock,
    );
  }

  /** The events of a room as the homeserver has them. */
  eventsIn(roomId: string): RoomEvent[] {
    return this.room(roomId).events.map(({ event }) => event);
  }

  /** Session ids in the key backup an account uses now. */
  backedUp(userId: string): string[] {
    const backup = this.account(userId).backups.at(-1);
    return Object.values(backup?.rooms ?? {}).flatMap(({ sessions }) =>
      Object.keys(sessions),
    );
  }

  /** Replace the account's key backup, as an app that resets it does. */
  replaceBackup(userId: string, auth: Json): void {
    const { backups } = this.account(userId);
    backups.push({ version: `${backups.length + 1}`, auth, rooms: {} });
  }

  /** Room keys another device of the person's backed up. */
  addToBackup(userId: string, roomId: string, sessions: Json): void {
    const backup = this.account(userId).backups.at(-1);
    if (!backup) throw new Error("There is no key backup");
    const room = (backup.rooms[roomId] ??= { sessions: {} });
    Object.assign(room.sessions, sessions);
  }

  /** What the account's key backup says of itself. */
  backupAuth(userId: string): Json {
    return this.account(userId).backups.at(-1)?.auth ?? {};
  }

  oneTimeKeysLeft(userId: string, deviceId: string): number {
    return this.account(userId).devices.get(deviceId)?.oneTime.length ?? 0;
  }

  private setState(
    roomId: string,
    sender: string,
    type: string,
    stateKey: string,
    content: Json,
  ): void {
    this.append(roomId, { type, sender, content, state_key: stateKey });
  }

  private append(
    roomId: string,
    event: Omit<RoomEvent, "event_id" | "origin_server_ts">,
  ): string {
    const eventId = `$${crypto.randomUUID()}`;
    const stored: RoomEvent = {
      type: "",
      sender: "",
      content: {},
      ...event,
      event_id: eventId,
      origin_server_ts: Date.now(),
      room_id: roomId,
    };
    const { events } = this.room(roomId);
    events.push({ at: this.tick(), event: stored });
    return eventId;
  }

  private tick(): number {
    this.clock += 1;
    for (const wake of this.waiting.splice(0)) wake();
    return this.clock;
  }

  private keysChanged(userId: string): void {
    this.keyChanges.push({ at: this.tick(), userId });
  }

  private account(userId: string): Account {
    const known = this.accounts.get(userId);
    if (known) return known;
    const account: Account = {
      devices: new Map(),
      identity: {},
      data: new Map(),
      backups: [],
    };
    this.accounts.set(userId, account);
    return account;
  }

  private room(roomId: string): Room {
    const room = this.rooms.get(roomId);
    if (!room) throw new Refusal(404, "M_NOT_FOUND");
    return room;
  }

  private async answer(request: globalThis.Request): Promise<Response> {
    const url = new URL(request.url);
    const name = `${request.method} ${url.pathname.replace("/_matrix/client/v3", "")}`;
    this.requests.push(name);
    if (this.failing?.(name)) return new Response("gone", { status: 502 });
    const token = request.headers.get("authorization")?.replace("Bearer ", "");
    const session = this.sessions.get(token ?? "");
    try {
      if (this.refusing?.(name)) throw new Refusal(403, "M_FORBIDDEN");
      if (!session) throw new Refusal(401, "M_UNKNOWN_TOKEN");
      const text = await request.text();
      const answer = await this.route(request.method, {
        session,
        path: url.pathname.split("/").slice(4).map(decodeURIComponent),
        query: url.searchParams,
        body: json.parse(text ? JSON.parse(text) : {}),
      });
      if (this.losing?.(name)) return new Response("gone", { status: 502 });
      return Response.json(answer);
    } catch (error) {
      if (!(error instanceof Refusal)) throw error;
      return Response.json(
        { errcode: error.code, ...error.more },
        { status: error.status },
      );
    }
  }

  private route(method: string, request: Request): Json | Promise<Json> {
    const [first = "", second = "", third = ""] = request.path;
    switch (`${method} ${first}`) {
      // The versions, which are the one path that is not of a version.
      case "GET ":
        return { versions: ["v1.11"] };
      case "GET sync":
        return this.sync(request);
      case "POST keys":
        return this.keys(second, request);
      case "PUT sendToDevice":
        return this.once(request, () => this.sendToDevice(second, request));
      case "PUT user":
        this.account(request.session.userId).data.set(request.path[3] ?? "", {
          at: this.tick(),
          content: request.body,
        });
        return {};
      case "GET user":
        return found(
          this.account(request.session.userId).data.get(request.path[3] ?? "")
            ?.content,
        );
      case "POST user":
        // A filter, which its syncs do without.
        return { filter_id: "0" };
      case "GET pushrules":
        return { global: {} };
      case "PUT rooms":
        return this.once(request, () => ({
          event_id: this.append(second, {
            type: request.path[3] ?? "",
            sender: request.session.userId,
            content: request.body,
          }),
        }));
      case "GET rooms":
        return this.readRoom(second, third, request);
      case "POST room_keys":
      case "GET room_keys":
      case "PUT room_keys":
      case "DELETE room_keys":
        return this.backup(method, request);
      default:
        throw new Refusal(404, "M_UNRECOGNIZED");
    }
  }

  /** The same transaction id from the same device happens once. */
  private once(request: Request, work: () => Json): Json {
    const key = [
      request.session.userId,
      request.session.deviceId,
      ...request.path,
    ].join("|");
    const done = this.transactions.get(key);
    if (done) return done;
    const answer = work();
    this.transactions.set(key, answer);
    return answer;
  }

  private keys(what: string, { session, body, path }: Request): Json {
    const account = this.account(session.userId);
    const device = account.devices.get(session.deviceId);
    if (!device) throw new Refusal(401, "M_UNKNOWN_TOKEN");
    if (what === "upload") {
      if (body["device_keys"]) {
        device.keys = json.parse(body["device_keys"]);
        this.keysChanged(session.userId);
      }
      for (const [id, key] of Object.entries(
        json.parse(body["one_time_keys"] ?? {}),
      )) {
        this.publishOneTimeKey(session, id, key);
        device.oneTime.push([id, key]);
      }
      const [fallback] = Object.entries(
        json.parse(body["fallback_keys"] ?? {}),
      );
      if (fallback) {
        device.fallback = { id: fallback[0], key: fallback[1], used: false };
      }
      return { one_time_key_counts: this.keyCounts(session) };
    }
    if (what === "query") {
      const users = Object.keys(json.parse(body["device_keys"]));
      const part = (name: string): Json =>
        Object.fromEntries(
          users.flatMap((userId) => {
            const key = this.account(userId).identity[name];
            return key ? [[userId, key]] : [];
          }),
        );
      return {
        device_keys: Object.fromEntries(
          users.map((userId) => [
            userId,
            Object.fromEntries(
              [...this.account(userId).devices].flatMap(([id, { keys }]) =>
                keys ? [[id, keys]] : [],
              ),
            ),
          ]),
        ),
        master_keys: part("master_key"),
        self_signing_keys: part("self_signing_key"),
        user_signing_keys: part("user_signing_key"),
      };
    }
    if (what === "claim") {
      return {
        one_time_keys: Object.fromEntries(
          Object.entries(jsonMap.or(json).parse(body["one_time_keys"])).map(
            ([userId, devices]) => [
              userId,
              Object.fromEntries(
                Object.keys(json.parse(devices)).flatMap((deviceId) => {
                  const key = this.claim(userId, deviceId);
                  return key ? [[deviceId, { [key[0]]: key[1] }]] : [];
                }),
              ),
            ],
          ),
        ),
      };
    }
    if (what === "device_signing") {
      const before = account.identity["master_key"];
      const auth = z.object({ password: z.string() }).safeParse(body["auth"]);
      if (
        before &&
        account.password &&
        auth.data?.password !== account.password
      )
        throw new Refusal(401, "M_FORBIDDEN", {
          session: "1",
          flows: [{ stages: ["m.login.password"] }],
        });
      Object.assign(account.identity, jsonMap.parse(body));
      this.keysChanged(session.userId);
      return {};
    }
    if (what === "signatures" && path[2] === "upload") {
      for (const [userId, signed] of Object.entries(nested.parse(body))) {
        for (const [id, value] of Object.entries(signed)) {
          this.sign(userId, id, value);
        }
        this.keysChanged(userId);
      }
      return { failures: {} };
    }
    throw new Refusal(404, "M_UNRECOGNIZED");
  }

  /** A key id stands for one key; a device that forgot it made one repeats it. */
  private publishOneTimeKey(session: Session, id: string, key: unknown): void {
    const name = `${session.userId} ${session.deviceId} ${id}`;
    const value = JSON.stringify(key);
    if ((this.oneTimeKeys.get(name) ?? value) !== value) {
      this.problems.push(`${name} was published for two keys`);
    }
    this.oneTimeKeys.set(name, value);
  }

  private claim(
    userId: string,
    deviceId: string,
  ): [string, unknown] | undefined {
    const device = this.account(userId).devices.get(deviceId);
    const oneTime = device?.oneTime.shift();
    if (oneTime) {
      this.tick();
      return oneTime;
    }
    if (!device?.fallback) return undefined;
    device.fallback.used = true;
    return [device.fallback.id, device.fallback.key];
  }

  private sign(userId: string, id: string, signed: Json): void {
    const account = this.account(userId);
    const target =
      account.devices.get(id)?.keys ??
      Object.values(account.identity).find((key) =>
        Object.values(json.parse(key["keys"])).includes(id),
      );
    if (!target) return;
    const before = signaturesSchema.parse(target["signatures"] ?? {});
    const added = signaturesSchema.parse(signed["signatures"] ?? {});
    target["signatures"] = Object.fromEntries(
      [...new Set([...Object.keys(before), ...Object.keys(added)])].map(
        (signer) => [signer, { ...before[signer], ...added[signer] }],
      ),
    );
  }

  private keyCounts(session: Session): Json {
    return {
      signed_curve25519: this.oneTimeKeysLeft(session.userId, session.deviceId),
    };
  }

  private sendToDevice(type: string, { session, body }: Request): Json {
    const at = this.tick();
    for (const [userId, devices] of Object.entries(
      nested.parse(body["messages"]),
    )) {
      for (const [deviceId, content] of Object.entries(devices)) {
        const to =
          deviceId === "*"
            ? [...this.account(userId).devices.keys()]
            : [deviceId];
        for (const id of to) {
          this.inbox.push({
            at,
            to: { userId, deviceId: id },
            event: { type, sender: session.userId, content },
          });
        }
      }
    }
    return {};
  }

  private readRoom(
    roomId: string,
    what: string,
    { path, query }: Request,
  ): Json {
    const { events, members } = this.room(roomId);
    if (what === "members") {
      return {
        chunk: [...members]
          .filter(([, membership]) => membership !== "leave")
          .map(([userId, membership]) => ({
            state_key: userId,
            content: { membership },
          })),
      };
    }
    if (what === "state") {
      return found(
        events.filter(({ event }) => event.type === path[3]).at(-1)?.event
          .content,
      );
    }
    const before = Number(query.get("from") ?? events.length);
    const start = Math.max(0, before - Number(query.get("limit")));
    return {
      chunk: events
        .slice(start, before)
        .reverse()
        .map(({ event }) => event),
      ...(start > 0 ? { end: String(start) } : {}),
    };
  }

  private backup(
    method: string,
    { session, path, query, body }: Request,
  ): Json {
    const { backups } = this.account(session.userId);
    const current = backups.at(-1);
    if (path[1] === "version") {
      if (method === "POST") {
        this.replaceBackup(session.userId, json.parse(body["auth_data"]));
        return { version: `${backups.length}` };
      }
      if (method === "DELETE") {
        this.account(session.userId).backups = backups.filter(
          ({ version }) => version !== path[2],
        );
        return {};
      }
      return found(
        current && {
          version: current.version,
          algorithm: "m.megolm_backup.v1.curve25519-aes-sha2",
          auth_data: current.auth,
        },
      );
    }
    if (current?.version !== query.get("version")) {
      throw new Refusal(403, "M_WRONG_ROOM_KEYS_VERSION");
    }
    if (method === "PUT") {
      for (const [roomId, room] of Object.entries(
        z.record(z.string(), z.object({ sessions: json })).parse(body["rooms"]),
      )) {
        const kept = (current.rooms[roomId] ??= { sessions: {} });
        Object.assign(kept.sessions, room.sessions);
      }
      return { count: 0, etag: "0" };
    }
    const [roomId, sessionId] = path.slice(2);
    if (!roomId || !sessionId) return { rooms: current.rooms };
    return found(current.rooms[roomId]?.sessions[sessionId]);
  }

  private async sync({ session, query }: Request): Promise<Json> {
    const since = Number(query.get("since") ?? 0);
    this.read.set(session.deviceId, since);
    this.inbox = this.inbox.filter(
      ({ at, to }) => at > since || !sameDevice(to, session),
    );
    const first = !query.has("since");
    if (!first && Number(query.get("timeout")) > 0 && this.clock <= since) {
      await new Promise<void>((resolve) => {
        this.waiting.push(resolve);
        setTimeout(resolve, Number(query.get("timeout"))).unref();
      });
    }
    const { devices, data } = this.account(session.userId);
    const device = devices.get(session.deviceId);
    const joined = [...this.rooms].filter(
      ([, { members }]) => members.get(session.userId) === "join",
    );
    const fresh = joined.flatMap(([roomId, room]) => {
      const events = room.events
        .filter(({ at }) => at > since)
        .map(({ event }) => event);
      if (events.length === 0) return [];
      const timeline = {
        events: events.slice(-20),
        limited: first || events.length > 20,
      };
      return [[roomId, { state: { events: [] }, timeline }]];
    });
    return {
      next_batch: String(this.clock),
      account_data: {
        events: [...data].flatMap(([type, { at, content }]) =>
          at > since ? [{ type, content }] : [],
        ),
      },
      to_device: {
        events: this.inbox
          .filter(({ to }) => sameDevice(to, session))
          .map(({ event }) => event),
      },
      device_lists: {
        changed: [
          ...new Set(
            this.keyChanges
              .filter(({ at }) => at > since)
              .map(({ userId }) => userId),
          ),
        ],
      },
      device_one_time_keys_count: this.keyCounts(session),
      device_unused_fallback_key_types:
        device?.fallback && !device.fallback.used ? ["signed_curve25519"] : [],
      rooms: { join: Object.fromEntries(fresh) },
    };
  }
}

function sameDevice(a: Session, b: Session): boolean {
  return a.userId === b.userId && a.deviceId === b.deviceId;
}

function found(value: unknown): Json {
  if (value === undefined) throw new Refusal(404, "M_NOT_FOUND");
  return json.parse(value);
}
