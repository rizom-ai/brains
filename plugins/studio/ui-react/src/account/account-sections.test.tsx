/** @jsxImportSource react */
import { installDomGlobals, type RestoreGlobals } from "@brains/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AuthAccountSnapshot } from "@brains/contracts";
import { AccountApp, type AccountAppProps } from "./account-view";
import { AccountClient } from "./account-api";
import type { DriveConnect } from "./drive-connect";
import { listenForStudioInstall } from "../studio-install";

let windowInstance: Window;
let root: Root;
let requests: number;
let restoreGlobals: RestoreGlobals;
const queries = new QueryClient();
/** The page within the queries the whole of Studio shares. */
const accountPage = (props: AccountAppProps): ReactElement =>
  createElement(
    QueryClientProvider,
    { client: queries },
    createElement(AccountApp, props),
  );
const snapshot: AuthAccountSnapshot = {
  displayName: "Mira",
  role: "trusted",
  passkeys: [],
  appPasswords: [],
  sessions: [],
  linkedBrains: [],
  signInApprovals: [],
  connectedChannels: [],
  pluginSettings: [
    {
      id: "mailbox",
      title: "Personal mailbox",
      configured: false,
      revision: null,
      fields: [
        {
          name: "password",
          label: "Password",
          control: "text",
          secret: true,
          required: true,
        },
      ],
    },
  ],
};
beforeEach(() => {
  windowInstance = new Window({ url: "http://brain.test/studio" });
  restoreGlobals = installDomGlobals(windowInstance, {
    NodeFilter: windowInstance.NodeFilter,
    HTMLInputElement: windowInstance.HTMLInputElement,
    HTMLTextAreaElement: windowInstance.HTMLTextAreaElement,
    HTMLFormElement: windowInstance.HTMLFormElement,
    FormData: windowInstance.FormData,
    Event: windowInstance.Event,
    CustomEvent: windowInstance.CustomEvent,
    KeyboardEvent: windowInstance.KeyboardEvent,
    MutationObserver: windowInstance.MutationObserver,
    ResizeObserver: windowInstance.ResizeObserver,
    getComputedStyle: windowInstance.getComputedStyle.bind(windowInstance),
    requestAnimationFrame:
      windowInstance.requestAnimationFrame.bind(windowInstance),
    cancelAnimationFrame:
      windowInstance.cancelAnimationFrame.bind(windowInstance),
  });
  const host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  requests = 0;
});
afterEach(async () => {
  await act(async () => root.unmount());
  // Radix dispatches its focus-restoration event on the next task.
  await Bun.sleep(1);
  windowInstance.close();
  restoreGlobals();
});
/** Types into an input the way a person does, so React sees the change. */
async function type(
  input: HTMLInputElement | HTMLTextAreaElement,
  value: string,
): Promise<void> {
  await act(async () => {
    Object.getOwnPropertyDescriptor(
      input instanceof HTMLTextAreaElement
        ? windowInstance.HTMLTextAreaElement.prototype
        : windowInstance.HTMLInputElement.prototype,
      "value",
    )?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
function buttonNamed(label: string): HTMLButtonElement {
  const button = [
    ...document.querySelectorAll<HTMLButtonElement>("button"),
  ].find((node) => node.textContent === label);
  if (!button) throw Error(`Missing ${label} button`);
  return button;
}
it("starts Add passkey on its injected client without losing the method receiver", async () => {
  const client = new AccountClient({
    fetch: async (input, init): Promise<Response> => {
      requests += 1;
      expect(String(input)).toBe("/auth/account/passkeys/options");
      expect(init?.method).toBe("POST");
      expect(init?.credentials).toBe("same-origin");
      // Stop before the browser ceremony; never create a credential in this test.
      return Response.json(
        { error: "Registration unavailable in test" },
        { status: 503 },
      );
    },
  });
  await act(async () =>
    root.render(
      accountPage({
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
        },
        initialAccount: snapshot,
        client,
      }),
    ),
  );
  const button = buttonNamed("Add a passkey");
  await act(async () => {
    button.click();
  });
  expect(requests).toBe(1);
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    "Registration unavailable in test",
  );
  expect(document.body.textContent).not.toContain("fetchFn");
  expect(button.disabled).toBe(false);
});

it("fills Save name once the name differs from the saved one", async () => {
  await mountAccount(snapshot, []);
  const input = document.querySelector<HTMLInputElement>("#display-name");
  if (!input) throw Error("Missing name input");
  expect(buttonNamed("Save name").getAttribute("data-variant")).toBe("outline");

  await type(input, "Mira Reyes");
  expect(buttonNamed("Save name").getAttribute("data-variant")).toBe("primary");

  await type(input, "Mira");
  expect(buttonNamed("Save name").getAttribute("data-variant")).toBe("outline");
});

it("fills Save once a setting changes, and empties it when changed back", async () => {
  await mountAccount(
    {
      ...snapshot,
      pluginSettings: [
        {
          id: "mailbox",
          title: "Mailbox",
          configured: true,
          revision: 1,
          fields: [
            {
              name: "host",
              label: "Mail server (IMAP)",
              control: "text",
              secret: false,
              required: true,
              value: "imap.example.com",
            },
          ],
        },
      ],
    },
    [],
  );
  const host = document.querySelector<HTMLInputElement>(
    "#setting-mailbox-host",
  );
  if (!host) throw Error("Missing host input");
  expect(buttonNamed("Save mailbox").getAttribute("data-variant")).toBe(
    "outline",
  );

  await type(host, "imap.elsewhere.test");
  expect(buttonNamed("Save mailbox").getAttribute("data-variant")).toBe(
    "primary",
  );

  await type(host, "imap.example.com");
  expect(buttonNamed("Save mailbox").getAttribute("data-variant")).toBe(
    "outline",
  );
  expect(requests).toBe(0);
});

it("disconnects a mailbox only once it is confirmed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      pluginSettings: [
        {
          id: "mailbox",
          title: "Mailbox",
          configured: true,
          revision: 1,
          fields: [],
        },
      ],
    },
    sent,
  );

  await press("Disconnect mailbox");
  expect(sent).toEqual([]);
  const dialog = document.querySelector(
    '[role="alertdialog"], [role="dialog"]',
  );
  expect(dialog?.textContent).toContain("Disconnect your mailbox?");
  expect(dialog?.textContent).toContain(
    "The brain stops reading it. Nothing outside the brain is touched.",
  );

  await press("Disconnect");
  expect(sent).toEqual([
    {
      path: "/auth/account/plugin-settings",
      body: { action: "delete", definitionId: "mailbox" },
    },
  ]);
});

it("switches panels from the index without losing or submitting draft edits", async () => {
  const scrolled: string[] = [];
  const original = windowInstance.HTMLElement.prototype.scrollIntoView;
  windowInstance.HTMLElement.prototype.scrollIntoView = function (
    this: HTMLElement,
  ): void {
    scrolled.push(
      this.id === "" ? (this.className.split(" ")[0] ?? "") : this.id,
    );
  };
  try {
    const sent: Array<{ path: string; body: unknown }> = [];
    await mountAccount(snapshot, sent);
    const name = document.querySelector<HTMLInputElement>("#display-name");
    if (!name) throw Error("Missing profile name");
    await type(name, "Unsubmitted name");
    const link = document.querySelector<HTMLAnchorElement>(
      '[data-account-index] a[href="?section=identities"]',
    );
    if (!link) throw Error("Missing index link");
    await act(async () => {
      link.click();
    });
    expect(scrolled).toEqual(["account-page"]);
    expect(document.activeElement?.id).toBe("account-identities-title");
    expect(
      document.getElementById("account-profile")?.parentElement?.hidden,
    ).toBe(true);
    expect(
      document.getElementById("account-identities")?.parentElement?.hidden,
    ).toBe(false);

    // The first section opens the page from its top, head and all.
    const profile = document.querySelector<HTMLAnchorElement>(
      '[data-account-index] a[href="?section=profile"]',
    );
    await act(async () => {
      profile?.click();
    });
    expect(scrolled).toEqual(["account-page", "account-page"]);
    expect(
      document.querySelector<HTMLInputElement>("#display-name")?.value,
    ).toBe("Unsubmitted name");
    expect(sent).toEqual([]);
  } finally {
    windowInstance.HTMLElement.prototype.scrollIntoView = original;
  }
});

it("opens at the section a link asked for", async () => {
  const scrolled: string[] = [];
  const original = windowInstance.HTMLElement.prototype.scrollIntoView;
  windowInstance.HTMLElement.prototype.scrollIntoView = function (
    this: HTMLElement,
  ): void {
    scrolled.push(
      this.id === "" ? (this.className.split(" ")[0] ?? "") : this.id,
    );
  };
  try {
    await mountAccount(snapshot, [], { initialSection: "security" });
    expect(scrolled).toEqual(["account-page"]);
    expect(document.activeElement?.id).toBe("account-sign-in-title");
  } finally {
    windowInstance.HTMLElement.prototype.scrollIntoView = original;
  }
});

async function mountAccount(
  account: AuthAccountSnapshot,
  sent: Array<{ path: string; body: unknown }>,
  bootstrap: { initialSection?: string } = {},
): Promise<void> {
  const client = new AccountClient({
    fetch: async (input, init): Promise<Response> => {
      requests += 1;
      sent.push({
        path: String(input),
        body:
          typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      });
      return Response.json({ account });
    },
  });
  function open(initialSection?: string): void {
    root.render(
      accountPage({
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
          initialSection,
        },
        onSectionChange: open,
        initialAccount: account,
        client,
      }),
    );
  }
  await act(async () => open(bootstrap.initialSection));
}

it("says why the account did not load, and reads it again on Retry", async () => {
  let reads = 0;
  const client = new AccountClient({
    fetch: async (): Promise<Response> =>
      ++reads === 1
        ? Response.json({ error: "Account unavailable" }, { status: 503 })
        : Response.json({ account: snapshot }),
  });
  await act(async () =>
    root.render(
      accountPage({
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
        },
        client,
      }),
    ),
  );
  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    "Could not load your account. Account unavailableRetry",
  );
  await act(async () => buttonNamed("Retry").click());
  expect(reads).toBe(2);
  expect(document.querySelector('[role="alert"]')).toBeNull();
  expect(document.querySelector("#display-name")).not.toBeNull();
});

it("returns to the phone index with focus and unsubmitted profile edits intact", async () => {
  windowInstance.happyDOM.setInnerWidth(390);
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(snapshot, sent);
  const profile = (): HTMLAnchorElement | null =>
    document.querySelector('[aria-controls="account-profile"]');
  expect(
    document.querySelector(".account-sections > div:not([hidden])"),
  ).toBeNull();
  await act(async () => {
    profile()?.click();
  });
  const input = document.querySelector<HTMLInputElement>("#display-name");
  if (!input) throw Error("Missing profile name");
  await type(input, "My unfinished edit");
  expect(profile()).toBeNull();
  await press("Account");
  expect(document.activeElement).toBe(profile());
  await act(async () => {
    profile()?.click();
  });
  expect(document.querySelector<HTMLInputElement>("#display-name")?.value).toBe(
    "My unfinished edit",
  );
  expect(sent).toEqual([]);
});

async function press(label: string): Promise<void> {
  const button = [...document.querySelectorAll<HTMLButtonElement>("button")]
    .reverse()
    .find((node) => node.textContent === label);
  if (!button) throw Error(`Missing ${label} button`);
  await act(async () => {
    button.click();
  });
}

it("keeps the browser's install offer until Account opens and consumes it once", async () => {
  listenForStudioInstall();
  let prompts = 0;
  const offer = (): void => {
    window.dispatchEvent(
      Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
        prompt: async () => {
          prompts++;
        },
      }),
    );
  };
  offer();
  await mountAccount(snapshot, []);
  await press("Install");
  expect(prompts).toBe(1);
  expect(document.body.textContent).not.toContain("Install Studio");
  await act(async () => offer());
  expect(document.body.textContent).toContain("Install Studio");
  await act(async () => {
    window.dispatchEvent(new Event("appinstalled"));
  });
  expect(document.body.textContent).not.toContain("Install Studio");
});

it.each([false, true])(
  "offers iOS guidance without a button unless standalone (%s)",
  async (standalone) => {
    Object.defineProperty(window.navigator, "standalone", {
      value: standalone,
    });
    await mountAccount(snapshot, []);
    expect(document.body.textContent.includes("Add to Home Screen")).toBe(
      !standalone,
    );
    expect(document.body.textContent).not.toContain("Install Studio");
  },
);

it("shows no install row without a browser offer", async () => {
  await mountAccount(snapshot, []);
  expect(document.body.textContent).not.toMatch(
    /Install Studio|Add to Home Screen/,
  );
});

it("ends another browser session only once it is confirmed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      sessions: [
        { id: "here", current: true, createdAt: 1, expiresAt: 2 },
        { id: "there", current: false, createdAt: 1, expiresAt: 2 },
      ],
    },
    sent,
  );

  await press("End");
  expect(document.body.textContent).toContain("End this browser session?");
  expect(sent).toEqual([]);

  await press("End session");
  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "revokeSession",
        confirmation: "revokeSession",
        sessionId: "there",
      },
    },
  ]);
});

it("saves personal settings with checkbox and number values as their types", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      pluginSettings: [
        {
          id: "mailbox",
          title: "Personal mailbox",
          configured: false,
          revision: null,
          fields: [
            {
              name: "host",
              label: "Host",
              control: "text",
              secret: false,
              required: true,
            },
            {
              name: "port",
              label: "Port",
              control: "number",
              secret: false,
              required: false,
            },
            {
              name: "tls",
              label: "TLS",
              control: "checkbox",
              secret: false,
              required: false,
            },
          ],
        },
      ],
    },
    sent,
  );
  const host = document.querySelector<HTMLInputElement>(
    "#setting-mailbox-host",
  );
  const port = document.querySelector<HTMLInputElement>(
    "#setting-mailbox-port",
  );
  if (!host || !port) throw Error("Missing settings inputs");
  host.value = "imap.test.invalid";
  port.value = "993";

  await act(async () => {
    host
      .closest("form")
      ?.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });

  expect(sent).toEqual([
    {
      path: "/auth/account/plugin-settings",
      body: {
        action: "save",
        definitionId: "mailbox",
        values: { host: "imap.test.invalid", port: 993, tls: false },
      },
    },
  ]);
});

const driveAccount: AuthAccountSnapshot = {
  ...snapshot,
  pluginSettings: [],
  appPasswords: [
    {
      id: "k3x9",
      username: "dav-k3x9",
      label: "Laptop",
      access: "read",
      createdAt: 1_735_689_600,
      expiresAt: 1_767_225_600,
    },
  ],
};

async function mountDrive(
  account: AuthAccountSnapshot,
  respond: (body: unknown) => unknown,
  sent: Array<{ path: string; body: unknown }>,
  connect?: DriveConnect,
): Promise<void> {
  const client = new AccountClient({
    fetch: async (input, init): Promise<Response> => {
      const body: unknown =
        typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      sent.push({ path: String(input), body });
      const answer = respond(body);
      return answer instanceof Response ? answer : Response.json(answer);
    },
  });
  await act(async () =>
    root.render(
      accountPage({
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
          davUrl: "https://brain.test/dav/",
          ...(connect && { connect }),
        },
        initialAccount: account,
        client,
      }),
    ),
  );
}

it("creates a read-only app password and shows its password once", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountDrive(
    { ...driveAccount, appPasswords: [] },
    () => ({
      account: driveAccount,
      appPassword: { username: "dav-k3x9", password: "s3cret-shown-once" },
    }),
    sent,
  );

  const input = document.querySelector<HTMLInputElement>(
    'input[name="app-password-label"]',
  );
  if (!input) throw Error("Missing app password label input");
  input.value = "Laptop";
  await act(async () => {
    input.form?.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });

  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "createAppPassword",
        confirmation: "createAppPassword",
        label: "Laptop",
      },
    },
  ]);
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "App password created.",
  );
  const reveal = document.querySelector("[data-app-password-reveal]");
  expect(reveal?.textContent).toContain("dav-k3x9");
  expect(reveal?.textContent).toContain("s3cret-shown-once");
  expect(reveal?.textContent).toContain("shown only once");

  await press("Done");
  expect(document.querySelector("[data-app-password-reveal]")).toBeNull();
  expect(document.body.textContent).not.toContain("s3cret-shown-once");
  // The password is listed from now on, without its secret.
  expect(document.body.textContent).toContain("dav-k3x9");
});

it("lets a client connect again after its app password could not be created", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountDrive(
    { ...driveAccount, appPasswords: [] },
    () => Response.json({ error: "Try again later" }, { status: 503 }),
    sent,
    { client: "obsidian", state: "ab12cd34ef56" },
  );
  await press("Connect Obsidian");
  expect(document.body.textContent).toContain("Try again later");
  expect(buttonNamed("Connect Obsidian").disabled).toBe(false);
  await press("Connect Obsidian");
  expect(sent).toHaveLength(2);
});

it("revokes an app password only once it is confirmed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountDrive(
    driveAccount,
    () => ({ account: { ...driveAccount, appPasswords: [] } }),
    sent,
  );

  await press("Revoke");
  expect(sent).toEqual([]);
  expect(document.body.textContent).toContain("Revoke this app password?");

  await press("Revoke app password");
  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "revokeAppPassword",
        confirmation: "revokeAppPassword",
        appPasswordId: "k3x9",
      },
    },
  ]);
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "App password revoked.",
  );
  expect(document.body.textContent).toContain("No app passwords yet.");
});

it("creates a read-and-write app password when saving is allowed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountDrive(
    { ...driveAccount, appPasswords: [] },
    () => ({
      account: {
        ...driveAccount,
        appPasswords: driveAccount.appPasswords.map((appPassword) => ({
          ...appPassword,
          access: "write",
        })),
      },
      appPassword: { username: "dav-k3x9", password: "s3cret-shown-once" },
    }),
    sent,
  );

  const input = document.querySelector<HTMLInputElement>(
    'input[name="app-password-label"]',
  );
  const allowSaving = document.querySelector<HTMLElement>(
    '[role="switch"][aria-label="Allow saving changes"]',
  );
  if (!input || !allowSaving) throw Error("Missing app password form");
  expect(allowSaving.getAttribute("aria-checked")).toBe("false");
  input.value = "Desktop";
  await act(async () => {
    allowSaving.click();
  });
  await act(async () => {
    input.form?.dispatchEvent(
      new Event("submit", { bubbles: true, cancelable: true }),
    );
  });

  expect(sent.map((request) => request.body)).toEqual([
    {
      action: "createAppPassword",
      confirmation: "createAppPassword",
      label: "Desktop",
      access: "write",
    },
  ]);
  expect(document.body.textContent).toContain("Read and write");
  // The next password starts read-only again.
  expect(
    document
      .querySelector('[role="switch"][aria-label="Allow saving changes"]')
      ?.getAttribute("aria-checked"),
  ).toBe("false");
});

const macbook: AuthAccountSnapshot = {
  ...snapshot,
  pluginSettings: [],
  passkeys: [
    {
      id: "macbook",
      name: "MacBook passkey",
      credentialBackedUp: true,
      createdAt: 1,
      updatedAt: 1,
    },
  ],
};

function renameInput(): HTMLInputElement | null {
  return document.querySelector<HTMLInputElement>(
    "#account-sign-in input[data-account-passkey-name]",
  );
}

async function keyDown(target: HTMLElement, key: string): Promise<void> {
  await act(async () => {
    target.dispatchEvent(
      new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
    );
  });
}

function renameButton(name: string): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(
    `button[aria-label="Rename ${name}"]`,
  );
  if (!button) throw Error(`Missing Rename ${name} button`);
  return button;
}

it("renames a passkey inline, saving on Enter and returning focus to Rename", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(macbook, sent);

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  expect(document.activeElement).toBe(input);
  expect(input.value).toBe("MacBook passkey");
  expect(input.getAttribute("aria-label")).toBe("Name for MacBook passkey");
  expect(input.maxLength).toBe(60);

  await type(input, "  Work laptop  ");
  await act(async () => {
    input.form?.requestSubmit();
  });

  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "renamePasskey",
        confirmation: "renamePasskey",
        credentialId: "macbook",
        name: "Work laptop",
      },
    },
  ]);
  expect(renameInput()).toBeNull();
  expect(document.querySelector('[role="status"]')?.textContent).toBe(
    "Passkey renamed.",
  );
  expect(document.activeElement).toBe(renameButton("MacBook passkey"));
});

it("cancels a rename on Escape without asking the server", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(macbook, sent);

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  await type(input, "Phone");
  await keyDown(input, "Escape");

  expect(renameInput()).toBeNull();
  expect(sent).toEqual([]);
  expect(document.activeElement).toBe(renameButton("MacBook passkey"));
  expect(
    document.querySelector("#account-sign-in [data-account-row-name]")
      ?.textContent,
  ).toBe("MacBook passkey");
});

it("cancels a rename with Cancel, and cannot save an empty name", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(macbook, sent);

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  await type(input, "   ");
  expect(buttonNamed("Save").disabled).toBe(true);

  await press("Cancel");
  expect(renameInput()).toBeNull();
  expect(sent).toEqual([]);
  expect(document.activeElement).toBe(renameButton("MacBook passkey"));
});

it("keeps the name editor open when the server refuses the rename", async () => {
  const client = new AccountClient({
    fetch: async (): Promise<Response> =>
      Response.json({ error: "Passkey not found" }, { status: 400 }),
  });
  await act(async () =>
    root.render(
      accountPage({
        bootstrap: {
          displayName: "Mira",
          role: "trusted",
          routePath: "/studio/workspaces/studio%3Aaccount",
          studioPath: "/studio",
        },
        initialAccount: macbook,
        client,
      }),
    ),
  );

  await act(async () => renameButton("MacBook passkey").click());
  const input = renameInput();
  if (!input) throw Error("Missing passkey name input");
  await type(input, "Work laptop");
  await act(async () => {
    input.form?.requestSubmit();
  });

  expect(document.querySelector('[role="alert"]')?.textContent).toBe(
    "Passkey not found",
  );
  expect(renameInput()?.value).toBe("Work laptop");
});

it("lists linked brains and starts linking the one whose domain is typed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      linkedBrains: [
        {
          id: "aid_home",
          issuer: "https://home.example",
          host: "home.example",
          label: "mira@home.example",
          linkedAt: 1,
        },
      ],
    },
    sent,
  );
  expect(document.body.textContent).toContain("mira@home.example");

  const input = document.querySelector<HTMLInputElement>(
    "#account-link-brain-domain",
  );
  if (!input) throw Error("Missing domain input");
  await type(input, "work.example");
  await press("Link a brain");

  expect(sent).toEqual([
    {
      path: "/auth/brain-sign-in/start",
      body: {
        mode: "link",
        domain: "work.example",
        returnTo: "/studio/workspaces/studio%3Aaccount",
      },
    },
  ]);
});

describe("removing a linked brain", () => {
  const home = {
    id: "aid_home",
    issuer: "https://home.example",
    host: "home.example",
    label: "mira@home.example",
    linkedAt: 1,
  };

  it("says what ends, and removes it only once that is confirmed", async () => {
    const sent: Array<{ path: string; body: unknown }> = [];
    const passkey = {
      id: "own",
      credentialBackedUp: true,
      createdAt: 1,
      updatedAt: 1,
    };
    await mountAccount(
      { ...snapshot, passkeys: [passkey], linkedBrains: [home] },
      sent,
    );
    const row = [
      ...document.querySelectorAll<HTMLButtonElement>(
        "#account-linked-brains button",
      ),
    ].find((button) => button.textContent === "Remove");
    if (!row) throw Error("Missing Remove");

    await act(async () => row.click());

    for (const ended of [
      "signs you out everywhere",
      "Claude connections",
      "app passwords",
      "Matrix account",
    ]) {
      expect(document.body.textContent).toContain(ended);
    }
    expect(sent).toEqual([]);

    await press("Remove brain");
    expect(sent).toEqual([
      {
        path: "/auth/account/mutations",
        body: {
          action: "removeLinkedBrain",
          confirmation: "removeLinkedBrain",
          linkedBrainId: "aid_home",
        },
      },
    ]);
  });

  it("offers no Remove for the only way in, and says why", async () => {
    await mountAccount({ ...snapshot, passkeys: [], linkedBrains: [home] }, []);

    const buttons = [
      ...document.querySelectorAll(
        "#account-linked-brains button, #account-sign-in [data-account-passkey] button",
      ),
    ].map((button) => button.textContent);
    expect(buttons).toEqual(["Link a brain"]);
    expect(document.body.textContent).toContain(
      "your last way to sign in can't be removed",
    );
  });
});

it("removes a remembered sign-in approval only once it is confirmed", async () => {
  const sent: Array<{ path: string; body: unknown }> = [];
  await mountAccount(
    {
      ...snapshot,
      signInApprovals: [
        {
          clientId: "https://team.example/auth/brain-sign-in/client.json",
          host: "team.example",
          approvedAt: 1,
        },
      ],
    },
    sent,
  );
  expect(document.body.textContent).toContain("team.example");

  await press("Remove");
  expect(document.body.textContent).toContain("Ask again next time?");
  expect(sent).toEqual([]);

  await press("Remove approval");
  expect(sent).toEqual([
    {
      path: "/auth/account/mutations",
      body: {
        action: "forgetSignInApproval",
        confirmation: "forgetSignInApproval",
        clientId: "https://team.example/auth/brain-sign-in/client.json",
      },
    },
  ]);
});
