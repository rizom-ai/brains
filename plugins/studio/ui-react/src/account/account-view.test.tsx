/** @jsxImportSource react */

import { describe, expect, it } from "bun:test";
import { Window } from "happy-dom";
import type { AuthAccountSnapshot } from "@brains/contracts";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountApp, type AccountBootstrap } from "./account-view";

const bootstrap: AccountBootstrap = {
  displayName: "Mira Reyes",
  role: "trusted",
  routePath: "/studio/workspaces/studio%3Aaccount",
  studioPath: "/studio",
};

const account: AuthAccountSnapshot = {
  displayName: "Mira Reyes",
  role: "trusted",
  pluginSettings: [],
  appPasswords: [],
  connectedChannels: [
    {
      type: "email",
      label: "mira@example.com",
      verifiedAt: 1_735_689_600_000,
    },
  ],
  passkeys: [
    {
      id: "credential-1",
      credentialBackedUp: true,
      createdAt: 1_735_689_600_000,
      updatedAt: 1_735_689_600_000,
    },
  ],
  sessions: [
    {
      id: "session-1",
      current: true,
      createdAt: 1_735_689_600,
      expiresAt: 1_738_281_600,
    },
  ],
};

function render(
  snapshot: AuthAccountSnapshot = account,
  overrides: Partial<AccountBootstrap> = {},
): string {
  return renderToStaticMarkup(
    createElement(AccountApp, {
      bootstrap: { ...bootstrap, ...overrides },
      initialAccount: snapshot,
    }),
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

describe("Account surface", () => {
  it("renders self-service identity, credential, and session controls", () => {
    const html = render();

    expect(html).toContain("Mira Reyes");
    expect(html).toContain("trusted");
    expect(html).toContain("Display name");
    expect(html).toContain("Linked identities");
    expect(html).toContain("Passkeys");
    expect(html).toContain("Signed-in sessions");
    expect(html).toContain("mira@example.com");
    expect(html).toContain("mira@example.com");
    expect(html).toContain("Verified:");
    expect(html).toContain('title="2025-01-01T00:00:00.000Z"');
    expect(html).toContain("This session");
    expect(html).toContain("Sign out everywhere");
    expect(html).not.toContain("Members");
    expect(html).not.toContain("Invitations");
    expect(html).not.toContain("Audit");
  });

  it("separates personal profile, security and identities without invented capabilities", () => {
    const window = new Window();
    try {
      window.document.body.innerHTML = render();
      const tabs = [...window.document.querySelectorAll('[role="tab"]')];
      expect(tabs.map((tab) => tab.textContent)).toEqual([
        "Profile",
        "Sign-in & sessions",
        "Linked identities",
      ]);
      expect(
        tabs
          .filter((tab) => tab.getAttribute("aria-selected") === "true")
          .map((tab) => tab.textContent),
      ).toEqual(["Profile"]);
      const panels = [...window.document.querySelectorAll('[role="tabpanel"]')];
      expect(panels).toHaveLength(3);
      expect(
        panels.filter((panel) => !panel.hasAttribute("hidden")),
      ).toHaveLength(1);
      expect(
        panels.find((panel) => !panel.hasAttribute("hidden"))?.textContent,
      ).toContain("Display name");
      expect(render()).toContain("Your account on this brain");
      expect(render()).not.toContain("Applications acting as you");
      expect(render()).not.toContain("Shared integrations");
    } finally {
      window.close();
    }
  });

  it("offers administrators a separate access-management destination", () => {
    expect(render({ ...account, role: "admin" })).toContain(
      'href="/studio/workspaces/admin%3Aadministration"',
    );
    expect(render()).not.toContain(
      'href="/studio/workspaces/admin%3Aadministration"',
    );
  });

  it("renders schema-derived plugin settings without secret values", () => {
    const html = render({
      ...account,
      pluginSettings: [
        {
          id: "mailbox",
          title: "Inbound mailbox",
          description: "Connect a mailbox.",
          configured: true,
          revision: 1,
          fields: [
            {
              name: "host",
              label: "IMAP host",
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
        },
      ],
    });

    expect(html).toContain("Personal settings");
    expect(html).toContain("Settings for your account only");
    expect(html).toContain("Inbound mailbox");
    expect(html).toContain("imap.example.com");
    expect(html).toContain('type="password"');
    expect(html).toContain("Stored — leave blank to keep");
    expect(html).not.toContain("mailbox-secret");
  });

  it("uses the shared Studio head and console detail layout", () => {
    const html = render();

    expect(html).toContain('data-studio-page-head="true"');
    expect(html).not.toContain("<style");
    expect(html).not.toContain("studio-head-access");
    expect(html).not.toContain("Mira Reyes · Trusted");
    expect(html).toMatch(/class="people-detail-name [^"]+">Mira Reyes/);
    expect(html).toContain('data-account-role="trusted"');
    expect(html).toContain(">Trusted</span>");
    expect(html).not.toContain('data-studio-primary-action="true"');
    expect(html).not.toContain("account-hero");
    // Sections keep the existing identity and flat access-row presentation.
    expect(html).toContain("account-identity");
    expect(html).toContain("people-detail-name");
    expect(html).toContain("account-detail-sections");
    expect(html).toContain("account-detail-section");
    expect(html).toContain("account-access-item");
    expect(html).toContain("account-session-actions");
    expect(html).not.toContain("people-facets");
    expect(html).not.toContain('class="card people-detail"');
    expect(html).not.toContain("panel-heading");
    // A single live status region exists at surface level.
    expect(html).toContain('role="status"');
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

  it("does not render a revoke action for the final passkey", () => {
    expect(render()).not.toContain(">Revoke</button>");
  });

  it("renders passkey revocation only when another credential remains", () => {
    const html = render({
      ...account,
      passkeys: [
        ...account.passkeys,
        {
          id: "credential-2",
          credentialBackedUp: false,
          createdAt: 1_735_689_700_000,
          updatedAt: 1_735_689_700_000,
        },
      ],
    });

    expect(html.match(/>Revoke<\/button>/g)).toHaveLength(2);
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
          createdAt: 1_735_689_600,
          expiresAt: 4_102_444_800,
          lastUsedAt: 1_735_776_000,
        },
      ],
    };
    const visiblePanel = (html: string): string =>
      withDocument(
        html,
        (document) =>
          [...document.querySelectorAll('[role="tabpanel"]')].find(
            (panel) => !panel.hasAttribute("hidden"),
          )?.innerHTML ?? "",
      );

    it("adds a Drive tab after AI tools when the brain serves a drive", () => {
      const tabs = withDocument(
        render(account, { davUrl, mcpUrl: "https://becca.rizom.ai/mcp" }),
        (document) =>
          [...document.querySelectorAll('[role="tab"]')].map(
            (tab) => tab.textContent,
          ),
      );

      expect(tabs).toEqual([
        "Profile",
        "Sign-in & sessions",
        "Linked identities",
        "AI tools",
        "Drive",
      ]);
    });

    it("names the drive in the account scope only when the tab is there", () => {
      expect(render(account, { davUrl })).toContain(
        "sign-in security, linked identities and your drive here",
      );
      expect(render()).not.toContain("your drive");
    });

    it("has no Drive tab without a drive address", () => {
      const html = render(withPassword, { initialSection: "drive" });

      expect(html).not.toContain("Drive");
      expect(html).not.toContain("dav-k3x9");
      expect(
        withDocument(html, (document) =>
          [...document.querySelectorAll('[role="tab"]')]
            .filter((tab) => tab.getAttribute("aria-selected") === "true")
            .map((tab) => tab.textContent),
        ),
      ).toEqual(["Profile"]);
    });

    it("opens on Drive from the section link with the address and the steps per client", () => {
      const visible = visiblePanel(
        render(account, { davUrl, initialSection: "drive" }),
      );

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
      const visible = visiblePanel(
        render(account, { davUrl, initialSection: "drive" }),
      );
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

    it("opens on Drive with the Connect card when Obsidian asked to connect", () => {
      const html = render(account, {
        davUrl,
        connect: { client: "obsidian", state: "ab12cd34ef56" },
      });
      const visible = visiblePanel(html);

      expect(visible).toContain("data-drive-connect");
      expect(visible).toContain(">Connect Obsidian</button>");
      expect(visible).toContain(davUrl);
    });

    it("opens on Drive with the Connect card when brain vault asked to connect", () => {
      const html = render(account, {
        davUrl,
        connect: {
          client: "vault",
          state: "ab12cd34ef56",
          callback: "http://127.0.0.1:53817/",
          code: "ABC-234",
        },
      });
      const visible = visiblePanel(html);

      expect(visible).toContain('data-drive-connect="vault"');
      expect(visible).toContain(">Connect brain vault</button>");
    });

    it("shows no Connect card when no client asked", () => {
      const visible = visiblePanel(
        render(account, { davUrl, initialSection: "drive" }),
      );

      expect(visible).not.toContain("data-drive-connect");
    });

    it("says how to use the brain in Obsidian", () => {
      const visible = visiblePanel(
        render(account, { davUrl, initialSection: "drive" }),
      );
      const obsidian = withDocument(
        visible,
        (document) =>
          document.querySelector(".drive-obsidian")?.textContent ?? "",
      );

      expect(obsidian).toContain("Rizom Brain");
      expect(obsidian).toContain("Connect");
      expect(obsidian).toContain("becca.rizom.ai");
    });

    it("lists each app password with its username, access and dates, never a password", () => {
      const visible = visiblePanel(
        render(withPassword, { davUrl, initialSection: "drive" }),
      );

      expect(visible).toContain("Laptop");
      expect(visible).toContain("dav-k3x9");
      expect(visible).toContain("Read-only");
      expect(visible).toContain("Created:");
      expect(visible).toContain("Expires:");
      expect(visible).toContain("Last used:");
      expect(visible).toContain(">Revoke</button>");
      expect(visible).not.toContain("No app passwords yet.");
    });

    it("says when an app password has never been used or has expired", () => {
      const visible = visiblePanel(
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
          { davUrl, initialSection: "drive" },
        ),
      );

      expect(visible).toContain("Never used");
      expect(visible).toContain("Expired:");
    });
  });

  describe("AI tools", () => {
    const mcpUrl = "https://becca.rizom.ai/mcp";

    it("adds an AI tools tab when the brain serves MCP", () => {
      const tabs = withDocument(render(account, { mcpUrl }), (document) =>
        [...document.querySelectorAll('[role="tab"]')].map(
          (tab) => tab.textContent,
        ),
      );

      expect(tabs).toEqual([
        "Profile",
        "Sign-in & sessions",
        "Linked identities",
        "AI tools",
      ]);
    });

    it("names AI tools in the account scope only when the tab is there", () => {
      expect(render(account, { mcpUrl })).toContain(
        "sign-in security, linked identities and AI tools here",
      );
      expect(render()).not.toContain("AI tools here");
    });

    it("names personal settings in the account scope only when they exist", () => {
      expect(render()).not.toContain("personal settings");
      expect(
        render({
          ...account,
          pluginSettings: [
            {
              id: "mailbox",
              title: "Inbound mailbox",
              description: "Connect a mailbox.",
              configured: false,
              revision: 0,
              fields: [],
            },
          ],
        }),
      ).toContain("linked identities and personal settings here");
    });

    it("has no AI tools tab without an MCP address", () => {
      const html = render(account, { initialSection: "ai-tools" });

      expect(html).not.toContain("AI tools");
      expect(
        withDocument(html, (document) =>
          [...document.querySelectorAll('[role="tab"]')]
            .filter((tab) => tab.getAttribute("aria-selected") === "true")
            .map((tab) => tab.textContent),
        ),
      ).toEqual(["Profile"]);
    });

    it("opens on AI tools from the section link with the address, chat apps and a closed developer section", () => {
      const html = render(account, { mcpUrl, initialSection: "ai-tools" });
      const visible = withDocument(
        html,
        (document) =>
          [...document.querySelectorAll('[role="tabpanel"]')].find(
            (panel) => !panel.hasAttribute("hidden"),
          )?.innerHTML ?? "",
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
