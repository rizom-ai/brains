import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import { internalFullScope } from "@brains/sdk/internal/service-runtime";
import type { ServiceClassEntityService } from "@brains/sdk/internal/service-runtime";
import type { FormAlertAnswer } from "./alert";
import type { FormDefinition } from "./definition";
import type { FormDeliveryTarget, FormNotificationState } from "./delivery";
import type { FormTarget } from "./target";

/** What the engine reads and writes a target's records through. */
export type FormEntityService = Pick<
  ServiceClassEntityService,
  "getEntity" | "listEntities" | "createEntity" | "updateEntity"
>;

/** A target's records as the engine reads and updates them. */
export class FormRecords<
  E extends BaseEntity = BaseEntity,
> implements FormDeliveryTarget {
  private readonly entities: FormEntityService;
  readonly target: FormTarget<E>;
  constructor(entities: FormEntityService, target: FormTarget<E>) {
    this.entities = entities;
    this.target = target;
  }

  read(id: string): Promise<E | null> {
    return this.entities.getEntity(
      {
        entityType: this.target.entityType,
        id,
        visibilityScope: internalFullScope(
          "form intake and delivery bookkeeping",
        ),
      },
      this.target.schema,
    );
  }

  async notification(id: string): Promise<FormNotificationState | null> {
    const entity = await this.read(id);
    return entity ? this.target.notification(entity) : null;
  }

  /** Retried on a concurrent edit, such as the owner marking it done. */
  async recordNotification(
    id: string,
    notification: "sent" | "failed",
    signal: AbortSignal,
    attempts = 4,
  ): Promise<void> {
    if (attempts === 0) throw new Error("Form notification unavailable");
    signal.throwIfAborted();
    const entity = await this.read(id);
    if (!entity) return;
    const current = this.target.notification(entity);
    if (current === notification || current === "sent" || current === "none")
      return;
    const result = await this.entities.updateEntity({
      entity: {
        ...entity,
        ...this.target.withNotification(entity, notification),
      },
      options: {
        expectedContentHash: entity.contentHash,
        signal,
        carriesNoReadContent: true,
      },
    });
    if (result.skipped)
      await this.recordNotification(id, notification, signal, attempts - 1);
  }

  async alert(
    id: string,
    form: FormDefinition,
  ): Promise<{
    answers: FormAlertAnswer[];
    outcomes?: FormAlertAnswer[] | undefined;
    replyTo?: string | undefined;
  } | null> {
    const entity = await this.read(id);
    return entity ? this.target.alert(entity, form) : null;
  }

  async handled(id: string): Promise<boolean | null> {
    const entity = await this.read(id);
    return entity ? this.target.handled(entity) : null;
  }
}
