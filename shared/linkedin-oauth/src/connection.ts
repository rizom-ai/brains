import {
  defineAccountSettings,
  type AccountSettingsDefinition,
} from "@brains/sdk/services";
import type {
  AccountSettingsRegistration,
  ServiceAccountSettingsRegistry,
} from "@brains/sdk/internal/service-runtime";
import { z } from "@brains/utils/zod";
import type { LinkedInToken } from "./oauth";

/** What one LinkedIn connection is called in the Anchor's account settings. */
export interface LinkedInConnectionDefinition {
  /** Unique among the owning plugin's account settings. */
  definitionId: string;
  title: string;
  description: string;
}

const connectionSchema = z.object({
  accessToken: z.string().trim().min(1),
  expiresAt: z.iso.datetime().optional(),
});

const connectionFields = {
  accessToken: { label: "Access token", secret: true },
  expiresAt: { label: "Expires (ISO date and time)" },
} as const;

function accountSettingsFor({
  title,
  description,
}: LinkedInConnectionDefinition): AccountSettingsDefinition<
  typeof connectionSchema,
  typeof connectionFields
> {
  return defineAccountSettings({
    title,
    description,
    schema: connectionSchema,
    fields: connectionFields,
  });
}

type LinkedInAccountSettings = ReturnType<typeof accountSettingsFor>;

export interface StoredConnection {
  accessToken: string;
  expiresAt?: string | undefined;
}

/** One LinkedIn connection of the Anchor's, kept encrypted in their account settings. */
export class LinkedInConnections {
  private readonly registry: ServiceAccountSettingsRegistry;
  private readonly registration: AccountSettingsRegistration<LinkedInAccountSettings>;

  constructor(
    registry: ServiceAccountSettingsRegistry,
    owner: { pluginId: string; packageName: string },
    definition: LinkedInConnectionDefinition,
  ) {
    this.registry = registry;
    this.registration = registry.register({
      ownerPluginId: owner.pluginId,
      packageName: owner.packageName,
      definitionId: definition.definitionId,
      definition: accountSettingsFor(definition),
    });
  }

  async get(userId: string): Promise<StoredConnection | null> {
    return this.registry.getForActor(this.registration, userId);
  }

  async save(userId: string, token: LinkedInToken): Promise<void> {
    await this.registry.save(this.registration.id, userId, {
      accessToken: token.accessToken,
      expiresAt: token.expiresAt,
    });
  }

  async forget(userId: string): Promise<void> {
    await this.registry.delete(this.registration.id, userId);
  }
}

export function isExpired(
  connection: StoredConnection,
  now: number = Date.now(),
): boolean {
  return (
    connection.expiresAt !== undefined &&
    Date.parse(connection.expiresAt) <= now
  );
}
