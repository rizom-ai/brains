import {
  defineAccountSettings,
  defineAction,
  defineRead,
  type ActionDefinition,
  type ReadDefinition,
} from "@brains/sdk/services";
import type { WebRouteDefinition } from "@brains/sdk/internal/interface-runtime";
import {
  OwnerConnection,
  type ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type {
  ConnectionDetails,
  ConnectionType,
} from "@brains/contracts/owner-connection";
import { getErrorMessage } from "@brains/utils/error";
import { createId } from "@brains/utils/id";
import { SerialQueue } from "@brains/utils/serial-queue";
import {
  CONSENT_STATE_LIFETIME,
  SingleUseStore,
} from "@brains/utils/single-use-store";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import type { CalendarSource } from "../agenda";
import { fromStoredEntry, keptEntries, type CalendarEntry } from "../model";
import { nextSnapshot, type ReadOutcome, type Snapshot } from "../snapshot";
import type { Kept } from "../store";
import {
  GoogleCalendarApi,
  GoogleOAuthClient,
  GoogleRevokedError,
  type GoogleFetch,
} from "./client";
import {
  googleConnectionMachine,
  googleConnectionState,
  isSameConnection,
  type ConnectedAccount,
} from "./connection-machine";
import { syncGoogle } from "./sync";

export const GOOGLE_PATHS = {
  start: "/calendar/google/oauth/start",
  callback: "/calendar/google/oauth/callback",
} as const;

const CONNECTION_ID = "google-calendar";
const KEY = "google";
/** A token this close to its end is renewed before use. */
const RENEW_BEFORE_MS = 60_000;
const MAX_ERROR_LENGTH = 300;

const credential = z.string().trim().min(1).max(512).regex(/^\S+$/);

type AppSchema = z.ZodObject<
  { clientId: z.ZodString; clientSecret: z.ZodString },
  z.core.$strict
>;
const appSchema: AppSchema = z.strictObject({
  clientId: credential,
  clientSecret: credential,
});
/** The Google app the brain connects with, as an Admin entered it in Studio. */
export type GoogleApp = z.output<AppSchema>;

interface AppInput {
  clientId: string;
  clientSecret?: string | undefined;
}
const appInput: z.ZodType<AppInput> = z.strictObject({
  clientId: credential,
  clientSecret: credential.optional(),
});

function appSurface(redirectUri: string): ConnectionType {
  return {
    kind: "connection",
    id: CONNECTION_ID,
    title: "Google Calendar",
    group: "Calendar",
    description:
      "Show the brain's events in your Google Calendar, and your Google events in the brain.",
    guidance: `In the Google Cloud console, enable the Google Calendar API, create an OAuth client of the type Web application, and add this authorized redirect URI: ${redirectUri}. While the app is in testing, add your own Google account as a test user.`,
    afterChange: "The Anchor connects Google Calendar with it under Calendar.",
    next: {
      label: "Save and connect Google Calendar",
      path: GOOGLE_PATHS.start,
    },
    limit: 1,
    fields: [
      { kind: "text", key: "clientId", label: "Client ID", prefill: true },
      {
        kind: "secret",
        key: "clientSecret",
        label: "Client secret",
        hint: "Google checks it when you connect, not when you save.",
      },
    ],
  };
}

type TokenSchema = z.ZodObject<{
  refreshToken: z.ZodString;
  accessToken: z.ZodString;
  expiresAt: z.ZodISODateTime;
}>;
const tokenSchema: TokenSchema = z.object({
  refreshToken: z.string().trim().min(1),
  accessToken: z.string().trim().min(1),
  expiresAt: z.iso.datetime(),
});

const tokenFields = {
  refreshToken: { label: "Renewing token", secret: true },
  accessToken: { label: "Access token", secret: true },
  expiresAt: { label: "Expires (ISO date and time)" },
} as const;

type GoogleStatusSchema = z.ZodObject<{
  status: z.ZodEnum<{
    "not-set-up": "not-set-up";
    disconnected: "disconnected";
    connected: "connected";
  }>;
  next: z.ZodString;
  startUrl: z.ZodOptional<z.ZodString>;
  checkedAt: z.ZodOptional<z.ZodString>;
  error: z.ZodOptional<z.ZodString>;
  events: z.ZodOptional<z.ZodNumber>;
}>;
export const googleStatusSchema: GoogleStatusSchema = z.object({
  status: z.enum(["not-set-up", "disconnected", "connected"]),
  /** What to do, or what the connection does, in a sentence. */
  next: z.string(),
  /** Where the Anchor starts connecting, in a browser signed in to Studio. */
  startUrl: z.string().optional(),
  checkedAt: z.string().optional(),
  error: z.string().optional(),
  /** How many of the person's own Google events the brain shows. */
  events: z.number().optional(),
});
export type GoogleStatus = z.output<GoogleStatusSchema>;

type NoInput = z.ZodObject<Record<never, never>>;

/** Whether the brain is connected to the Anchor's Google Calendar. */
export const calendarGoogleStatus: ReadDefinition<
  "google-status",
  NoInput,
  GoogleStatusSchema
> = defineRead({
  name: "google-status",
  description:
    "Read whether the brain is connected to the Anchor's Google Calendar: not set up (an Admin adds the Google app under Studio, Connections), disconnected (the Anchor connects on Studio's Calendar page) or connected, with when it was last brought in step and any error.",
  permission: "admin",
  input: z.object({}),
  output: googleStatusSchema,
});

export const calendarGoogleDisconnect: ActionDefinition<
  "google-disconnect",
  NoInput,
  z.ZodObject<{ disconnected: z.ZodBoolean }>
> = defineAction({
  name: "google-disconnect",
  description:
    "Forget the Anchor's Google Calendar connection: Google's events leave the brain's calendar, and the copies of the brain's events stay in Google as they are. Takes one item, {}.",
  permission: "admin",
  confirmation: {
    kind: "static",
    message:
      "Disconnect Google Calendar? Your Google events leave the brain's calendar; the brain's events already in Google stay there.",
  },
  input: z.object({}),
  output: z.object({ disconnected: z.boolean() }),
});

export interface GoogleConnectionDeps {
  runtime: ServiceRuntime;
  packageName: string;
  origin: string;
  account: Kept<ConnectedAccount>;
  synced: Kept<Snapshot>;
  /** The brain's own events, which the Anchor's Google Calendar gets. */
  planned(): Promise<CalendarEntry[]>;
  /** Where the Anchor returns after consent: the Calendar page. */
  workspaceUrl(): string;
  now(): Date;
  fetch?: GoogleFetch | undefined;
}

export interface GoogleConnection {
  readonly routes: readonly WebRouteDefinition[];
  status(): Promise<GoogleStatus>;
  disconnect(): Promise<{ disconnected: boolean }>;
  /** Bring Google and the brain in step; nothing while not connected. */
  sync(): Promise<void>;
  /** The person's Google events, as a calendar the brain shows. */
  sources(): Promise<CalendarSource[]>;
}

function privateResponse(status: number, location?: string): Response {
  return new Response(null, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...(location ? { Location: location } : {}),
    },
  });
}

/**
 * The Anchor's Google Calendar. An Admin enters the Google app under
 * Studio's Connections and the Anchor consents from the Calendar page. The
 * tokens stay in the Anchor's account settings, and never reach a browser.
 */
export function googleConnection(deps: GoogleConnectionDeps): GoogleConnection {
  const { runtime, account, synced } = deps;
  const nowMs = (): number => deps.now().getTime();
  const redirectUri = new URL(GOOGLE_PATHS.callback, deps.origin).toString();
  const startUrl = new URL(GOOGLE_PATHS.start, deps.origin).toString();

  const app = new OwnerConnection<GoogleApp, AppInput>(runtime, {
    surface: appSurface(redirectUri),
    delegated: true,
    schema: appSchema,
    input: appInput,
    describe: (active): ConnectionDetails => ({
      identity: "Google Calendar",
      values: { clientId: active.clientId },
    }),
    prepare: async (next, saved): Promise<GoogleApp> => {
      // A saved secret belongs to its own app, never to another client ID.
      const clientSecret =
        next.clientSecret ??
        (saved?.clientId === next.clientId ? saved.clientSecret : undefined);
      if (!clientSecret) throw new Error("Missing client secret");
      return { clientId: next.clientId, clientSecret };
    },
  });

  const tokens = runtime.accountSettings.register({
    ownerPluginId: runtime.pluginId,
    packageName: deps.packageName,
    definitionId: CONNECTION_ID,
    definition: defineAccountSettings({
      title: "Google Calendar",
      description:
        "The Google Calendar connection the brain keeps your events in step with. Connect from Calendar in Studio.",
      schema: tokenSchema,
      fields: tokenFields,
    }),
  });

  const oauthOf = (active: GoogleApp): GoogleOAuthClient =>
    new GoogleOAuthClient({ ...active, redirectUri }, deps.fetch);

  /** The app in use and the account connected with it, when both stand. */
  const connected = async (): Promise<
    { app: GoogleApp; account: ConnectedAccount } | undefined
  > => {
    const [active, held] = await Promise.all([app.active(), account.get(KEY)]);
    if (!active || held?.clientId !== active.clientId) return undefined;
    // A connection made by someone who is no longer the Anchor, or no longer
    // active, reads and writes nothing.
    const users = (await runtime.auth()?.listUsers()) ?? [];
    const user = users.find((candidate) => candidate.userId === held.userId);
    return user?.isAnchor && user.status === "active"
      ? { app: active, account: held }
      : undefined;
  };

  /** Orders the changes to the connection: its account, token and snapshot. */
  const changes = new SerialQueue();
  /** A sync calls Google between its changes, so two of them never overlap. */
  const syncs = new SerialQueue();

  /**
   * Work of a sync on the connection it started with; nothing when the Anchor
   * disconnected or connected again while Google was answering.
   */
  const whileConnected = <T>(
    started: ConnectedAccount,
    work: () => Promise<T>,
  ): Promise<T | undefined> =>
    changes.run(async () => {
      const held = await account.get(KEY);
      return held &&
        googleConnectionState(held) === "connected" &&
        isSameConnection(held, started)
        ? work()
        : undefined;
    });

  /** An access token that still works, renewed when it is about to end. */
  const accessToken = async (
    active: GoogleApp,
    started: ConnectedAccount,
  ): Promise<string | undefined> => {
    const { userId } = started;
    const stored = await whileConnected(started, () =>
      runtime.accountSettings.getForActor(tokens, userId),
    );
    if (!stored) return undefined;
    if (Date.parse(stored.expiresAt) - nowMs() > RENEW_BEFORE_MS) {
      return stored.accessToken;
    }
    const renewed = await oauthOf(active).refresh(stored.refreshToken, nowMs());
    return whileConnected(started, async () => {
      await runtime.accountSettings.save(tokens.id, userId, { ...renewed });
      return renewed.accessToken;
    });
  };

  const keep = (
    started: ConnectedAccount,
    outcome: ReadOutcome,
  ): Promise<void> =>
    whileConnected(started, async () =>
      synced.set(KEY, nextSnapshot(await synced.get(KEY), outcome, deps.now())),
    );

  /** Google stopped honoring the connection: its token is worth nothing. */
  const revoke = (started: ConnectedAccount): Promise<void> =>
    changes.run(async () => {
      const { outcome } = await writeStored(account, KEY, (held) =>
        isSameConnection(held, started) &&
        googleConnectionMachine.can(googleConnectionState(held), "revoke")
          ? { ...held, revoked: true }
          : undefined,
      );
      if (outcome !== "written") return;
      await runtime.accountSettings.delete(tokens.id, started.userId);
      await synced.delete(KEY);
    });

  const syncOnce = async (): Promise<void> => {
    const current = await connected();
    if (!current) return;
    const started = current.account;
    if (googleConnectionState(started) !== "connected") return;
    try {
      const token = await accessToken(current.app, started);
      if (!token) return;
      const { entries } = await syncGoogle(
        new GoogleCalendarApi(token, deps.fetch),
        keptEntries(await deps.planned(), deps.now()),
      );
      await keep(started, { step: "fetch", entries });
    } catch (error) {
      if (error instanceof GoogleRevokedError) return revoke(started);
      const message = getErrorMessage(error);
      runtime.logger.warn(`Google Calendar: ${message}`);
      await keep(started, {
        step: "fail",
        error: message.slice(0, MAX_ERROR_LENGTH),
      });
    }
  };
  const sync = (): Promise<void> => syncs.run(syncOnce);

  const status = async (): Promise<GoogleStatus> => {
    if (!(await app.active())) {
      return {
        status: "not-set-up",
        next: "An Admin adds a Google app under Settings, Connections, Google Calendar. Then the Anchor connects here.",
      };
    }
    const current = await connected();
    if (!current || current.account.revoked) {
      return {
        status: "disconnected",
        startUrl,
        next: current?.account.revoked
          ? "Google no longer accepts the connection. The Anchor connects again, signed in to Studio."
          : "The Anchor connects their Google Calendar, signed in to Studio.",
      };
    }
    const snapshot = await synced.get(KEY);
    return {
      status: "connected",
      next: "The brain's events are copied to your Google Calendar, and your Google events show in the brain. A change to a copy in Google is not brought back.",
      ...(snapshot
        ? {
            checkedAt: snapshot.checkedAt,
            events: snapshot.entries.length,
            ...(snapshot.error ? { error: snapshot.error } : {}),
          }
        : {}),
    };
  };

  const states = new SingleUseStore<string>({
    ...CONSENT_STATE_LIFETIME,
    now: nowMs,
  });

  const back = (outcome: "connected" | "declined" | "failed"): Response => {
    const url = deps.workspaceUrl();
    return privateResponse(
      303,
      `${url}${url.includes("?") ? "&" : "?"}view=setup&google=${outcome}`,
    );
  };

  const anchorOf = async (request: Request): Promise<string | undefined> => {
    const session = await runtime.auth()?.resolveSession(request);
    return session?.permissionLevel === "admin" && session.isAnchor
      ? session.userId
      : undefined;
  };

  /**
   * Both routes are GET navigations, which carry no Origin header, so start
   * is guarded by the Anchor's session. A forced start only shows the Anchor
   * their own Google consent page.
   */
  const start = async (request: Request): Promise<Response> => {
    const session = await runtime.auth()?.resolveSession(request);
    if (!session) return privateResponse(401);
    const userId = await anchorOf(request);
    if (!userId) return privateResponse(403);
    const active = await app.active();
    if (!active) return back("failed");
    return privateResponse(
      302,
      oauthOf(active).authorizationUrl(states.issue(userId)).toString(),
    );
  };

  /** The state is single-use and only the session that started it may return it. */
  const callback = async (request: Request): Promise<Response> => {
    const params = new URL(request.url).searchParams;
    const started = states.take(params.get("state") ?? "");
    const userId = await anchorOf(request);
    if (!started || started !== userId) return back("failed");
    if (params.has("error")) return back("declined");
    const code = params.get("code");
    const active = await app.active();
    if (!code || !active) return back("failed");
    try {
      const token = await oauthOf(active).exchange(code, nowMs());
      await changes.run(async () => {
        const held = await account.get(KEY);
        googleConnectionMachine.take(googleConnectionState(held), "connect");
        // The Anchor before keeps nothing here: only one account is connected.
        if (held && held.userId !== userId)
          await runtime.accountSettings.delete(tokens.id, held.userId);
        await runtime.accountSettings.save(tokens.id, userId, { ...token });
        await account.set(KEY, {
          userId,
          clientId: active.clientId,
          connectionId: createId(),
        });
        await synced.delete(KEY);
      });
    } catch (error) {
      runtime.logger.warn(
        `Google Calendar connection failed: ${getErrorMessage(error)}`,
      );
      return back("failed");
    }
    await sync();
    return back("connected");
  };

  return {
    routes: [
      ...app.routes(),
      { path: GOOGLE_PATHS.start, method: "GET", public: true, handler: start },
      {
        path: GOOGLE_PATHS.callback,
        method: "GET",
        public: true,
        handler: callback,
      },
    ],
    status,
    sync,
    disconnect: () =>
      changes.run(async (): ReturnType<GoogleConnection["disconnect"]> => {
        const held = await account.get(KEY);
        if (
          !held ||
          !googleConnectionMachine.can(
            googleConnectionState(held),
            "disconnect",
          )
        ) {
          return { disconnected: false };
        }
        await runtime.accountSettings.delete(tokens.id, held.userId);
        await account.delete(KEY);
        await synced.delete(KEY);
        return { disconnected: true };
      }),
    sources: async (): Promise<CalendarSource[]> => {
      const snapshot = await synced.get(KEY);
      if (!snapshot || !(await connected())) return [];
      return [
        {
          id: "google",
          name: "Google Calendar",
          kind: "google",
          entries: snapshot.entries.map(fromStoredEntry),
          checkedAt: snapshot.checkedAt,
          ...(snapshot.error ? { error: snapshot.error } : {}),
        },
      ];
    },
  };
}
