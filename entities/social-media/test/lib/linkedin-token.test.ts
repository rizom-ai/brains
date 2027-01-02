import { describe, expect, it } from "bun:test";
import {
  linkedInPublishingTokenContract,
  publishRefusalReason,
  type BusResult,
  type LinkedInPublishingToken,
} from "@brains/contracts";
import { linkedInConnectionToken } from "../../src/lib/linkedin-token";

/** Messaging whose publishing connection answers as given, or is absent. */
function answering(answer: LinkedInPublishingToken | "unavailable"): {
  request: (contract: unknown) => Promise<BusResult<LinkedInPublishingToken>>;
  asked: unknown[];
} {
  const asked: unknown[] = [];
  return {
    asked,
    request: async (contract): Promise<BusResult<LinkedInPublishingToken>> => {
      asked.push(contract);
      return answer === "unavailable"
        ? { status: "unavailable" }
        : { status: "answered", data: answer };
    },
  };
}

/** Why it was refused, as the person who published reads it. */
async function failure(
  token: () => Promise<unknown>,
): Promise<string | undefined> {
  return token().then(() => "resolved", publishRefusalReason);
}

describe("the LinkedIn token at publish time", () => {
  it("is the Anchor's connected token, asked of the publishing connection", async () => {
    const messaging = answering({
      status: "connected",
      accessToken: "member-token",
    });

    expect(await linkedInConnectionToken(messaging)()).toEqual({
      accessToken: "member-token",
      organizationId: undefined,
    });
    expect(messaging.asked).toEqual([linkedInPublishingTokenContract]);
  });

  it("carries the organization the connection posts as", async () => {
    const messaging = answering({
      status: "connected",
      accessToken: "member-token",
      organizationId: "12345",
    });

    expect(await linkedInConnectionToken(messaging)()).toEqual({
      accessToken: "member-token",
      organizationId: "12345",
    });
  });

  it("refuses with how to connect when LinkedIn is not connected", async () => {
    expect(
      await failure(
        linkedInConnectionToken(answering({ status: "not-connected" })),
      ),
    ).toBe(
      "LinkedIn is not connected: connect it in Studio, under Settings → Connections → LinkedIn",
    );
  });

  it("refuses with how to reconnect when the connection expired", async () => {
    expect(
      await failure(linkedInConnectionToken(answering({ status: "expired" }))),
    ).toBe(
      "LinkedIn connection expired: reconnect in Studio, under Settings → Connections → LinkedIn",
    );
  });

  it("refuses when the brain has no LinkedIn publishing connection", async () => {
    expect(
      await failure(linkedInConnectionToken(answering("unavailable"))),
    ).toBe(
      "LinkedIn is not connected: add linkedin-publishing with the brain's LinkedIn app",
    );
  });
});
