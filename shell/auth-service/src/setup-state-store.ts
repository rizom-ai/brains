import { sha256Hex } from "@brains/utils/hash";
import { and, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { AuthAuditStore } from "./audit-store";
import { registerPasskeyIn, type AddPasskeyInput } from "./credential-store";
import { AuthIdentityStore } from "./identity-store";
import type { AuthRuntimeDatabase } from "./runtime-db";
import { setupTokenDeliveries, setupTokens } from "./runtime-schema";
import {
  consumeSetupTokens,
  isActiveSetupToken,
  issueUserSetupToken,
  PASSKEY_SETUP_PURPOSE,
} from "./setup-token";
import { allOf } from "./stored-state";

export interface StoredSetupToken {
  token: string;
  expiresAt: number;
}

export interface RecordSetupDeliveryOptions {
  deliveryId?: string;
}

export interface SaveSetupTokenOptions {
  /** The operator asked for it at the machine. */
  operatorIssued?: boolean;
}

export interface TargetedSetupTokenOptions {
  deliveryClaimId?: string;
}

/**
 * How the active first-passkey link reached someone outside this process:
 * mailed to the owner, or printed for the operator of the machine.
 */
export type HandedOutSetupLink = "mailed" | "operator";

export interface SetupStatePersistence {
  getValidSetupToken(nowSeconds: number): Promise<StoredSetupToken | undefined>;
  hasActiveSetupToken(nowSeconds: number): Promise<boolean>;
  handedOutSetupLink(
    nowSeconds: number,
  ): Promise<HandedOutSetupLink | undefined>;
  hasValidSetupToken(token: string, nowSeconds: number): Promise<boolean>;
  /**
   * Stores a new first-passkey link in place of the ones before it. Only the
   * operator's ends one that may be in the owner's mailbox.
   */
  saveSetupToken(
    setupToken: StoredSetupToken,
    options?: SaveSetupTokenOptions,
  ): Promise<void>;
  clearSetupState(): Promise<void>;
  /**
   * Notes that the link's mail is about to leave for this recipient, and ends
   * a link that may have been mailed to anyone else.
   */
  beginMailing(setupTokenIdValue: string, recipient: string): Promise<void>;
  /** The link's mail never left. */
  cancelMailing(setupTokenIdValue: string): Promise<void>;
  hasDelivery(setupTokenIdValue: string, recipient: string): Promise<boolean>;
  recordDelivery(
    setupTokenIdValue: string,
    recipient: string,
    options?: RecordSetupDeliveryOptions,
  ): Promise<void>;
}

export interface TargetedSetupStatePersistence extends SetupStatePersistence {
  saveTargetedSetupToken(
    setupToken: StoredSetupToken,
    targetUserId: string,
    options?: TargetedSetupTokenOptions,
  ): Promise<void>;
  getSetupTokenTarget(
    token: string,
    nowSeconds: number,
  ): Promise<
    { targetUserId: string | null; deliveryClaimId: string | null } | undefined
  >;
  /**
   * Uses up every first-passkey link and stores the passkey made with this
   * one, as one change. False, with nothing stored, when the link no longer works.
   */
  registerFirstPasskey(
    token: string,
    passkey: AddPasskeyInput,
  ): Promise<boolean>;
}

export function setupTokenId(token: string): string {
  return sha256Hex(token);
}

/** Bootstrap uses email. Only email identities fold case. */
export function setupDeliveryRecipientHash(
  recipient: string,
  channelType = "email",
): string {
  const subject = recipient.trim();
  return sha256Hex(channelType === "email" ? subject.toLowerCase() : subject);
}

/** The link of the first person to come in, who has no account to aim it at. */
const firstPasskeyLink = allOf(
  eq(setupTokens.purpose, PASSKEY_SETUP_PURPOSE),
  isNull(setupTokens.targetUserId),
);

export class RuntimeSetupStateStore implements TargetedSetupStatePersistence {
  private readonly database: AuthRuntimeDatabase;
  private revealableToken: StoredSetupToken | undefined;

  constructor(database: AuthRuntimeDatabase) {
    this.database = database;
  }

  async getValidSetupToken(
    nowSecondsValue: number,
  ): Promise<StoredSetupToken | undefined> {
    const token = this.revealableToken;
    if (!token) return undefined;
    if (
      token.expiresAt <= nowSecondsValue ||
      !(await this.hasValidSetupToken(token.token, nowSecondsValue))
    ) {
      this.revealableToken = undefined;
      return undefined;
    }
    return token;
  }

  async hasActiveSetupToken(nowSecondsValue: number): Promise<boolean> {
    const [row] = await this.database.db
      .select({ tokenHash: setupTokens.tokenHash })
      .from(setupTokens)
      .where(and(firstPasskeyLink, isActiveSetupToken(nowSecondsValue)))
      .limit(1);
    return Boolean(row);
  }

  async handedOutSetupLink(
    nowSecondsValue: number,
  ): Promise<HandedOutSetupLink | undefined> {
    const rows = await this.database.db
      .select({
        operatorIssued: setupTokens.operatorIssued,
        mailedToken: setupTokenDeliveries.tokenHash,
      })
      .from(setupTokens)
      .leftJoin(
        setupTokenDeliveries,
        eq(setupTokenDeliveries.tokenHash, setupTokens.tokenHash),
      )
      .where(and(firstPasskeyLink, isActiveSetupToken(nowSecondsValue)));
    if (rows.some(({ operatorIssued }) => operatorIssued)) return "operator";
    return rows.some(({ mailedToken }) => mailedToken !== null)
      ? "mailed"
      : undefined;
  }

  async hasValidSetupToken(
    token: string,
    nowSecondsValue: number,
  ): Promise<boolean> {
    const [row] = await this.database.db
      .select({ tokenHash: setupTokens.tokenHash })
      .from(setupTokens)
      .where(
        and(
          eq(setupTokens.tokenHash, setupTokenId(token)),
          eq(setupTokens.purpose, PASSKEY_SETUP_PURPOSE),
          isActiveSetupToken(nowSecondsValue),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async saveSetupToken(
    setupToken: StoredSetupToken,
    { operatorIssued = false }: SaveSetupTokenOptions = {},
  ): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    await this.database.db.transaction(async (tx) => {
      await consumeSetupTokens(
        tx,
        operatorIssued
          ? firstPasskeyLink
          : allOf(firstPasskeyLink, isNull(setupTokens.mailingTo)),
        now,
      );
      await tx.insert(setupTokens).values({
        tokenHash: setupTokenId(setupToken.token),
        purpose: PASSKEY_SETUP_PURPOSE,
        targetUserId: null,
        deliveryClaimId: null,
        expiresAt: setupToken.expiresAt,
        consumedAt: null,
        deliveryKeyHash: null,
        operatorIssued,
        createdAt: now,
      });
    });
    this.revealableToken = setupToken;
    await new AuthAuditStore(this.database.db).append({
      action: "auth.setup_token.generated",
      targetType: "setup_token",
      targetId: setupTokenId(setupToken.token),
      metadata: { expiresAt: setupToken.expiresAt, operatorIssued },
    });
  }

  async saveTargetedSetupToken(
    setupToken: StoredSetupToken,
    targetUserId: string,
    options: TargetedSetupTokenOptions = {},
  ): Promise<void> {
    const now = Math.floor(Date.now() / 1000);
    await this.database.db.transaction((tx) =>
      issueUserSetupToken(
        tx,
        {
          tokenHash: setupTokenId(setupToken.token),
          targetUserId,
          deliveryClaimId: options.deliveryClaimId ?? null,
          expiresAt: setupToken.expiresAt,
        },
        now,
      ),
    );
  }

  async getSetupTokenTarget(
    token: string,
    nowSecondsValue: number,
  ): Promise<
    { targetUserId: string | null; deliveryClaimId: string | null } | undefined
  > {
    const [row] = await this.database.db
      .select({
        targetUserId: setupTokens.targetUserId,
        deliveryClaimId: setupTokens.deliveryClaimId,
      })
      .from(setupTokens)
      .where(
        and(
          eq(setupTokens.tokenHash, setupTokenId(token)),
          eq(setupTokens.purpose, PASSKEY_SETUP_PURPOSE),
          isActiveSetupToken(nowSecondsValue),
        ),
      )
      .limit(1);
    return row;
  }

  async registerFirstPasskey(
    token: string,
    passkey: AddPasskeyInput,
  ): Promise<boolean> {
    const { db } = this.database;
    const now = Math.floor(Date.now() / 1000);
    return db.transaction(async (tx) => {
      const consumed = await consumeSetupTokens(
        tx,
        allOf(
          firstPasskeyLink,
          eq(setupTokens.tokenHash, setupTokenId(token)),
          isActiveSetupToken(now),
        ),
        now,
      );
      if (consumed.length === 0) return false;
      await consumeSetupTokens(tx, firstPasskeyLink, now);
      await registerPasskeyIn(tx, new AuthIdentityStore(db), passkey);
      return true;
    });
  }

  async clearSetupState(): Promise<void> {
    this.revealableToken = undefined;
    await consumeSetupTokens(
      this.database.db,
      firstPasskeyLink,
      Math.floor(Date.now() / 1000),
    );
  }

  async beginMailing(
    setupTokenIdValue: string,
    recipient: string,
  ): Promise<void> {
    const mailingTo = setupDeliveryRecipientHash(recipient);
    await this.database.db.transaction(async (tx) => {
      await consumeSetupTokens(
        tx,
        allOf(
          firstPasskeyLink,
          isNotNull(setupTokens.mailingTo),
          ne(setupTokens.mailingTo, mailingTo),
        ),
        Math.floor(Date.now() / 1000),
      );
      await tx
        .update(setupTokens)
        .set({ mailingTo })
        .where(eq(setupTokens.tokenHash, setupTokenIdValue));
    });
  }

  async cancelMailing(setupTokenIdValue: string): Promise<void> {
    await this.database.db
      .update(setupTokens)
      .set({ mailingTo: null })
      .where(eq(setupTokens.tokenHash, setupTokenIdValue));
  }

  async hasDelivery(
    setupTokenIdValue: string,
    recipient: string,
  ): Promise<boolean> {
    const [row] = await this.database.db
      .select({ tokenHash: setupTokenDeliveries.tokenHash })
      .from(setupTokenDeliveries)
      .where(
        and(
          eq(setupTokenDeliveries.tokenHash, setupTokenIdValue),
          eq(
            setupTokenDeliveries.recipientHash,
            setupDeliveryRecipientHash(recipient),
          ),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async recordDelivery(
    setupTokenIdValue: string,
    recipient: string,
    options: RecordSetupDeliveryOptions = {},
  ): Promise<void> {
    await this.database.db
      .insert(setupTokenDeliveries)
      .values({
        tokenHash: setupTokenIdValue,
        recipientHash: setupDeliveryRecipientHash(recipient),
        deliveredAt: Math.floor(Date.now() / 1000),
        deliveryId: options.deliveryId ?? null,
      })
      .onConflictDoNothing();
  }
}
