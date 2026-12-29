// What the supervisor needs to hand every role its checkout owner: the names
// of the handoff and where the owner's socket and checkout are. Nothing here
// loads the plugin or the broker's RPC stack, so a process that only starts
// and watches the others holds none of it.
export {
  GIT_BROKER_CHECKOUT_ENV,
  GIT_BROKER_SOCKET_ENV,
} from "./lib/broker/env";
export {
  gitBrokerRuntimeDir,
  fitsUnixSocket,
  gitBrokerSocketPath,
  resolveCheckoutPath,
} from "./lib/broker/paths";
