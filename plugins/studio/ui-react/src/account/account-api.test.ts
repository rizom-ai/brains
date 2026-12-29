import { describe, expect, it } from "bun:test";
import { AccountClient } from "./account-api";

describe("AccountClient writes", () => {
  it("send every body as JSON, on the account's own credentials", async () => {
    const sent: Array<{
      path: string;
      method: string | undefined;
      type: string | null;
      credentials: RequestCredentials | undefined;
      body: unknown;
    }> = [];
    const client = new AccountClient({
      fetch: async (input, init): Promise<Response> => {
        sent.push({
          path: String(input),
          method: init?.method,
          type: new Headers(init?.headers).get("content-type"),
          credentials: init?.credentials,
          body: init?.body,
        });
        // Refuse each write: only the requests matter, and the passkey
        // ceremony must stop before the browser is asked for a credential.
        return Response.json({ error: "unavailable" }, { status: 503 });
      },
    });
    const writes: Array<() => Promise<unknown>> = [
      (): Promise<unknown> =>
        client.mutatePluginSettings({ action: "delete", definitionId: "d" }),
      (): Promise<unknown> =>
        client.mutateAccount({
          action: "updateDisplayName",
          confirmation: "updateDisplayName",
          displayName: "Ada",
        }),
      (): Promise<unknown> => client.registerPasskey(),
    ];
    await Promise.all(writes.map((write) => write().catch(() => undefined)));
    expect(sent).toEqual([
      {
        path: "/auth/account/plugin-settings",
        method: "POST",
        type: "application/json",
        credentials: "same-origin",
        body: '{"action":"delete","definitionId":"d"}',
      },
      {
        path: "/auth/account/mutations",
        method: "POST",
        type: "application/json",
        credentials: "same-origin",
        body: '{"action":"updateDisplayName","confirmation":"updateDisplayName","displayName":"Ada"}',
      },
      {
        path: "/auth/account/passkeys/options",
        method: "POST",
        type: "application/json",
        credentials: "same-origin",
        body: "{}",
      },
    ]);
  });
});
