import { PublishNotSentError, type PublishProvider } from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import type { IMessagingNamespace } from "../base/context-types";

/** What a first-party publish provider is built with besides its logger. */
export interface PublishProviderRuntime {
  /** The plugin's messaging, to ask a contract's owner at publish time. */
  readonly messaging: Pick<IMessagingNamespace, "request">;
}

type ProviderBuilder = (
  logger: Logger,
  runtime: PublishProviderRuntime,
) => PublishProvider;

const providerBuilders = new WeakMap<PublishProvider, ProviderBuilder>();

/**
 * A first-party publish provider built with the plugin's logger, as an
 * entity plugin class built its client with a child of its own, and with the
 * plugin's messaging, to ask for what it needs at publish time: the runtime
 * builds it when it hands the provider to the publish pipeline. Until then
 * it carries its name and refuses to publish.
 */
export function loggedProvider(
  name: string,
  build: ProviderBuilder,
): PublishProvider {
  const provider: PublishProvider = Object.freeze({
    name,
    publish: async (): Promise<never> => {
      throw new PublishNotSentError(
        `Publish provider "${name}" is built by the brain's runtime`,
      );
    },
  });
  providerBuilders.set(provider, build);
  return provider;
}

/** The provider to hand the publish pipeline: built, when it is built by the runtime. */
export function builtProvider(
  provider: PublishProvider,
  logger: Logger,
  runtime: PublishProviderRuntime,
): PublishProvider {
  return providerBuilders.get(provider)?.(logger, runtime) ?? provider;
}
