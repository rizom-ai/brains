import { SdkError } from "@brains/contracts";
import {
  CONSENT_STATE_LIFETIME,
  SingleUseStore,
} from "@brains/utils/single-use-store";
import { z } from "@brains/utils/zod";
import {
  sealAccountSettings,
  type AnyAccountSettingsDefinition,
  type SealedAccountSettingsValue,
} from "../operator/account-settings-definition-contract";
import type { AccountSettingsRegistration } from "../operator/account-settings-registry";
import type { ServicePluginContext } from "./context";
import type { AccountHolder, ServiceCalls } from "./service-calls";
import type { ServiceAccountSettings } from "./service-definition-contract";

/** What a claim names: the account, and the session it was made in. */
type AccountClaim = AccountHolder;

const schemaRefusalShape = z.object({
  issues: z.array(
    z.object({ path: z.array(z.union([z.string(), z.number()])) }),
  ),
});

/** A schema's refusal of account settings, named by its fields alone. */
function refusedSettingsFields(error: unknown): string[] | undefined {
  if (!(error instanceof Error) || error.name !== "ZodError") return undefined;
  const parsed = schemaRefusalShape.safeParse(error);
  if (!parsed.success) return undefined;
  return [
    ...new Set(
      parsed.data.issues.map((issue) => issue.path.join(".") || "(root)"),
    ),
  ];
}

/** The service whose own account settings are written. */
export interface AccountSettingsOwner<
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
> {
  readonly publicId: string;
  readonly calls: ServiceCalls;
  readonly context: () => ServicePluginContext;
  /** Set once the package has registered its account settings. */
  readonly registration: () =>
    AccountSettingsRegistration<NonNullable<TAccountSettings>> | undefined;
}

/** A service package's own account settings, and the claims made on them. */
export class ServiceAccountSettingsWriter<
  TAccountSettings extends AnyAccountSettingsDefinition | undefined,
> {
  /** Single-use claims on this package's account settings. */
  private readonly accountClaims = new SingleUseStore<AccountClaim>(
    CONSENT_STATE_LIFETIME,
  );
  private readonly owner: AccountSettingsOwner<TAccountSettings>;

  public constructor(owner: AccountSettingsOwner<TAccountSettings>) {
    this.owner = owner;
  }

  /**
   * This package's own account settings, written for an account the runtime
   * vouches for: the current caller's, or the one a claim names.
   */
  public writer(): ServiceAccountSettings<NonNullable<TAccountSettings>> {
    const holder = async (): Promise<AccountHolder> => {
      const account = await this.owner.calls.getStore()?.account?.();
      if (!account) {
        throw new SdkError("permission_denied", {
          publicMessage: "Account settings need a signed-in account",
        });
      }
      return account;
    };
    const write = async (userId: string, values: unknown): Promise<void> => {
      const registration = this.owner.registration();
      if (!registration) {
        throw new SdkError("permission_denied", {
          message: `Service "${this.owner.publicId}" keeps no account settings here`,
        });
      }
      const input = z.record(z.string(), z.unknown()).safeParse(values);
      if (!input.success) {
        throw new SdkError("invalid_input", {
          publicMessage: "Account settings must be an object",
        });
      }
      try {
        await this.owner
          .context()
          .accountSettings.save(registration.id, userId, input.data);
      } catch (error) {
        // A refused value is named by its field; the value itself, which may
        // be a secret, reaches neither the caller nor the log.
        const fields = refusedSettingsFields(error);
        if (!fields) throw error;
        const refusal = `Invalid account settings: ${fields.join(", ")}`;
        throw new SdkError("invalid_input", {
          message: refusal,
          publicMessage: refusal,
        });
      }
    };
    return {
      read: async (): Promise<SealedAccountSettingsValue<
        NonNullable<TAccountSettings>
      > | null> => {
        const account = await this.owner.calls.getStore()?.account?.();
        const registration = this.owner.registration();
        if (!account || !registration) return null;
        // The caller's own account only; the package never names one.
        const values = await this.owner
          .context()
          .accountSettings.getForActor(registration, account.userId);
        return values
          ? sealAccountSettings(registration.definition, values)
          : null;
      },
      save: async (values) => write((await holder()).userId, values),
      claim: async (): Promise<string> => {
        const account = await holder();
        return this.accountClaims.issue(account);
      },
      redeem: async (state, produce): Promise<void> => {
        const redeemer = await this.owner.calls.getStore()?.account?.();
        // A claim made in a browser session is taken only by the same
        // account's session; a refused one stays for its own.
        const claim = this.accountClaims.take(
          state,
          (pending) =>
            pending.sessionUserId === undefined ||
            pending.sessionUserId === redeemer?.sessionUserId,
        );
        if (!claim) {
          throw new SdkError("permission_denied", {
            publicMessage: "This link has expired or was already used",
          });
        }
        await write(claim.userId, await produce());
      },
    };
  }
}
