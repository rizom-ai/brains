/** @jsxImportSource react */

import { describe, expect, it } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  DriveConnectCard,
  connectPassword,
  handOver,
  obsidianConnectLink,
  parseDriveConnect,
} from "./drive-connect";

const created = {
  id: "k3x9",
  username: "dav-k3x9",
  password: "s3cret pass&word",
  label: "Obsidian",
  access: "write" as const,
  createdAt: 1_735_689_600,
  expiresAt: 4_102_444_800,
};

describe("connecting Obsidian", () => {
  it("takes a Connect request only from Obsidian, with a plain state", () => {
    expect(
      parseDriveConnect("?section=drive&connect=obsidian&state=ab12cd34ef56"),
    ).toEqual({ client: "obsidian", state: "ab12cd34ef56" });
    expect(parseDriveConnect("?section=drive")).toBeUndefined();
    expect(
      parseDriveConnect("?connect=elsewhere&state=ab12cd34ef56"),
    ).toBeUndefined();
    expect(
      parseDriveConnect("?connect=obsidian&state=<script>"),
    ).toBeUndefined();
    expect(parseDriveConnect("?connect=obsidian&state=ab")).toBeUndefined();
  });

  it("hands the app password back to Obsidian with the state it sent", () => {
    const link = new URL(obsidianConnectLink("ab12cd34ef56", created));

    expect(link.protocol).toBe("obsidian:");
    expect(link.host + link.pathname).toBe("rizom-brain");
    expect(link.searchParams.get("state")).toBe("ab12cd34ef56");
    expect(link.searchParams.get("username")).toBe("dav-k3x9");
    expect(link.searchParams.get("password")).toBe("s3cret pass&word");
  });

  it("hands over only the app password Connect created, never one made before", () => {
    const secret = { username: "dav-k3x9", password: "secret" };
    const finder = { username: "dav-old1", password: "older" };
    const listed = [
      { ...created, username: "dav-k3x9" },
      {
        ...created,
        id: "old1",
        username: "dav-old1",
        label: "Finder",
        access: "read" as const,
      },
    ];

    // Chosen with a password made by hand still shown: that one stays here.
    expect(connectPassword(finder, "dav-old1", listed, "Obsidian")).toBeNull();
    expect(connectPassword(secret, "dav-old1", listed, "Obsidian")).toEqual(
      secret,
    );
    expect(connectPassword(secret, null, listed, "Obsidian")).toEqual(secret);
    expect(connectPassword(null, null, listed, "Obsidian")).toBeNull();
    // Only an Obsidian password that may save is Connect's.
    expect(connectPassword(finder, null, listed, "Obsidian")).toBeNull();
    expect(connectPassword(secret, null, [], "Obsidian")).toBeNull();
  });

  it("asks before it creates anything, and says what Connect creates", () => {
    const html = renderToStaticMarkup(
      createElement(DriveConnectCard, {
        connect: { client: "obsidian", state: "ab12cd34ef56" },
        created: null,
        busy: false,
        onConnect: () => undefined,
      }),
    );

    expect(html).toContain("Connect Obsidian");
    expect(html).toContain("may save changes");
    expect(html).toContain(">Connect Obsidian</button>");
    expect(html).not.toContain("obsidian://");
  });

  it("offers to open Obsidian once the app password exists, without showing the password", () => {
    const html = renderToStaticMarkup(
      createElement(DriveConnectCard, {
        connect: { client: "obsidian", state: "ab12cd34ef56" },
        created,
        busy: false,
        onConnect: () => undefined,
      }),
    );

    expect(html).toContain("Open Obsidian");
    expect(html).toContain('href="obsidian://rizom-brain?');
    expect(html).not.toContain(">s3cret");
  });
});

describe("connecting brain vault", () => {
  const callback = "http://127.0.0.1:53817/";

  it("takes a Connect request from brain vault only with a callback on this computer", () => {
    const asked = (address: string): unknown =>
      parseDriveConnect(
        `?connect=vault&state=ab12cd34ef56&code=ABC-234&callback=${encodeURIComponent(address)}`,
      );

    expect(asked(callback)).toEqual({
      client: "vault",
      state: "ab12cd34ef56",
      callback,
      code: "ABC-234",
    });
    // Written another way, still this computer: taken as the address it is.
    expect(asked("http://2130706433:53817/")).toMatchObject({ callback });
    expect(asked("http://127.1:53817/")).toMatchObject({ callback });
    expect(asked("http://127.0.0.1.evil.example:53817/")).toBeUndefined();
    expect(asked("http://localhost.:53817/")).toBeUndefined();
    expect(asked("http://[::ffff:127.0.0.1]:53817/")).toBeUndefined();
    expect(asked("http://127.0.0.1:5000.example:53817/")).toBeUndefined();
    expect(asked("http://localhost:53817/")).toBeDefined();
    expect(asked("http://[::1]:53817/")).toBeDefined();
    expect(asked("http://evil.example:53817/")).toBeUndefined();
    expect(asked("https://127.0.0.1:53817/")).toBeUndefined();
    expect(asked("http://127.0.0.1/")).toBeUndefined();
    expect(asked("http://user:pw@127.0.0.1:53817/")).toBeUndefined();
    expect(asked("http://127.0.0.1:53817/?next=x")).toBeUndefined();
    expect(asked("not an address")).toBeUndefined();
    expect(
      parseDriveConnect("?connect=vault&state=ab12cd34ef56"),
    ).toBeUndefined();
  });

  it("refuses a request from brain vault without its code, or with one that is not brain vault's", () => {
    const withCode = (code: string | undefined): unknown =>
      parseDriveConnect(
        `?connect=vault&state=ab12cd34ef56${code === undefined ? "" : `&code=${code}`}&callback=${encodeURIComponent(callback)}`,
      );

    expect(withCode("ABC-234")).toBeDefined();
    expect(withCode(undefined)).toBeUndefined();
    expect(withCode("")).toBeUndefined();
    expect(withCode("abc-234")).toBeUndefined();
    expect(withCode("ABC234")).toBeUndefined();
    expect(withCode("AB0-234")).toBeUndefined();
    expect(withCode("<b>x</b>")).toBeUndefined();
  });

  it("hands over only an app password named brain vault that may save", () => {
    const secret = { username: "dav-k3x9", password: "secret" };
    const listed = [{ ...created, label: "brain vault" }];

    expect(connectPassword(secret, null, listed, "brain vault")).toEqual(
      secret,
    );
    expect(connectPassword(secret, null, listed, "Obsidian")).toBeNull();
  });

  it("says where brain vault waits, and asks before it creates anything", () => {
    const html = renderToStaticMarkup(
      createElement(DriveConnectCard, {
        connect: {
          client: "vault",
          state: "ab12cd34ef56",
          callback,
          code: "ABC-234",
        },
        created: null,
        busy: false,
        onConnect: () => undefined,
      }),
    );

    expect(html).toContain("Connect brain vault");
    expect(html).toContain("ABC-234");
    expect(html).toContain("port 53817");
    expect(html).toContain("connect only if both match");
    expect(html).toContain("may save changes");
    expect(html).not.toContain("<form");
  });

  it("sends the app password in a form to where brain vault waits, never in an address", () => {
    const html = renderToStaticMarkup(
      createElement(DriveConnectCard, {
        connect: {
          client: "vault",
          state: "ab12cd34ef56",
          callback,
          code: "ABC-234",
        },
        created,
        busy: false,
        onConnect: () => undefined,
      }),
    );

    expect(html).toContain(`<form action="${callback}" method="post">`);
    expect(html).toContain('name="password"');
    expect(html).not.toContain("href=");
  });
});

describe("handing the app password over", () => {
  it("posts it to brain vault in a form, never in an address", () => {
    const submitted: HTMLFormElement[] = [];
    // Caught as it is added to the page: posted only in a browser.
    const append = document.body.append.bind(document.body);
    document.body.append = (...nodes: (Node | string)[]): void => {
      for (const node of nodes) {
        if (node instanceof window.HTMLFormElement) {
          node.submit = (): void => {
            submitted.push(node);
          };
        }
      }
      append(...nodes);
    };
    const callback = "http://127.0.0.1:53817/";

    handOver(
      { client: "vault", state: "ab12cd34ef56", callback, code: "ABC-234" },
      { username: "dav-k3x9", password: "s3cret pass&word" },
    );
    document.body.append = append;

    const [form] = submitted;
    expect(form?.method.toLowerCase()).toBe("post");
    expect(form?.action).toBe(callback);
    const fields = Object.fromEntries(
      [...(form?.querySelectorAll("input") ?? [])].map((field) => [
        field.name,
        field.value,
      ]),
    );
    expect(fields).toEqual({
      state: "ab12cd34ef56",
      username: "dav-k3x9",
      password: "s3cret pass&word",
    });
    expect(window.location.href).not.toContain("s3cret");
  });
});
