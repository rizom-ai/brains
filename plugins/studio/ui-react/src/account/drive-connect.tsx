/** @jsxImportSource react */
import { Button } from "@brains/app-ui-react";
import type {
  AuthAccountAppPassword,
  AuthAccountAppPasswordSecret,
} from "@brains/contracts";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import type { ReactElement } from "react";
import { accountClass } from "../studio-account.styles";
import { aiToolsStyles as s } from "../studio-ai-tools.styles";

/**
 * A Connect request this page was opened with: from Obsidian, or from
 * `brain vault`, which waits on this computer for the app password.
 */
export type DriveConnect =
  | {
      client: "obsidian";
      /** The client's own value, handed back so it knows the answer is to its request. */
      state: string;
    }
  | {
      client: "vault";
      state: string;
      /** Where brain vault waits on this computer: a loopback address. */
      callback: string;
      /** The code brain vault shows, for the person to compare with the card. */
      code: string;
    };

/** The `obsidian://` action the Rizom Brain plugin answers. */
const PROTOCOL = "obsidian://rizom-brain";
const STATE = /^[A-Za-z0-9_-]{8,128}$/;
/** The code brain vault shows: three letters or digits, a dash, three more. */
const CODE = /^[A-Z2-9]{3}-[A-Z2-9]{3}$/;
/** Only this computer: an app password never goes anywhere else. */
const LOOPBACK: ReadonlySet<string> = new Set([
  "127.0.0.1",
  "localhost",
  "[::1]",
]);

/** A callback brain vault may be handed an app password at, or nothing. */
function loopbackCallback(raw: string | null): string | undefined {
  if (raw === null) return undefined;
  try {
    const url = new URL(raw);
    const plain =
      url.protocol === "http:" &&
      LOOPBACK.has(url.hostname) &&
      url.port !== "" &&
      url.username === "" &&
      url.password === "" &&
      url.search === "" &&
      url.hash === "";
    return plain ? url.href : undefined;
  } catch {
    // Not an address at all: no callback.
    return undefined;
  }
}

/** The Connect request in this page's query, if a client opened it. */
export function parseDriveConnect(rawSearch: string): DriveConnect | undefined {
  const params = new URLSearchParams(rawSearch);
  const state = params.get("state");
  if (state === null || !STATE.test(state)) return undefined;
  const client = params.get("connect");
  if (client === "obsidian") return { client, state };
  if (client === "vault") {
    const callback = loopbackCallback(params.get("callback"));
    const code = params.get("code");
    return callback && code !== null && CODE.test(code)
      ? { client, state, callback, code }
      : undefined;
  }
  return undefined;
}

/** shownBefore: the username of the password shown when Connect was chosen, so
 * that one is never taken for the one Connect creates. */
export type Connecting =
  | { kind: "idle" }
  | { kind: "creating" | "created"; shownBefore: string | null };

/** Connect creates an app password for the client that asked. */
export const connectingMachine: StateMachine<
  Connecting["kind"],
  "start" | "create" | "fail"
> = defineStateMachine({
  name: "drive connect",
  initial: ["idle"],
  states: ["idle", "creating", "created"],
  steps: {
    start: { from: ["idle", "created"], to: "creating" },
    create: { from: ["creating"], to: "created" },
    /** Nothing was created: the person may choose Connect again. */
    fail: { from: ["creating"], to: "idle" },
  },
});

/** The name Connect gives the app password it creates, by client. */
export function connectLabel(connect: DriveConnect): string {
  return connect.client === "obsidian" ? "Obsidian" : "brain vault";
}

/**
 * The app password Connect created, once it exists: named for the client,
 * allowed to save, and not the one shown when the person chose Connect. A
 * password made by hand before stays on this page and never goes anywhere.
 */
export function connectPassword(
  created: AuthAccountAppPasswordSecret | null,
  /** The username of the password shown when Connect was chosen. */
  shownBefore: string | null,
  /** The account's app passwords, which say each one's name and access. */
  listed: readonly AuthAccountAppPassword[],
  /** The name Connect gave it. */
  label: string,
): AuthAccountAppPasswordSecret | null {
  if (created === null || created.username === shownBefore) return null;
  const entry = listed.find(
    (candidate) => candidate.username === created.username,
  );
  return entry?.label === label && entry.access === "write" ? created : null;
}

/** The link that hands a new app password to the Obsidian that asked. */
export function obsidianConnectLink(
  state: string,
  created: Pick<AuthAccountAppPasswordSecret, "username" | "password">,
): string {
  const params = new URLSearchParams({
    state,
    username: created.username,
    password: created.password,
  });
  return `${PROTOCOL}?${params.toString()}`;
}

/** What is posted to brain vault: in the form's body, never in an address. */
function handoverFields(
  state: string,
  created: Pick<AuthAccountAppPasswordSecret, "username" | "password">,
): [string, string][] {
  return [
    ["state", state],
    ["username", created.username],
    ["password", created.password],
  ];
}

/**
 * Hand the app password to the client that asked. Obsidian gets a link it
 * answers; brain vault gets a form posted to where it waits, so the password
 * never sits in the address bar or the browser's history.
 */
export function handOver(
  connect: DriveConnect,
  created: Pick<AuthAccountAppPasswordSecret, "username" | "password">,
): void {
  if (connect.client === "obsidian") {
    window.location.assign(obsidianConnectLink(connect.state, created));
    return;
  }
  const form = document.createElement("form");
  form.method = "POST";
  form.action = connect.callback;
  for (const [name, value] of handoverFields(connect.state, created)) {
    const field = document.createElement("input");
    field.type = "hidden";
    field.name = name;
    field.value = value;
    form.append(field);
  }
  document.body.append(form);
  form.submit();
}

/** Where on this computer brain vault waits, as a person reads it. */
function portOf(callback: string): string {
  return new URL(callback).port;
}

/**
 * A client asked to sync with this brain. Nothing is created until the
 * person confirms; then the new app password goes straight to the client
 * and is never shown here.
 */
export function DriveConnectCard(props: {
  connect: DriveConnect;
  created: AuthAccountAppPasswordSecret | null;
  busy: boolean;
  onConnect: () => void;
}): ReactElement {
  const { connect, created } = props;
  const name = connectLabel(connect);
  const asked =
    connect.client === "obsidian"
      ? "Obsidian on this device asked to sync with your brain."
      : `brain vault on this computer asked to sync a folder with your brain. It shows the code ${connect.code} and port ${portOf(connect.callback)}: connect only if both match what it shows, and do not if you did not just run it.`;
  return (
    <article
      data-drive-connect={connect.client}
      className={accountClass("drive-reveal", s.client)}
    >
      <h4 className={accountClass("", s.clientName)}>Connect {name}</h4>
      {created ? (
        connect.client === "obsidian" ? (
          <>
            <p className={accountClass("", s.text)}>
              Obsidian has its own app password now. If Obsidian did not open,
              open it here; you can then close this page.
            </p>
            <a href={obsidianConnectLink(connect.state, created)}>
              Open Obsidian
            </a>
          </>
        ) : (
          <form method="post" action={connect.callback}>
            <p className={accountClass("", s.text)}>
              brain vault has its own app password now; you can close this page.
              If brain vault still waits, send it again.
            </p>
            {handoverFields(connect.state, created).map(([field, value]) => (
              <input key={field} type="hidden" name={field} value={value} />
            ))}
            <Button type="submit">Send to brain vault</Button>
          </form>
        )
      ) : (
        <>
          <p className={accountClass("", s.text)}>
            {asked} Connecting creates an app password named {name} that may
            save changes, and hands it to {name}. You can revoke it here at any
            time; an earlier one stays until you revoke it.
          </p>
          <Button type="button" disabled={props.busy} onClick={props.onConnect}>
            Connect {name}
          </Button>
        </>
      )}
    </article>
  );
}
