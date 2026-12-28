import type {
  AuthBackend,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type { BotSession } from "./bot-session";
import { nameAccount, withoutAddedSuffix } from "./display-names";
import type {
  MatrixServerConfig,
  MatrixServerDeps,
} from "./matrix-server-config";
import { personRequest } from "./person-request";
import type { PersonSession } from "./person-sign-in";

export interface AccountNamesInput {
  runtime: Pick<ServiceRuntime, "identity" | "logger">;
  config: Pick<MatrixServerConfig, "homeserverUrl">;
  deps: Pick<MatrixServerDeps, "fetch">;
  botUserId: string;
  botSession: Promise<BotSession | undefined>;
  requireAuth(): AuthBackend;
}

export interface AccountNames {
  nameBot(): Promise<void>;
  cleanName(userId: string, session: PersonSession): Promise<void>;
}

/** The names the brain gives Matrix accounts: its bot's, and people's. */
export function accountNames(input: AccountNamesInput): AccountNames {
  const { runtime, config, deps, botUserId, botSession, requireAuth } = input;
  // The bot shows as the brain, by the name the brain has now.
  const nameBot = async (): Promise<void> => {
    try {
      const bot = await botSession;
      if (!bot) return;
      await nameAccount({
        request: bot.request.bind(bot),
        userId: botUserId,
        name: () => runtime.identity.get().name,
      });
    } catch (error) {
      runtime.logger.warn("Could not name the Matrix bot", { error });
    }
  };
  // Accounts made while the homeserver added hearts to every name lose
  // them again, unless the person has chosen a name since.
  const cleanName = async (
    userId: string,
    session: PersonSession,
  ): Promise<void> => {
    try {
      const person = (await requireAuth().listUsers()).find(
        (candidate) => candidate.userId === userId,
      );
      const localpart = session.userId.slice(1).split(":")[0];
      await nameAccount({
        request: personRequest({
          homeserverUrl: config.homeserverUrl,
          session,
          fetch: deps.fetch ?? fetch,
        }),
        userId: session.userId,
        name: (shown) =>
          withoutAddedSuffix(
            shown,
            [person?.displayName, localpart].filter((name): name is string =>
              Boolean(name),
            ),
          ),
      });
    } catch (error) {
      runtime.logger.warn("Could not check a person's Matrix name", {
        error,
        userId,
      });
    }
  };
  return { nameBot, cleanName };
}
