import { BRAIN_BOT_LOCALPART } from "@brains/contracts";
import { RetryAfterError, type RetryScope } from "@brains/utils/retry-backoff";
import { z } from "@brains/utils/zod";
import type { MatrixFetch } from "./bot-account";
import type { PersonSession } from "./person-sign-in";

const rateLimitSchema = z.object({ retry_after_ms: z.number() });
const loginSchema = z.object({
  user_id: z.string().min(1),
  access_token: z.string().min(1),
  device_id: z.string().min(1),
});

export interface SignInBotOptions {
  homeserverUrl: string;
  password: string;
  deviceId: string;
  /** The name the device carries in the bot's device list. */
  deviceName: string;
  retries: Pick<RetryScope, "retry">;
  fetch: MatrixFetch;
}

/**
 * Sign the brain's bot in with its password, as the given device. While the
 * homeserver is away, fails or limits the bot's sign-ins, this goes on
 * trying, as long apart as the homeserver asks. An answer that will not
 * change, such as a wrong password, is an error at once.
 */
export async function signInBot(
  options: SignInBotOptions,
): Promise<PersonSession> {
  const attempt = async (): Promise<Response> => {
    const response = await options.fetch(
      `${options.homeserverUrl.replace(/\/+$/, "")}/_matrix/client/v3/login`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: "m.login.password",
          identifier: { type: "m.id.user", user: BRAIN_BOT_LOCALPART },
          password: options.password,
          device_id: options.deviceId,
          initial_device_display_name: options.deviceName,
        }),
      },
    );
    if (response.status === 429) {
      throw new RetryAfterError(
        "The homeserver limits the bot's sign-ins",
        await askedWait(response),
      );
    }
    if (response.status >= 500) {
      throw new Error(`Matrix bot login failed: ${response.status}`);
    }
    return response;
  };

  const response = await attempt().catch(async (error: unknown) => {
    const outcome = await options.retries.retry(
      attempt,
      error,
      "sign in the Matrix bot",
    );
    // Only the brain's own stop ends the retries without an answer.
    if (outcome.kind !== "succeeded") throw error;
    return outcome.value;
  });
  if (!response.ok) {
    throw new Error(`Matrix bot login failed: ${response.status}`);
  }
  const login = loginSchema.parse(await response.json());
  return {
    userId: login.user_id,
    accessToken: login.access_token,
    deviceId: login.device_id,
  };
}

/** How long the homeserver says to wait; none when it does not say. */
async function askedWait(response: Response): Promise<number> {
  const parsed = rateLimitSchema.safeParse(
    await response.json().catch(
      // A body that is not JSON asks for no particular wait.
      () => undefined,
    ),
  );
  return parsed.success ? parsed.data.retry_after_ms : 0;
}
