/** @jsxImportSource react */

import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import type { AuthAccountSnapshot } from "@brains/contracts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AccountApp, type AccountBootstrap } from "./account-view";
import { studioKeys } from "../queries";

const bootstrap: AccountBootstrap = {
  displayName: "Mira Reyes",
  role: "trusted",
  brandName: "Rover Collective",
  routePath: "/studio/workspaces/studio%3Aaccount",
  studioPath: "/studio",
};

// Noon UTC: the same calendar day in every time zone the page is read in.
const JAN_1 = Date.UTC(2025, 0, 1, 12);
const MAR_3 = Date.UTC(2025, 2, 3, 12);

const account: AuthAccountSnapshot = {
  displayName: "Mira Reyes",
  role: "trusted",
  pluginSettings: [],
  appPasswords: [],
  linkedBrains: [],
  signInApprovals: [],
  connectedChannels: [
    {
      type: "email",
      label: "mira@example.com",
      verifiedAt: JAN_1,
    },
  ],
  passkeys: [
    {
      id: "credential-1",
      credentialBackedUp: true,
      createdAt: JAN_1,
      updatedAt: JAN_1,
    },
  ],
  sessions: [
    {
      id: "session-1",
      current: true,
      createdAt: JAN_1 / 1000,
      expiresAt: MAR_3 / 1000,
    },
  ],
};

const mailbox: AuthAccountSnapshot["pluginSettings"][number] = {
  id: "mailbox",
  title: "Mailbox",
  description:
    "Connect your own mailbox so the brain can read your mail and draft replies for you to send. It never sends anything itself.",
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
    {
      name: "password",
      label: "Password",
      control: "text",
      secret: true,
      required: true,
      set: true,
    },
  ],
};

function render(
  snapshot: AuthAccountSnapshot = account,
  overrides: Partial<AccountBootstrap> = {},
): string {
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(AccountApp, {
        bootstrap: { ...bootstrap, ...overrides },
        initialAccount: snapshot,
      }),
    ),
  );
}

function withDocument<T>(
  html: string,
  read: (document: Window["document"]) => T,
): T {
  const window = new Window();
  try {
    window.document.body.innerHTML = html;
    return read(window.document);
  } finally {
    window.close();
  }
}

/** The page's sections, by their headings, in order. */
function sectionTitles(html: string): string[] {
  return withDocument(html, (document) =>
    [...document.querySelectorAll("section[data-account-section] > h2")].map(
      (heading) => heading.textContent,
    ),
  );
}

/** The in-page index: each link's label and the section it jumps to. */
function indexLinks(
  html: string,
  selector = "[data-account-index]",
): Array<[string, string]> {
  return withDocument(html, (document) =>
    [...document.querySelectorAll(`${selector} a`)].map((link) => [
      link.querySelector("[data-account-label]")?.textContent ?? "",
      link.getAttribute("href") ?? "",
    ]),
  );
}

function sectionText(html: string, id: string): string {
  return withDocument(
    html,
    (document) => document.getElementById(id)?.textContent ?? "",
  );
}

function sectionHtml(html: string, id: string): string {
  return withDocument(
    html,
    (document) => document.getElementById(id)?.innerHTML ?? "",
  );
}

const MATRIX = {
  id: "matrix-server:matrix",
  pluginId: "matrix-server",
  label: "Matrix",
};

/** The Account with Matrix placed on it, its view already loaded. */
function renderWithMatrix(
  snapshot: AuthAccountSnapshot = account,
  overrides: Partial<AccountBootstrap> = {},
): string {
  const queryClient = new QueryClient();
  queryClient.setQueryData(studioKeys.workspace(MATRIX.id, {}), {
    data: {
      view: {
        title: "Matrix",
        description: "@mira:brain.example.com",
        status: { label: "Your brain keeps your keys", tone: "good" },
        blocks: [{ type: "text", text: "Approve your new devices here." }],
      },
    },
  });
  return renderToStaticMarkup(
    createElement(
      QueryClientProvider,
      { client: queryClient },
      createElement(AccountApp, {
        bootstrap: {
          ...bootstrap,
          sections: [MATRIX],
          initialSection: MATRIX.id,
          ...overrides,
        },
        initialAccount: snapshot,
      }),
    ),
  );
}

describe("a workspace placed on the Account", () => {
  it("is a section of its own, listed in the index and opened from it", () => {
    const html = renderWithMatrix();

    expect(indexLinks(html)).toContainEqual([
      "Matrix",
      "?section=matrix-server%3Amatrix",
    ]);
    const section = sectionText(html, "account-workspace-matrix-server-matrix");
    expect(section).toContain("Matrix");
    expect(section).toContain("@mira:brain.example.com");
    expect(section).toContain("Your brain keeps your keys");
    expect(section).toContain("Approve your new devices here.");
  });

  it("is where Connected accounts sends a person to link their Matrix accounts", () => {
    const html = renderWithMatrix(
      {
        ...account,
        connectedChannels: [
          {
            type: "matrix",
            label: "@mira:team.example.com",
            verifiedAt: JAN_1,
          },
        ],
      },
      { initialSection: "identities" },
    );

    expect(sectionHtml(html, "account-identities")).toContain(
      'href="?section=matrix-server%3Amatrix"',
    );
    expect(sectionText(html, "account-identities")).toContain(
      "Link or unlink your Matrix accounts in Matrix.",
    );
  });
});

describe("Account page", () => {
  it("keeps all forms mounted behind the account index", () => {
    const html = render({ ...account, pluginSettings: [mailbox] });

    expect(html).not.toContain('role="tab"');
    expect(html).not.toContain('role="tabpanel"');
    expect(sectionTitles(html)).toEqual([
      "Profile",
      "Appearance",
      "Security",
      "Linked brains",
      "Linked identities",
      "Mailbox",
    ]);
  });

  it("identifies the signed-in person and Brain outside the profile form", () => {
    const html = render({ ...account, pluginSettings: [mailbox] });

    expect(html).toContain("<h1");
    expect(html).toContain("Your account");
    expect(html).toContain("Trusted · Rover Collective");
    expect(html).not.toContain("data-account-jump");
    expect(html).not.toContain("data-account-pills");
    expect(html).not.toContain("not shared services");
    expect(html).not.toContain("not services configured");
    expect(html).not.toContain("do not configure shared services");
    expect(html).not.toContain("Your account on this brain");
  });

  it("groups connections under one destination and respects a settings deep link", () => {
    const html = render({ ...account, pluginSettings: [mailbox] });

    expect(indexLinks(html)).toEqual([
      ["Profile", "?section=profile"],
      ["Appearance", "?section=appearance"],
      ["Security", "?section=security"],
      ["Connected accounts", "?section=identities"],
    ]);
    expect(html).toContain("Email · Mailbox");
    expect(html).toContain("Passkeys, sessions, brains");
    expect(render({ ...account, connectedChannels: [] })).toContain(
      "None linked yet",
    );
    const linked = render(
      { ...account, pluginSettings: [mailbox] },
      { initialSection: "settings" },
    );
    withDocument(linked, (doc) => {
      expect(
        doc.querySelector(
          "[data-account-index] [aria-current] [data-account-label]",
        )?.textContent,
      ).toBe("Connected accounts");
      expect(
        doc.querySelector("#account-settings-mailbox")?.closest("[hidden]"),
      ).toBeNull();
      expect(
        doc.querySelector("#account-sign-in")?.closest("[hidden]"),
      ).not.toBeNull();
    });
  });

  it("marks the first section as the one in view before anything scrolls", () => {
    const current = withDocument(render(), (document) =>
      [
        ...document.querySelectorAll(
          '[data-account-index] [aria-current="true"] [data-account-label]',
        ),
      ].map((link) => link.textContent),
    );
    expect(current).toEqual(["Profile"]);
  });

  describe("Profile", () => {
    it("keeps the account identity visible alongside security and profile settings", () => {
      const html = render(account, { initialSection: "security" });
      const profile = sectionHtml(html, "account-profile");
      withDocument(html, (doc) => {
        const identity = doc.querySelector(".account-identity");
        expect(identity?.closest("[hidden]")).toBeNull();
        expect(identity?.querySelector(".account-avatar")?.textContent).toBe(
          "MR",
        );
        expect(
          identity?.querySelector(".people-detail-name")?.textContent,
        ).toBe("Mira Reyes");
        expect(
          identity?.querySelector('[data-account-role="trusted"]')?.textContent,
        ).toBe("Trusted · Rover Collective");
      });
      expect(profile).toContain("Your name");
      expect(profile).toContain('id="display-name"');
    });

    it("keeps Save name outlined until the name differs from the saved one", () => {
      const save = withDocument(render(), (document) =>
        [...document.querySelectorAll("button")].find(
          (button) => button.textContent === "Save name",
        ),
      );
      expect(save?.getAttribute("data-variant")).toBe("outline");
    });

    it("says who changes roles, linking People only for an admin", () => {
      const peopleHref =
        'href="/studio/workspaces/admin%3Aadministration?tab=people"';
      const admin = render({ ...account, role: "admin" });

      expect(sectionText(admin, "account-profile")).toContain(
        "Your role sets what you can do here. Admins change roles in People.",
      );
      expect(admin).toContain(peopleHref);
      expect(admin).toContain("Open People →");
      expect(render()).not.toContain(peopleHref);
      expect(render()).not.toContain("Open People");
    });

    it("locks a profile-managed Anchor display name to the Studio", () => {
      const html = render({
        ...account,
        profileEntityId: "anchor-profile/anchor-profile",
      });

      expect(html).toContain("Managed by the Anchor profile");
      expect(html).toContain("Edit Anchor Profile");
      expect(html).toContain(
        'href="/studio/entities/anchor-profile/anchor-profile"',
      );
      expect(html).not.toContain("Save name");
      expect(html).not.toContain('id="display-name"');
    });
  });

  describe("Sign-in", () => {
    const twoPasskeys: AuthAccountSnapshot = {
      ...account,
      passkeys: [
        ...account.passkeys,
        {
          id: "credential-2",
          credentialBackedUp: false,
          createdAt: MAR_3,
          updatedAt: MAR_3,
        },
      ],
      sessions: [
        ...account.sessions,
        {
          id: "session-2",
          current: false,
          createdAt: MAR_3 / 1000,
          expiresAt: MAR_3 / 1000 + 86_400,
        },
      ],
    };

    it("dates passkeys in plain words, with no time or zone", () => {
      const signIn = sectionText(render(twoPasskeys), "account-sign-in");

      expect(signIn).toContain("Added 1 Jan 2025");
      expect(signIn).toContain("Added 3 Mar 2025");
      expect(signIn).not.toContain("UTC");
      expect(signIn).not.toContain("2025-01-01");
      expect(signIn).not.toContain(":00");
    });

    it("says the last passkey stays, and offers no Remove for it", () => {
      const html = render();

      expect(sectionText(html, "account-sign-in")).toContain(
        "Keep at least one passkey: the last one can't be removed.",
      );
      expect(html).not.toContain("protected from revocation");
      expect(html).not.toContain(">Remove</button>");
      expect(html).toContain(">Add a passkey</button>");
    });

    it("offers Remove on every passkey while another remains", () => {
      expect(render(twoPasskeys).match(/>Remove<\/button>/g)).toHaveLength(2);
    });

    it("names a passkey as its owner did, or by its kind until then, with Rename beside the name", () => {
      const named: AuthAccountSnapshot = {
        ...twoPasskeys,
        passkeys: twoPasskeys.passkeys.map((passkey, index) =>
          index === 0 ? { ...passkey, name: "MacBook passkey" } : passkey,
        ),
      };
      const html = render(named);
      const rows = withDocument(html, (document) =>
        [
          ...document.querySelectorAll(
            "#account-sign-in [data-account-passkey]",
          ),
        ].map((row) => ({
          name: row.querySelector("[data-account-row-name]")?.textContent,
          rename: row
            .querySelector("button[data-variant='link']")
            ?.getAttribute("aria-label"),
        })),
      );

      expect(rows).toEqual([
        { name: "MacBook passkey", rename: "Rename MacBook passkey" },
        { name: "Device passkey", rename: "Rename Device passkey" },
      ]);
    });

    it("offers Rename on the last passkey too", () => {
      expect(render()).toContain('aria-label="Rename Synced passkey"');
    });

    it("marks this browser as where you are, and ends only the others", () => {
      const html = render(twoPasskeys);
      const rows = withDocument(html, (document) =>
        [...document.querySelectorAll("[data-account-session]")].map((row) => ({
          name: row.querySelector("[data-account-row-name]")?.textContent,
          detail: row.querySelector("small")?.textContent,
          end: [...row.querySelectorAll("button")].some(
            (button) => button.textContent === "End",
          ),
          here: row.textContent.includes("You're here"),
        })),
      );

      expect(rows).toEqual([
        {
          name: "This browser",
          detail: "Signed in 1 Jan 2025",
          end: false,
          here: true,
        },
        {
          name: "Browser session",
          detail: "Signed in 3 Mar 2025",
          end: true,
          here: false,
        },
      ]);
      expect(html).toContain(">End other sessions</button>");
      expect(html).toContain(">Sign out everywhere</button>");
      expect(html).not.toContain("Access changes require an Admin.");
    });
  });

  describe("Linked identities", () => {
    it("names each channel plainly with its address and when it was verified", () => {
      const html = render({
        ...account,
        connectedChannels: [
          ...account.connectedChannels,
          { type: "discord", label: "@mira", verifiedAt: MAR_3 },
          { type: "carrier-pigeon", label: "loft 4", verifiedAt: MAR_3 },
        ],
      });
      const rows = withDocument(html, (document) =>
        [
          ...document.querySelectorAll(
            "#account-identities [data-account-row]",
          ),
        ].map((row) => [
          row.querySelector("[data-account-row-name]")?.textContent,
          row.querySelector("small")?.textContent,
        ]),
      );

      expect(rows).toEqual([
        ["Email", "mira@example.com · verified 1 Jan 2025"],
        ["Discord", "@mira · verified 3 Mar 2025"],
        ["Carrier-pigeon", "loft 4 · verified 3 Mar 2025"],
      ]);
    });

    it("is read-only and says who links them", () => {
      const html = render();

      expect(sectionText(html, "account-identities")).toContain(
        "An admin links or unlinks these. Ask one if something is missing or wrong.",
      );
      expect(sectionHtml(html, "account-identities")).not.toContain("<button");
    });
  });

  describe("plugin settings", () => {
    it("give each form its own section, explained by its plugin, without secret values", () => {
      const html = render({ ...account, pluginSettings: [mailbox] });
      const section = sectionHtml(html, "account-settings-mailbox");

      expect(section).toContain(
        "Connect your own mailbox so the brain can read your mail and draft replies for you to send. It never sends anything itself.",
      );
      expect(section).toContain("Mail server (IMAP)");
      expect(section).toContain("imap.example.com");
      expect(section).toContain('type="password"');
      expect(section).toContain('placeholder="Saved — leave empty to keep"');
      expect(section).not.toContain("mailbox-secret");
    });

    it("keep Save outlined until something changes, and Disconnect apart from it", () => {
      const html = render({ ...account, pluginSettings: [mailbox] });
      const buttons = withDocument(html, (document) =>
        [...document.querySelectorAll("#account-settings-mailbox button")].map(
          (button) => [button.textContent, button.getAttribute("data-variant")],
        ),
      );

      expect(buttons).toEqual([
        ["Save mailbox", "outline"],
        ["Disconnect mailbox", "link"],
      ]);
    });

    it("offer no Disconnect before anything is saved", () => {
      const html = render({
        ...account,
        pluginSettings: [{ ...mailbox, configured: false, revision: null }],
      });

      expect(html).not.toContain("Disconnect");
    });
  });

  it("keeps a single live status region for the whole page", () => {
    const html = render();

    expect(html).toContain('data-studio-page-head="true"');
    expect(html).not.toContain("<style");
    expect(html.match(/role="status"/g)).toHaveLength(1);
  });

  describe("session rows", () => {
    const sessionRows = (snapshot: AuthAccountSnapshot): string[] =>
      withDocument(render(snapshot), (document) => {
        const heading = [...document.querySelectorAll("h3")].find(
          (element) => element.textContent === "Sessions",
        );
        return [
          ...(heading
            ?.closest(".account-subsection")
            ?.querySelectorAll("[data-account-row]") ?? []),
        ].map((item) => item.textContent);
      });
    const current = {
      id: "session-1",
      current: true,
      createdAt: 1_735_689_600,
      expiresAt: 1_738_281_600,
    };
    const other = {
      id: "session-2",
      current: false,
      createdAt: 1_735_776_000,
      expiresAt: 1_738_368_000,
    };

    it("names another session by its device and keeps the current one's name", () => {
      const rows = sessionRows({
        ...account,
        sessions: [
          { ...current, device: "Firefox on macOS" },
          { ...other, device: "Chrome on Android" },
        ],
      });

      expect(rows).toHaveLength(2);
      expect(rows[0]).toStartWith("This browser");
      expect(rows[0]).toContain("Firefox on macOS · signed in 1 Jan 2025");
      expect(rows[1]).toStartWith("Chrome on Android");
      expect(rows[1]).not.toContain("Browser session");
    });

    it("shows a revocable notification device without claiming it is signed in", () => {
      const rows = sessionRows({
        ...account,
        sessions: [
          current,
          { ...other, device: "Chrome on Android", notificationsOnly: true },
        ],
      });
      expect(rows[1]).toContain("Chrome on Android");
      expect(rows[1]).toContain("Notifications only · signed out");
      expect(rows[1]).toContain("End");
    });

    it("keeps today's wording for sessions without a device", () => {
      const rows = sessionRows({ ...account, sessions: [current, other] });

      expect(rows[0]).toStartWith("This browser");
      expect(rows[0]).toContain("Signed in 1 Jan 2025");
      expect(rows[0]).not.toContain(" on ");
      expect(rows[1]).toStartWith("Browser session");
    });
  });

  describe("Drive", () => {
    const davUrl = "https://becca.rizom.ai/dav/";
    const withPassword: AuthAccountSnapshot = {
      ...account,
      appPasswords: [
        {
          id: "k3x9",
          username: "dav-k3x9",
          label: "Laptop",
          access: "read",
          createdAt: JAN_1 / 1000,
          expiresAt: Date.UTC(2100, 0, 1, 12) / 1000,
          lastUsedAt: MAR_3 / 1000,
        },
      ],
    };
    const drive = (html: string): string => sectionHtml(html, "account-drive");

    it("groups Drive and AI tools under Apps & devices and opens each direct link", () => {
      const html = render(account, {
        davUrl,
        mcpUrl: "https://becca.rizom.ai/mcp",
      });

      expect(sectionTitles(html)).toEqual([
        "Profile",
        "Appearance",
        "Security",
        "Linked brains",
        "Linked identities",
        "AI tools",
        "Drive",
      ]);
      expect(indexLinks(html).at(-1)).toEqual([
        "Apps & devices",
        "?section=apps",
      ]);
      for (const initialSection of ["drive", "ai-tools"]) {
        withDocument(
          render(account, {
            davUrl,
            mcpUrl: "https://becca.rizom.ai/mcp",
            initialSection,
          }),
          (doc) => {
            expect(
              doc
                .querySelector('[aria-current="true"]')
                ?.getAttribute("aria-controls"),
            ).toBe("account-apps");
            expect(
              doc
                .getElementById(`account-${initialSection}`)
                ?.closest("[hidden]"),
            ).toBeNull();
          },
        );
      }
    });

    it("has no Drive section without a drive address", () => {
      const html = render(withPassword, { initialSection: "drive" });

      expect(html).not.toContain("Drive");
      expect(html).not.toContain("dav-k3x9");
    });

    it("shows the address and the steps per client", () => {
      const visible = drive(render(account, { davUrl }));

      expect(visible).toContain(davUrl);
      expect(visible).toContain("GNOME Files");
      expect(visible).toContain("davs://becca.rizom.ai/dav/");
      expect(visible).toContain("rclone");
      expect(visible).toContain(
        "rclone config create becca-rizom-ai webdav url=https://becca.rizom.ai/dav/ vendor=other user=YOUR_USERNAME",
      );
      expect(visible).toContain("No app passwords yet.");
      expect(visible).toContain("New app password");
    });

    it("leads with macOS and Windows, then GNOME Files, and keeps the command line closed", () => {
      const visible = drive(render(account, { davUrl }));
      const cards = withDocument(visible, (document) =>
        [...document.querySelectorAll(".drive-clients > article h4")].map(
          (heading) => heading.textContent,
        ),
      );
      expect(cards).toEqual(["macOS", "Windows", "GNOME Files"]);

      expect(visible).toContain("Connect to Server");
      expect(visible).toContain("Map network drive");
      // Finder and Explorer take the address as it is shown.
      expect(visible.split(davUrl).length - 1).toBeGreaterThanOrEqual(3);

      const commandLine = withDocument(visible, (document) => {
        const details = document.querySelector("details.drive-command-line");
        return {
          open: details?.hasAttribute("open"),
          summary: details?.querySelector("summary")?.textContent,
          cards: [...(details?.querySelectorAll("article h4") ?? [])].map(
            (heading) => heading.textContent,
          ),
        };
      });
      expect(commandLine.open).toBe(false);
      expect(commandLine.summary).toContain("Command line");
      expect(commandLine.summary).toContain("rclone");
      expect(commandLine.cards).toEqual(["rclone"]);
    });

    it("shows the Connect card when Obsidian asked to connect", () => {
      const visible = drive(
        render(account, {
          davUrl,
          connect: { client: "obsidian", state: "ab12cd34ef56" },
        }),
      );

      expect(visible).toContain("data-drive-connect");
      expect(visible).toContain(">Connect Obsidian</button>");
      expect(visible).toContain(davUrl);
    });

    it("shows the Connect card when brain vault asked to connect", () => {
      const visible = drive(
        render(account, {
          davUrl,
          connect: {
            client: "vault",
            state: "ab12cd34ef56",
            callback: "http://127.0.0.1:53817/",
            code: "ABC-234",
          },
        }),
      );

      expect(visible).toContain('data-drive-connect="vault"');
      expect(visible).toContain(">Connect brain vault</button>");
    });

    it("shows no Connect card when no client asked", () => {
      expect(drive(render(account, { davUrl }))).not.toContain(
        "data-drive-connect",
      );
    });

    it("says how to use the brain in Obsidian", () => {
      const obsidian = withDocument(
        drive(render(account, { davUrl })),
        (document) =>
          document.querySelector(".drive-obsidian")?.textContent ?? "",
      );

      expect(obsidian).toContain("Rizom Brain");
      expect(obsidian).toContain("Connect");
      expect(obsidian).toContain("becca.rizom.ai");
    });

    it("lists each app password with its username, access and dates, never a password", () => {
      const visible = withDocument(
        drive(render(withPassword, { davUrl })),
        (document) => document.body.textContent,
      );

      expect(visible).toContain("Laptop");
      expect(visible).toContain("dav-k3x9");
      expect(visible).toContain("Read-only");
      expect(visible).toContain("Created 1 Jan 2025");
      expect(visible).toContain("Expires 1 Jan 2100");
      expect(visible).toContain("Last used 3 Mar 2025");
      expect(drive(render(withPassword, { davUrl }))).toContain(
        ">Revoke</button>",
      );
      expect(visible).not.toContain("No app passwords yet.");
    });

    it("says when an app password has never been used or has expired", () => {
      const visible = drive(
        render(
          {
            ...account,
            appPasswords: [
              {
                id: "old",
                username: "dav-old",
                label: "Old laptop",
                access: "read",
                createdAt: 1_600_000_000,
                expiresAt: 1_631_536_000,
              },
            ],
          },
          { davUrl },
        ),
      );

      expect(visible).toContain("Never used");
      expect(visible).toContain("Expired ");
    });
  });

  describe("AI tools", () => {
    const mcpUrl = "https://becca.rizom.ai/mcp";

    it("adds an AI tools section when the brain serves MCP", () => {
      expect(sectionTitles(render(account, { mcpUrl }))).toEqual([
        "Profile",
        "Appearance",
        "Security",
        "Linked brains",
        "Linked identities",
        "AI tools",
      ]);
    });

    it("has no AI tools section without an MCP address", () => {
      const html = render(account, { initialSection: "ai-tools" });

      expect(html).not.toContain("AI tools");
    });

    it("shows the address, chat apps and a closed developer section", () => {
      const visible = sectionHtml(
        render(account, { mcpUrl }),
        "account-ai-tools",
      );

      expect(visible).toContain(mcpUrl);
      expect(visible).toContain("Claude");
      expect(visible).toContain("ChatGPT");
      expect(visible).toContain("Developer tools and other clients");
      expect(visible).toContain(
        "Claude Code, Cursor, VS Code and any other MCP client",
      );
      expect(visible).toMatch(/<details(?![^>]*\bopen\b)[^>]*>/);
      expect(visible).toContain(
        "claude mcp add --transport http becca-rizom-ai https://becca.rizom.ai/mcp",
      );
    });
  });
});
