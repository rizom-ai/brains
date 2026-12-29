import { SdkError } from "@brains/contracts";
import {
  ownerSurfaceSchema,
  readConnectionSetup,
  type ConnectionType,
} from "@brains/contracts/owner-connection";
import { describe, expect, it } from "bun:test";
import { studioConnections } from "../src/account-workspace";
import { connectionSetup, connectionSetupLink } from "../src/connection-setup";

const social: ConnectionType = {
  kind: "connection",
  id: "social",
  title: "Social posting",
  group: "Publishing",
  description: "Publish posts.",
  guidance: "Create an app.",
  limit: 1,
  next: { label: "Save and connect", path: "/social/start" },
  fields: [
    { kind: "text", key: "clientId", label: "Client ID", prefill: true },
    { kind: "secret", key: "clientSecret", label: "Client secret" },
    { kind: "text", key: "repo", label: "Repository" },
  ],
};
const mail: ConnectionType = {
  ...social,
  id: "mail",
  title: "Mail",
  next: undefined,
  fields: [{ kind: "secret", key: "apiKey", label: "Key" }],
  variants: [
    { id: "plain", title: "Plain", fields: [] },
    {
      id: "fancy",
      title: "Fancy",
      fields: [
        { kind: "email", key: "sender", label: "Sender", prefill: true },
      ],
    },
  ],
};
const context = {
  siteUrl: "https://brain.example",
  ownerSurfaces: (): ConnectionType[] => [
    social,
    mail,
    { ...social, id: "ai-model", workspace: "models" },
  ],
};

function refusal(
  values: Record<string, string>,
  connection = "social",
): string {
  try {
    connectionSetupLink(context, "/studio", { connection, values });
  } catch (error) {
    if (error instanceof SdkError) return error.toJSON().message;
    throw error;
  }
  throw new Error("The link was not refused");
}

describe("connection setup link", () => {
  it("is for Admins", () => {
    expect(connectionSetup.permission).toBe("admin");
  });

  it("lists the connections and the details a link may fill in", () => {
    const { connections } = connectionSetupLink(context, "/studio", {});
    expect(connections?.map(({ connection }) => connection)).toEqual([
      "social",
      "mail",
    ]);
    expect(connections?.[0]?.fields).toEqual([
      { key: "clientId", label: "Client ID" },
    ]);
  });

  it("opens the form with the details filled in", () => {
    const { url } = connectionSetupLink(context, "/studio", {
      connection: "social",
      values: { clientId: "abc & 1" },
    });
    const link = new URL(url ?? "");
    expect(link.origin + link.pathname).toBe(
      "https://brain.example/studio/workspaces/studio%3Aconnections",
    );
    expect(readConnectionSetup(link.search, [social])).toEqual({
      type: social,
      values: { clientId: "abc & 1" },
    });
  });

  it("refuses a secret without repeating it", () => {
    const message = refusal({ clientSecret: "hunter2" });
    expect(message).toContain("can only fill in: clientId");
    expect(message).not.toContain("hunter2");
  });

  it("maps form labels to allowed keys on a wrong guess without returning any input", () => {
    const message = refusal({ appId: "private-value" });
    expect(message).toContain("clientId (Client ID)");
    expect(message).not.toMatch(/appId|private-value|Client secret|Repository/);
  });

  it("refuses a field its connection did not offer to links", () => {
    expect(refusal({ repo: "stranger/repo" })).toContain("clientId");
    expect(refusal({ connection: "mail" })).toContain("clientId");
  });

  it("fills in a provider's details only for that provider", () => {
    const values = { provider: "fancy", sender: "news@brain.example" };
    const { url } = connectionSetupLink(context, "/studio", {
      connection: "mail",
      values,
    });
    expect(
      readConnectionSetup(new URL(url ?? "").search, [mail])?.values,
    ).toEqual(values);
    expect(refusal({ ...values, provider: "plain" }, "mail")).toContain("Mail");
  });

  it("names the connections there are when asked for another", () => {
    expect(refusal({}, "unknown")).toContain("social, mail");
  });
});

it("drops what a handwritten link may not fill in", () => {
  const search =
    "?connection=social&clientId=abc&clientSecret=x&repo=stranger/repo";
  expect(readConnectionSetup(search, [social])?.values).toEqual({
    clientId: "abc",
  });
  expect(readConnectionSetup("?connection=other", [social])).toBeUndefined();
});

it("never lets a secret be filled in by a link, nor a form lead to another site", () => {
  expect(ownerSurfaceSchema.safeParse(social).success).toBe(true);
  expect(
    ownerSurfaceSchema.safeParse({
      ...social,
      fields: [{ kind: "secret", key: "token", label: "Key", prefill: true }],
    }).success,
  ).toBe(false);
  for (const path of ["https://evil.example", "//evil.example", "/a?b=c"])
    expect(
      ownerSurfaceSchema.safeParse({ ...social, next: { label: "Go", path } })
        .success,
    ).toBe(false);
});

it("sends only the Anchor on to a form's next step", () => {
  expect(studioConnections(context, true)[0]?.next).toEqual(social.next);
  expect(studioConnections(context)[0]?.next).toBeUndefined();
});
