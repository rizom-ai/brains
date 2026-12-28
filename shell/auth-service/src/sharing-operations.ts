import type {
  EntityReadGrantAccess,
  PeopleGroupAccess,
} from "@brains/contracts";
import type { AuthOperationScope } from "./auth-operation-scope";
import type { AuthRuntime } from "./auth-runtime";
import type { AuthServiceOptions } from "./auth-service-options";

export interface SharingOperationsOptions {
  operations: AuthOperationScope;
  runtime: AuthRuntime;
  onPeopleGroupCreated: AuthServiceOptions["onPeopleGroupCreated"];
}

/** Who may read a record, and the groups of people it is shared with. */
export class SharingOperations {
  private readonly operations: AuthOperationScope;
  private readonly runtime: AuthRuntime;
  private readonly onPeopleGroupCreated: AuthServiceOptions["onPeopleGroupCreated"];

  constructor(options: SharingOperationsOptions) {
    this.operations = options.operations;
    this.runtime = options.runtime;
    this.onPeopleGroupCreated = options.onPeopleGroupCreated;
  }

  private withReadGrants<T>(
    run: (store: EntityReadGrantAccess) => Promise<T>,
  ): Promise<T> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return run(this.runtime.getEntityReadGrants());
    });
  }

  readonly entityReadGrants: EntityReadGrantAccess = {
    forPerson: (id) => this.withReadGrants((store) => store.forPerson(id)),
    forGroup: (id) => this.withReadGrants((store) => store.forGroup(id)),
    settleGroups: (serviceId, record, groupNames) =>
      this.withReadGrants((store) =>
        store.settleGroups(serviceId, record, groupNames),
      ),
    keepForGroup: (actor, groupId, target) =>
      this.withReadGrants((store) =>
        store.keepForGroup(actor, groupId, target),
      ),
    readers: (actor, target) =>
      this.withReadGrants((store) => store.readers(actor, target)),
    audience: (target, visibility) =>
      this.withReadGrants((store) => store.audience(target, visibility)),
    apply: (actor, input, stillCurrent) =>
      this.withReadGrants(async (store) => {
        const outcome = await store.apply(actor, input);
        if (input.action === "revoke" || !outcome.changed || outcome.replayed)
          return outcome;
        // Delivery is best effort, outside the grant transaction. Without an
        // instance check we cannot safely notify about a delayed grant.
        const notified = stillCurrent
          ? await this.runtime
              .notifyReader(outcome.grantId, stillCurrent)
              .catch(() => false)
          : false;
        return { ...outcome, notified };
      }),
  };

  private withPeopleGroups<T>(
    run: (store: PeopleGroupAccess) => Promise<T>,
  ): Promise<T> {
    return this.operations.run(async () => {
      await this.runtime.ensureStarted();
      return run(this.runtime.getPeopleGroups());
    });
  }

  readonly peopleGroups: PeopleGroupAccess = {
    list: () => this.withPeopleGroups((store) => store.list()),
    apply: (actor, operation) =>
      this.withPeopleGroups(async (store) => {
        const group = await store.apply(actor, operation);
        if (operation.action === "create")
          this.onPeopleGroupCreated?.({ name: group.name });
        return group;
      }),
  };
}
