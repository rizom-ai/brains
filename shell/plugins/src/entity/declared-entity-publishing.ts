import {
  publishAssetRegisterContract,
  publishRegisterContract,
  type PublishProvider,
} from "@brains/contracts";
import { definedFields } from "@brains/utils/strip-undefined";
import { onEvent } from "../internal/on-event";
import { SYSTEM_CHANNELS } from "../system-channels";
import { builtProvider } from "./logged-provider";
import type { DeclaredEntityHost, Release } from "./declared-entity-host";

/** How a declared type joins the brain's publish pipeline. */

export function publishProvider(
  host: DeclaredEntityHost,
): PublishProvider | undefined {
  const publish = host.definition.publish;
  return (
    publish &&
    builtProvider(publish.provider, host.logger(), {
      messaging: host.context().messaging,
    })
  );
}

/**
 * Announced once every plugin is registered, so the publish pipeline is
 * listening whichever order the plugins load in.
 */
export function subscribePublishRegistration(
  host: DeclaredEntityHost,
  publishProvider: PublishProvider | undefined,
): Release[] {
  const publish = host.definition.publish;
  const publishAssets = host.definition.publishAssets ?? [];
  if (!publish && publishAssets.length === 0) return [];
  const context = host.context();
  return [
    onEvent(
      context.messaging,
      SYSTEM_CHANNELS.pluginsRegistered,
      async (): Promise<void> => {
        if (publish) {
          await context.messaging.command(publishRegisterContract, {
            entityType: host.entityType,
            provider: publishProvider ?? publish.provider,
            config: {
              executionMode: "provider",
              ...definedFields({
                publishResultIdField: publish.resultIdField,
                publishTimestampField: publish.timestampField,
              }),
            },
          });
        }
        for (const asset of publishAssets) {
          await context.messaging.command(publishAssetRegisterContract, {
            entityType: host.entityType,
            attachmentType: asset.attachmentType,
            mediaEntityType: "image",
            // The image job records the id in the frontmatter the stored
            // record carries.
            targetEntityField: {
              location: "frontmatter",
              field: asset.field,
            },
            ...definedFields({ requiredWhen: asset.requiredWhen }),
            autoGenerate: true,
          });
        }
      },
    ),
  ];
}
