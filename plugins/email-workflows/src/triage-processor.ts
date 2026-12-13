import { inboundEmailSchema, type InboundEmail } from "@brains/contracts";
import type { MessageResponse } from "@brains/sdk/internal/service-runtime";
import type { Logger } from "@brains/utils/logger";
import {
  MailClassificationError,
  type MailClassificationCause,
  type MailClassifier,
} from "./lib/classifier";
import { isAutomatedMail } from "./lib/automated-filter";
import {
  createAutomatedMailItemProjection,
  createMailItemProjection,
  createUnclassifiedMailItemProjection,
  mailItemIdForMessage,
  type MailItemProjection,
} from "./lib/mail-item-projection";
import { assertClassificationIsDerived } from "./lib/source-safety";
import { mailTriageDecisionSchema } from "./schemas/triage";

/** Classification attempts one inbound request makes before it falls back. */
export const MAX_CLASSIFICATION_ATTEMPTS = 3;
/** The wait after a failed attempt; it grows with each attempt. */
export const CLASSIFICATION_RETRY_BACKOFF_MS = 1_000;
/** How long one classification attempt may take before it is abandoned. */
export const CLASSIFICATION_TIME_LIMIT_MS = 60_000;

export interface MailItemRepository {
  get(id: string): Promise<{ id: string } | null>;
  create(projection: MailItemProjection): Promise<void>;
}

export interface EmailTriageProcessorDependencies {
  repository: MailItemRepository;
  threadOrdinals?: {
    persist(
      projection: MailItemProjection,
      writer: (projection: MailItemProjection) => Promise<void>,
    ): Promise<void>;
  };
  classify: MailClassifier;
  /** Senders whose mail is automated whatever its headers; see {@link isAutomatedMail}. */
  automatedSenders?: readonly string[] | undefined;
  logger: Logger;
  /** Defaults to {@link CLASSIFICATION_TIME_LIMIT_MS}. */
  classificationTimeLimitMs?: number | undefined;
  /** The backoff wait between attempts; defaults to a timer. */
  sleep?: ((milliseconds: number) => Promise<void>) | undefined;
}

/** What classification settled on: drop the mail, or the item that stands for it. */
type Outcome =
  | { readonly kind: "discard" }
  | { readonly kind: "store"; readonly projection: MailItemProjection };

/**
 * Turns one inbound email into the durable item that stands for it. Every
 * request resolves in bounded time: each classification attempt has a time
 * limit, the attempts run inside the request, and once they are spent the
 * unclassified fallback is stored. Only a storage failure leaves the email
 * unacknowledged, because then nothing durable stands for it.
 */
export class EmailTriageProcessor {
  private readonly repository: MailItemRepository;
  private readonly threadOrdinals: EmailTriageProcessorDependencies["threadOrdinals"];
  private readonly classify: MailClassifier;
  private readonly automatedSenders: readonly string[];
  private readonly logger: Logger;
  private readonly timeLimitMs: number;
  private readonly sleep: (milliseconds: number) => Promise<void>;

  constructor(dependencies: EmailTriageProcessorDependencies) {
    this.repository = dependencies.repository;
    this.threadOrdinals = dependencies.threadOrdinals;
    this.classify = dependencies.classify;
    this.automatedSenders = dependencies.automatedSenders ?? [];
    this.logger = dependencies.logger;
    this.timeLimitMs =
      dependencies.classificationTimeLimitMs ?? CLASSIFICATION_TIME_LIMIT_MS;
    this.sleep = dependencies.sleep ?? wait;
  }

  async process(input: unknown): Promise<MessageResponse> {
    const parsed = inboundEmailSchema.safeParse(input);
    if (!parsed.success) {
      this.logger.warn("Inbound email failed triage contract validation");
      return { success: false, error: "Invalid inbound email" };
    }
    const email = parsed.data;
    const itemId = mailItemIdForMessage(email.messageId);

    let existing: { id: string } | null;
    try {
      existing = await this.repository.get(itemId);
    } catch {
      // Dropped for the same reason as the classification path below: nothing
      // from mail handling may reach a log.
      return this.persistenceFailure(itemId);
    }
    if (existing) return { success: true };

    // Mail a machine sent is filed as it is, without a model call.
    if (isAutomatedMail(email, this.automatedSenders)) {
      let projection: MailItemProjection;
      try {
        projection = createAutomatedMailItemProjection(email);
      } catch {
        return this.persistenceFailure(itemId);
      }
      return this.persistProjection(projection, itemId);
    }

    let outcome: Outcome;
    try {
      outcome = await this.classifyWithRetries(email, itemId, 1);
    } catch {
      // The fallback item could not be built: nothing durable can stand for
      // the email, as when it cannot be written.
      return this.persistenceFailure(itemId);
    }
    if (outcome.kind === "discard") return { success: true };
    return this.persistProjection(outcome.projection, itemId);
  }

  /**
   * One attempt, then the next after a short wait, until one succeeds or
   * they are spent and the unclassified fallback stands for the email.
   */
  private async classifyWithRetries(
    email: InboundEmail,
    itemId: string,
    attempt: number,
  ): Promise<Outcome> {
    try {
      const decision = await this.classification(email);
      if (decision.decision === "discard") return { kind: "discard" };
      return {
        kind: "store",
        projection: this.derivedProjection(email, decision),
      };
    } catch (error) {
      // Only the failure's content-free category is carried into the warning:
      // classification runs over mail content, and "does not expose mailbox
      // or exception content in logs" asserts none of it reaches a log.
      this.warnClassificationFailed(itemId, attempt, causeOf(error));
    }
    if (attempt >= MAX_CLASSIFICATION_ATTEMPTS) {
      return {
        kind: "store",
        projection: createUnclassifiedMailItemProjection(email),
      };
    }
    await this.sleep(CLASSIFICATION_RETRY_BACKOFF_MS * attempt);
    return this.classifyWithRetries(email, itemId, attempt + 1);
  }

  /** The classifier's decision within its time limit, checked against the fixed schema. */
  private async classification(
    email: InboundEmail,
  ): Promise<ReturnType<typeof mailTriageDecisionSchema.parse>> {
    // A classifier that fails without naming its stage failed its call.
    const answer = await withinTimeLimit(
      (signal) => this.classify(email, signal),
      this.timeLimitMs,
    );
    try {
      return mailTriageDecisionSchema.parse(answer);
    } catch (error) {
      throw new MailClassificationError("decision-schema", error);
    }
  }

  /** The projection a retained decision derives, refused when it copies the mail. */
  private derivedProjection(
    email: InboundEmail,
    decision: Extract<
      ReturnType<typeof mailTriageDecisionSchema.parse>,
      { decision: "retain" }
    >,
  ): MailItemProjection {
    try {
      assertClassificationIsDerived(email, decision);
      return createMailItemProjection(email, decision);
    } catch (error) {
      throw new MailClassificationError("not-derived", error);
    }
  }

  private warnClassificationFailed(
    itemId: string,
    attempt: number,
    cause: MailClassificationCause,
  ): void {
    this.logger.warn("Inbound email classification failed", {
      itemId,
      attempt,
      cause,
    });
  }

  private async persistProjection(
    projection: MailItemProjection,
    itemId: string,
  ): Promise<MessageResponse> {
    try {
      if (this.threadOrdinals) {
        await this.threadOrdinals.persist(projection, (item) =>
          this.repository.create(item),
        );
      } else {
        await this.repository.create(projection);
      }
    } catch {
      // Dropped for the same reason as the classification path above: nothing
      // from mail handling may reach a log.
      return this.persistenceFailure(itemId);
    }
    return { success: true };
  }

  private persistenceFailure(itemId: string): MessageResponse {
    this.logger.warn("Email triage persistence failed", { itemId });
    return { success: false, error: "Email triage persistence failed" };
  }
}

function causeOf(error: unknown): MailClassificationCause {
  return error instanceof MailClassificationError
    ? error.classificationCause
    : "model-call";
}

/**
 * Run an attempt that must settle within `limitMs`. Past it the attempt's
 * signal is aborted and the attempt is abandoned, whether or not it heeds
 * the signal, so a hung call cannot hold the request.
 */
async function withinTimeLimit<T>(
  attempt: (signal: AbortSignal) => Promise<T>,
  limitMs: number,
): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      const timedOut = new MailClassificationError("timed-out", undefined);
      controller.abort(timedOut);
      reject(timedOut);
    }, limitMs);
  });
  try {
    return await Promise.race([attempt(controller.signal), expired]);
  } finally {
    clearTimeout(timer);
  }
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}
