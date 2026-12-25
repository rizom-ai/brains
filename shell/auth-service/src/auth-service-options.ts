import type {
  AuthIdentityLinkedPayload,
  PeopleGroupCreatedPayload,
} from "@brains/contracts";
import { isLoopbackIssuer, normalizeIssuer } from "@brains/plugins";
import type {
  AccountSettingsRegistry,
  ChannelDeliveryProvider,
  ChannelDescriptor,
  Sealer,
} from "@brains/plugins";
import type { AuthBrainAnchorConfigKind } from "@brains/contracts";
import type { Logger } from "@brains/utils/logger";
import type { AuthRuntimeOptions } from "./auth-runtime";
import type { ClientMetadataDocumentResolver } from "./client-metadata-document";
import type { BrainSignInNetwork } from "./brain-sign-in";
import type { OnboardingDetails } from "./onboarding-emails";
import type { AuthRuntimeReplicaOptions } from "./runtime-db";

const DEFAULT_ANCHOR_PROFILE_ENTITY_ID = "anchor-profile/anchor-profile";

export interface AuthServiceOptions {
  /** Runtime auth storage directory. Must not be the content/brain-data directory. */
  storageDir: string;
  /** Private remote libSQL primary for embedded-replica backup and PITR. */
  replica?: AuthRuntimeReplicaOptions;
  /** Anchor profile flavor declared by brain configuration. */
  anchor?: AuthBrainAnchorConfigKind;
  /** Studio profile reference projected into auth runtime state. */
  anchorProfileEntityId?: string;
  /** Resolve the current Studio profile name without copying profile content into auth. */
  resolveProfileDisplayName?: (
    profileEntityId: string,
  ) => Promise<string | undefined>;
  /** Public issuer origin, for example https://brain.example.com. */
  issuer?: string;
  /** The site's preview origin. It does not become an OAuth issuer. */
  previewUrl?: string;
  /** Additional trusted issuer origins, for example a preview host. */
  trustedIssuers?: string[];
  /** Allow localhost/127.0.0.1 request issuers. Defaults to true only for localhost issuers. */
  allowLocalhostIssuers?: boolean;
  /** First-passkey setup token lifetime in seconds. Defaults to 24 hours. */
  setupTokenTtlSeconds?: number;
  /** Where a person lands after registering their first passkey; defaults to "/". */
  resolveHomePath?: () => string;
  /** Whether this process issues and logs the first-passkey setup link at startup. */
  issuesSetupLinks?: boolean;
  /** The brain's purpose and links for onboarding emails. */
  getOnboardingDetails?: () => Promise<OnboardingDetails>;
  /** Resolve the registered delivery provider for an invitation channel. */
  getInvitationDeliveryProvider?: (
    channelType: string,
  ) => ChannelDeliveryProvider | undefined;
  /** Resolve serializable metadata for a registered invitation channel. */
  getChannelDescriptor?: (channelType: string) => ChannelDescriptor | undefined;
  /** List serializable channel metadata for Admin presentation. */
  listChannelDescriptors?: () => ChannelDescriptor[];
  /** Validate channel identity types against the finalized app registry. */
  isChannelTypeRegistered?: (channelType: string) => boolean;
  /** Start invitation recovery during initialize. Plugins defer this until channel registration finalizes. */
  autoStartInvitationDeliveryRecovery?: boolean;
  /** Interrupted invitation-delivery recovery cadence. Defaults to one minute. */
  invitationDeliveryRecoveryIntervalMs?: number;
  /** Age after which an unfinished invitation delivery is recoverable. Defaults to five minutes. */
  invitationDeliveryRecoveryStaleMs?: number;
  /** Stale unconsented OAuth-client maintenance interval. Defaults to one hour. */
  oauthClientMaintenanceIntervalMs?: number;
  /** Package-private resolver override for deterministic CIMD tests. */
  clientMetadataDocumentResolver?: ClientMetadataDocumentResolver;
  /** Package-private network override for deterministic brain sign-in tests. */
  brainSignInNetwork?: BrainSignInNetwork;
  /** The shell's sealer for per-account plugin settings at rest. */
  accountSettingsSealer?: Sealer;
  /** Notify the app-scoped registry after an account is permanently removed. */
  onAccountDeleted?: (actorId: string) => void;
  /** Told when an identity came with a brain the person linked. */
  onIdentityLinked?: (linked: AuthIdentityLinkedPayload) => void;
  /** Told when there is a new people group to keep records for. */
  onPeopleGroupCreated?: (created: PeopleGroupCreatedPayload) => void;
  accountSettingsRegistry?: AccountSettingsRegistry;
  logger?: Logger;
}

/** The runtime options an auth service's options and issuer amount to. */
export function authRuntimeOptions(
  options: AuthServiceOptions,
  issuer: string,
  runBackgroundOperation: AuthRuntimeOptions["runBackgroundOperation"],
): AuthRuntimeOptions {
  const isChannelTypeRegistered =
    options.isChannelTypeRegistered ??
    (options.getChannelDescriptor
      ? (channelType: string): boolean =>
          Boolean(options.getChannelDescriptor?.(channelType))
      : undefined);
  return {
    storageDir: options.storageDir,
    runBackgroundOperation,
    ...(options.replica ? { replica: options.replica } : {}),
    issuer: issuer,
    trustedIssuers: new Set([
      issuer,
      ...(options.trustedIssuers ?? []).map((issuer) =>
        normalizeIssuer(issuer),
      ),
    ]),
    allowLocalhostIssuers:
      options.allowLocalhostIssuers ?? isLoopbackIssuer(issuer),
    anchor: options.anchor ?? "person",
    anchorProfileEntityId:
      options.anchorProfileEntityId ?? DEFAULT_ANCHOR_PROFILE_ENTITY_ID,
    ...(options.resolveProfileDisplayName
      ? { resolveProfileDisplayName: options.resolveProfileDisplayName }
      : {}),
    ...(options.resolveHomePath
      ? { resolveHomePath: options.resolveHomePath }
      : {}),
    ...(options.setupTokenTtlSeconds !== undefined
      ? { setupTokenTtlSeconds: options.setupTokenTtlSeconds }
      : {}),
    ...(options.issuesSetupLinks !== undefined
      ? { issuesSetupLinks: options.issuesSetupLinks }
      : {}),
    ...(options.getOnboardingDetails
      ? { getOnboardingDetails: options.getOnboardingDetails }
      : {}),
    ...(options.getInvitationDeliveryProvider
      ? {
          getInvitationDeliveryProvider: options.getInvitationDeliveryProvider,
        }
      : {}),
    ...(options.getChannelDescriptor
      ? { getChannelDescriptor: options.getChannelDescriptor }
      : {}),
    ...(isChannelTypeRegistered ? { isChannelTypeRegistered } : {}),
    ...(options.autoStartInvitationDeliveryRecovery !== undefined
      ? {
          autoStartInvitationDeliveryRecovery:
            options.autoStartInvitationDeliveryRecovery,
        }
      : {}),
    ...(options.invitationDeliveryRecoveryIntervalMs !== undefined
      ? {
          invitationDeliveryRecoveryIntervalMs:
            options.invitationDeliveryRecoveryIntervalMs,
        }
      : {}),
    ...(options.invitationDeliveryRecoveryStaleMs !== undefined
      ? {
          invitationDeliveryRecoveryStaleMs:
            options.invitationDeliveryRecoveryStaleMs,
        }
      : {}),
    ...(options.oauthClientMaintenanceIntervalMs !== undefined
      ? {
          oauthClientMaintenanceIntervalMs:
            options.oauthClientMaintenanceIntervalMs,
        }
      : {}),
    ...(options.brainSignInNetwork
      ? { brainSignInNetwork: options.brainSignInNetwork }
      : {}),
    ...(options.clientMetadataDocumentResolver
      ? {
          clientMetadataDocumentResolver:
            options.clientMetadataDocumentResolver,
        }
      : {}),
    ...(options.accountSettingsSealer
      ? { accountSettingsSealer: options.accountSettingsSealer }
      : {}),
    ...(options.onAccountDeleted
      ? { onAccountDeleted: options.onAccountDeleted }
      : {}),
    ...(options.onIdentityLinked
      ? { onIdentityLinked: options.onIdentityLinked }
      : {}),
    ...(options.logger ? { logger: options.logger } : {}),
  };
}
