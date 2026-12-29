import { createHmac } from "node:crypto";
import {
  DOOR_ACCOUNT_PREFIX,
  DOOR_PLATFORM_NAMES,
  isDoorAccount,
  type DoorPlatform,
} from "@brains/contracts";
import type { MatrixMediaSession } from "@brains/utils/matrix-media";
import { z } from "@brains/utils/zod";
import { ensureBotAccount, type MatrixFetch } from "../bot-account";
import { nameAccount } from "../display-names";
import {
  PersonDevices,
  type PersonDevicesDeps,
  type PersonState,
} from "../person-devices";
import { personRequest } from "../person-request";
import type { PersonSession } from "../person-sign-in";
import type { ActingAccount } from "../room-making";

/**
 * A homeserver's accounts have no capitals. Slack's ids have nothing else, so
 * no two become the same.
 */
const lower = (id: string): string => id.toLowerCase();
/** The account that stands for a channel, and reads the room for it. */
export const channelAccount = (
  platform: DoorPlatform,
  channelId: string,
): string => `${DOOR_ACCOUNT_PREFIX}${platform}_c${lower(channelId)}`;
/** The account of someone who writes from there. */
export const writerAccount = (platform: DoorPlatform, person: string): string =>
  `${DOOR_ACCOUNT_PREFIX}${platform}_${lower(person)}`;
export const channelTitle = (platform: DoorPlatform, name: string): string =>
  `#${name} on ${DOOR_PLATFORM_NAMES[platform]}`;
export const writerTitle = (platform: DoorPlatform, name: string): string =>
  `${name} (${DOOR_PLATFORM_NAMES[platform]})`;

export interface DoorAccountsDeps extends Pick<
  PersonDevicesDeps,
  "homeserverUrl" | "store" | "process" | "logout" | "now" | "logger"
> {
  serverName: string;
  registrationToken: string;
  /** Every account the doors use, and whether it has something to do. */
  wanted(): Promise<{ account: string; isActive: boolean }[]>;
  fetch: MatrixFetch;
  wait(ms: number): Promise<void>;
}

const loginSchema = z.object({
  user_id: z.string().min(1),
  access_token: z.string().min(1),
  device_id: z.string().min(1),
});
/** How often to look whether an account is ready, and how long between. */
const LOOKS = 40;
const LOOK_MS = 500;

/**
 * The Matrix accounts the brain holds for its doors, each with a device of
 * its own: rooms are encrypted, and what someone writes on the other side
 * shows as theirs in every Matrix app.
 */
export class DoorAccounts {
  private readonly deps: DoorAccountsDeps;
  private readonly devices: PersonDevices;
  /** Wanted before the door that needs them is kept. */
  private readonly asked = new Set<string>();
  private readonly named = new Map<string, string>();

  constructor(deps: DoorAccountsDeps) {
    this.deps = deps;
    this.devices = new PersonDevices({
      ...deps,
      listPeople: (): ReturnType<DoorAccounts["listAll"]> => this.listAll(),
      mayBeEmpty: true,
      signIn: (account): ReturnType<DoorAccounts["signIn"]> =>
        this.signIn(account),
      recoveryKeyOf: (account): Uint8Array =>
        this.secret("recovery key", account),
    });
  }

  /** Whether an account is one the brain holds. */
  isOurs(matrixUserId: string): boolean {
    return (
      isDoorAccount(matrixUserId) &&
      matrixUserId.endsWith(`:${this.deps.serverName}`)
    );
  }
  idOf(account: string): string {
    return `@${account}:${this.deps.serverName}`;
  }

  round(): Promise<void> {
    return this.devices.round();
  }

  /** The account by this name, once its device runs. */
  async ready(account: string, name: string): Promise<ActingAccount> {
    this.asked.add(account);
    try {
      await this.running(account);
    } finally {
      this.asked.delete(account);
    }
    const acting = await this.act(account);
    if (!acting) throw new Error("The account of a connected channel is gone");
    if (this.named.get(account) !== name) {
      const { matrixUserId: userId, request } = acting;
      await nameAccount({ request, userId, name: () => name });
      this.named.set(account, name);
    }
    return acting;
  }

  /** The account, whether its device runs or not. */
  async act(account: string): Promise<ActingAccount | undefined> {
    const session = await this.session(account);
    return (
      session && {
        matrixUserId: session.matrixUserId,
        request: personRequest({ ...this.deps, session }),
      }
    );
  }
  /** Files, given and fetched as the account. */
  async media(
    matrixUserId: string,
  ): Promise<MatrixMediaSession & { fetch: MatrixFetch }> {
    const session = await this.session(
      matrixUserId.slice(1).split(":")[0] ?? "",
    );
    if (!session) throw new Error("The account of a connected channel is gone");
    const { homeserverUrl: baseUrl, fetch } = this.deps;
    return { baseUrl, accessToken: session.accessToken, fetch };
  }
  private async session(
    account: string,
  ): Promise<Exclude<PersonState, { keys: "elsewhere" }> | undefined> {
    const state = await this.deps.store.get(account);
    return state && state.keys !== "elsewhere" ? state : undefined;
  }

  private async running(account: string, looks = LOOKS): Promise<void> {
    if (this.devices.runs(account)) return;
    await this.devices.round({ anew: true });
    if (this.devices.runs(account)) return;
    if (looks <= 1)
      throw new Error("The account of a connected channel is not ready yet");
    await this.deps.wait(LOOK_MS);
    return this.running(account, looks - 1);
  }

  private async listAll(): Promise<{ userId: string; status: string }[]> {
    const wanted = await this.deps.wanted();
    const active = new Set([
      ...this.asked,
      ...wanted.flatMap(({ account, isActive }) => (isActive ? account : [])),
    ]);
    return [
      ...new Set([...active, ...wanted.map(({ account }) => account)]),
    ].map((userId) => ({
      userId,
      status: active.has(userId) ? "active" : "suspended",
    }));
  }

  /**
   * What opens an account follows from the homeserver's own secret, so the
   * brain can take it up again after its device was lost or removed.
   */
  private secret(kind: "password" | "recovery key", account: string): Buffer {
    return createHmac("sha256", this.deps.registrationToken)
      .update(`matrix door ${kind} ${account}`)
      .digest();
  }

  /** As a new device. */
  private async signIn(account: string): Promise<PersonSession> {
    const { homeserverUrl, registrationToken, fetch } = this.deps;
    const password = this.secret("password", account).toString("base64url");
    await ensureBotAccount({
      homeserverUrl,
      userId: this.idOf(account),
      password,
      registrationToken,
      fetch,
    });
    const base = homeserverUrl.replace(/\/+$/, "");
    const response = await fetch(`${base}/_matrix/client/v3/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "m.login.password",
        identifier: { type: "m.id.user", user: account },
        password,
        initial_device_display_name: "your brain",
      }),
    });
    if (!response.ok)
      throw new Error(`Matrix door login failed: ${response.status}`);
    const login = loginSchema.parse(await response.json());
    return {
      userId: login.user_id,
      accessToken: login.access_token,
      deviceId: login.device_id,
    };
  }
}
