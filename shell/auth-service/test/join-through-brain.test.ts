import { afterEach, describe, expect, it } from "bun:test";
import type { ChannelDeliveryProvider } from "@brains/plugins";
import type { AuthService } from "../src";
import {
  A,
  account,
  B,
  Browser,
  closeBrains,
  linkA,
  roundTrip,
  startAnswerSchema,
  twoBrains,
  type Brains,
} from "./fixtures/two-brains";

afterEach(closeBrains);

interface Invited {
  userId: string;
  invitationId: string;
  setupToken: string;
}
const mail: ChannelDeliveryProvider = {
  channelType: "email",
  isAvailable: async () => true,
  send: async () => ({ status: "sent" }),
};
/** B's invitations are sent as soon as they are made. */
const brainsWithMail = (): Promise<Brains> =>
  twoBrains({
    b: {
      getInvitationDeliveryProvider: (
        type,
      ): ChannelDeliveryProvider | undefined =>
        type === "email" ? mail : undefined,
    },
  });
let invitations = 0;
/** Someone invited to B by an admin there, holding the link. */
async function invite({ b, personOnB }: Brains): Promise<Invited> {
  invitations += 1;
  const { invitation, registration } = await b.createInvitation(
    {
      idempotencyKey: `join-through-brain-${invitations}`,
      displayName: "Mara Quist",
      role: "trusted",
      delivery: { type: "email", subject: `mara${invitations}@example.com` },
    },
    { actorUserId: personOnB },
  );
  const link = new URL(registration?.setupUrl ?? "");
  return {
    userId: invitation.userId,
    invitationId: invitation.id,
    setupToken: link.searchParams.get("token") ?? "",
  };
}
const cancel = async (
  { b, personOnB }: Brains,
  { invitationId }: Invited,
): Promise<void> =>
  void (await b.cancelInvitation(invitationId, { actorUserId: personOnB }));
const linkedOn = async (brain: AuthService, id: string): Promise<unknown[]> =>
  (await brain.listUserIdentities(id)).filter(({ type }) => type === "oauth");
/** Their browser: signed in to A, a stranger to B. */
async function visitor({ a, network, personOnA }: Brains): Promise<Browser> {
  const browser = new Browser(network);
  browser.setCookie(A, (await a.createAuthSession(personOnA)).cookie);
  return browser;
}
const join = (
  browser: Browser,
  { setupToken }: Pick<Invited, "setupToken">,
  domain = "a.example",
): ReturnType<typeof roundTrip> =>
  roundTrip(browser, { mode: "join", domain, setupToken });
const setupPage = (browser: Browser, token: string): Promise<Response> =>
  browser.request(`${B}/setup?token=${token}`);
const statusOf = async (brain: AuthService, id: string): Promise<unknown> =>
  (await brain.listUsers()).find(({ userId }) => userId === id)?.status;
const failures = async (brain: AuthService): Promise<unknown[]> =>
  (await brain.listAuditEvents())
    .filter(({ action }) => action === "auth.brain_sign_in.failed")
    .map(({ metadata }) => metadata?.["reason"]);

describe("coming in with an invitation, through one's own brain", () => {
  it("makes them active and signed in, with that brain as their way in", async () => {
    const brains = await brainsWithMail();
    const invited = await invite(brains);
    const browser = await visitor(brains);
    const page = await (await setupPage(browser, invited.setupToken)).text();
    expect(page).toContain("Use your brain");

    const { callback, askedOnA } = await join(browser, invited);

    expect(askedOnA).toBe(true);
    expect(callback?.status).toBe(302);
    expect(callback?.headers.get("location")).toBe("/");
    expect(await statusOf(brains.b, invited.userId)).toBe("active");
    const onB = await account(browser, B);
    expect(onB).toMatchObject({
      displayName: "Mara Quist",
      linkedBrains: [{ issuer: A, host: "a.example" }],
    });

    // And again tomorrow, from another browser.
    const later = await visitor(brains);
    const signIn = { mode: "sign-in", domain: "a.example" } as const;
    expect((await roundTrip(later, signIn)).callback?.status).toBe(302);
    expect((await account(later, B)).displayName).toBe("Mara Quist");
  });

  it("works once, and not with an invitation that is gone", async () => {
    const brains = await brainsWithMail();
    const invited = await invite(brains);
    await join(await visitor(brains), invited);
    const fetched = brains.network.fetched.length;
    for (const setupToken of [invited.setupToken, "setup_unknown"]) {
      const { start } = await join(await visitor(brains), { setupToken });
      expect(start.status).toBe(400);
      expect(await start.json()).toMatchObject({ error: "invalid_invitation" });
    }
    const cancelled = await invite(brains);
    await cancel(brains, cancelled);
    expect((await join(await visitor(brains), cancelled)).start.status).toBe(
      400,
    );
    // Before that brain is asked anything.
    expect(brains.network.fetched).toHaveLength(fetched);
  });

  it("refuses an account that is someone else's here, and keeps the invitation", async () => {
    const brains = await brainsWithMail();
    await linkA(brains);
    const invited = await invite(brains);
    const browser = await visitor(brains);

    const { callback } = await join(browser, invited);

    expect(callback?.status).toBe(400);
    const page = (await callback?.text()) ?? "";
    expect(page).toContain("already belongs to someone else here");
    expect(page).toContain(`href="/setup?token=${invited.setupToken}"`);
    expect(await statusOf(brains.b, invited.userId)).toBe("invited");
    expect(await linkedOn(brains.b, invited.userId)).toEqual([]);
    expect((await setupPage(browser, invited.setupToken)).status).toBe(200);
    expect(await failures(brains.b)).toContain("already_linked");
  });

  it("looks at the invitation again when they come back", async () => {
    const brains = await brainsWithMail();
    const invited = await invite(brains);
    brains.network.intercept = async (request, answer): Promise<Response> => {
      // Cancelled while they were away.
      if (new URL(request.url).pathname === "/token")
        await cancel(brains, invited);
      return answer();
    };
    const { callback } = await join(await visitor(brains), invited);
    expect(callback?.status).toBe(400);
    expect(callback?.headers.getSetCookie().join()).not.toContain("sess_");
    expect(await linkedOn(brains.b, invited.userId)).toEqual([]);
  });

  it("is not for whoever is signed in here as someone else", async () => {
    const brains = await brainsWithMail();
    const { start } = await join(brains.browser, await invite(brains));
    expect(await start.json()).toMatchObject({
      error: "invalid_invitation",
      error_description: expect.stringContaining("Sign out"),
    });
  });

  it("never shows the invitation to whoever has only the address of the way back", async () => {
    const brains = await brainsWithMail();
    const invited = await invite(brains);
    const browser = await visitor(brains);
    const start = await browser.request(`${B}/auth/brain-sign-in/start`, {
      method: "POST",
      headers: { origin: B, "content-type": "application/json" },
      body: JSON.stringify({
        mode: "join",
        domain: "a.example",
        setupToken: invited.setupToken,
      }),
    });
    const { location } = startAnswerSchema.parse(await start.json());
    const state = new URL(location).searchParams.get("state") ?? "";
    // What A knows: it was sent the state, and not the cookie.
    const stranger = new Browser(brains.network);
    for (const more of ["", "&code=stolen", "&error=access_denied"]) {
      const answer = await stranger.request(
        `${B}/auth/brain-sign-in/callback?state=${state}${more}`,
      );
      expect(answer.status).toBe(400);
      expect(await answer.text()).not.toContain(invited.setupToken);
    }
    // Nor does it spoil the way back for the person themselves.
    const declined = await browser.request(
      `${B}/auth/brain-sign-in/callback?state=${state}&error=access_denied`,
    );
    expect(await declined.text()).toContain(
      `href="/setup?token=${invited.setupToken}"`,
    );
  });

  it("does not send them back to an invitation that is gone", async () => {
    const brains = await brainsWithMail();
    const invited = await invite(brains);
    brains.network.intercept = async (request, answer): Promise<Response> => {
      if (new URL(request.url).pathname === "/token")
        await cancel(brains, invited);
      return answer();
    };
    const { callback } = await join(await visitor(brains), invited);
    const page = (await callback?.text()) ?? "";
    expect(page).toContain("no longer active");
    expect(page).not.toContain("/setup?token=");
  });

  it("says when their brain is away that a passkey does as well", async () => {
    const brains = await brainsWithMail();
    const invited = await invite(brains);
    const browser = await visitor(brains);
    const { start } = await join(browser, invited, "gone.example");
    expect(await start.json()).toMatchObject({
      error_description:
        "gone.example could not be reached. Create a passkey here instead.",
    });
    expect((await setupPage(browser, invited.setupToken)).status).toBe(200);
  });
});
