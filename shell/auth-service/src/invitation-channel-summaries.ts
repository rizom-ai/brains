import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import type { AuthInvitationChannelSummary } from "@brains/contracts";

/**
 * The invitation channels Admin offers: each registered channel with the
 * delivery modes it has now, automatic when its provider is available.
 */
export async function invitationChannelSummaries(
  descriptors: ChannelDescriptor[],
  getInvitationDeliveryProvider:
    ((channelType: string) => ChannelDeliveryProvider | undefined) | undefined,
): Promise<AuthInvitationChannelSummary[]> {
  const channels = await Promise.all(
    descriptors.map(async (descriptor) => {
      const deliveryModes: AuthInvitationChannelSummary["deliveryModes"] = [];
      try {
        const provider = getInvitationDeliveryProvider?.(descriptor.type);
        if (provider && (await provider.isAvailable())) {
          deliveryModes.push("automatic");
        }
      } catch {
        // Dynamic provider failures make automatic delivery unavailable.
      }
      if (descriptor.manualDelivery === true) {
        deliveryModes.push("manual");
      }
      return {
        type: descriptor.type,
        displayName: descriptor.displayName,
        subjectLabel: descriptor.subjectLabel,
        ...(descriptor.subjectPattern
          ? { subjectPattern: descriptor.subjectPattern }
          : {}),
        deliveryModes,
      } satisfies AuthInvitationChannelSummary;
    }),
  );
  return channels;
}
