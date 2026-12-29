import { matrixServerPackage } from "./plugin";

export {
  createMatrixServerPackage,
  matrixServerPackage,
  type MatrixServerState,
} from "./plugin";
export {
  matrixServerConfigSchema,
  type MatrixServerConfig,
  type MatrixServerDeps,
} from "./matrix-server-config";
export { ensureBotAccount, type BotAccountOptions } from "./bot-account";
export {
  HOMESERVER_CLIENT_ID,
  homeserverCallbackUrl,
  renderHomeserverConfig,
  type HomeserverConfigInput,
} from "./homeserver-config";

export default matrixServerPackage;
export { matrixServerConfigFromEnv, matrixServerEnvSchema } from "./env-schema";
