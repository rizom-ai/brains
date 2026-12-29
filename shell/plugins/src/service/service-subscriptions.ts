import { eraseResponseType } from "../internal/first-party-runtime";
import type { CapabilityHolder } from "./first-party-capabilities";
import type { ServiceCalls } from "./service-calls";
import type {
  ServiceAnswer,
  ServiceSubscriptionBinding,
} from "./service-definition-contract";

/**
 * Answer the contracts the `subscriptions` slot binds. Each answer acts as
 * the package, whoever asked, and is released when the package shuts down.
 */
export function registerServiceSubscriptions(
  service: CapabilityHolder,
  calls: ServiceCalls,
  subscriptions: (
    answer: ServiceAnswer,
  ) => readonly ServiceSubscriptionBinding[],
): void {
  const context = service.context;
  const registrations = new WeakMap<
    ServiceSubscriptionBinding,
    () => () => void
  >();
  const answer: ServiceAnswer = (contract, handler) => {
    const delivery: string = contract.delivery;
    if (delivery !== "request" && delivery !== "command") {
      throw new Error(
        `Service "${service.publicId}" cannot answer "${contract.name}": a package answers requests and commands only`,
      );
    }
    // A package answers only what its owner names, the same owner its
    // runtime state is kept under; asking any owner's contract is open.
    const owned = `${service.packageName}:`;
    if (
      !contract.name.startsWith(owned) ||
      contract.name.length === owned.length
    ) {
      throw new Error(
        `Service "${service.publicId}" answers only channels named "${owned}<name>", and "${contract.name}" is not one`,
      );
    }
    const erased = eraseResponseType(contract);
    const binding: ServiceSubscriptionBinding = Object.freeze({
      kind: "rizom-service-subscription-binding",
      contract: erased,
    });
    registrations.set(binding, () =>
      context.messaging.answer(erased, (request, { sender }) =>
        calls.run(calls.packageCall(), async () =>
          handler({ request, sender }),
        ),
      ),
    );
    return binding;
  };
  const bindings = subscriptions(answer);
  const channels = new Set<string>();
  for (const binding of bindings) {
    const register = registrations.get(binding);
    if (!register) {
      throw new Error(
        `Service "${service.publicId}" returns a subscription its own answer did not bind`,
      );
    }
    if (channels.has(binding.contract.name)) {
      throw new Error(
        `Service "${service.publicId}" answers "${binding.contract.name}" more than once`,
      );
    }
    channels.add(binding.contract.name);
    service.release(register());
  }
}
