import { z } from "@brains/utils/zod";
import type { AgentRoute, OperationSignature } from "../contracts/operation";

const identifier = z
  .string()
  .max(50)
  .regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/);
function checkName(value: string, label: string): void {
  if (!identifier.safeParse(value).success)
    throw new Error(
      `Invalid ${label} "${value}"; use a lowercase kebab-case name starting with a letter, at most 50 characters (e.g. due-work)`,
    );
}

type Kind = "read" | "action";
interface Binding<
  K extends Kind,
  I extends z.ZodObject = z.ZodObject,
  O extends z.ZodType = z.ZodType,
> {
  readonly kind: `rizom-${K}-binding`;
  readonly definition: OperationSignature<string, I, O>;
}

/** A family is a shared contract, not a dispatcher supplied by a plugin. */
export interface AgentCapability<
  K extends Kind,
  I extends z.ZodObject,
  O extends z.ZodType,
> {
  readonly input: I;
  readonly output: O;
  bind<B extends Binding<K, I, O>>(member: string, binding: B): B;
}

// Keep routing metadata off the author's binding and its public type. A new
// binding lets the same definition be used in different service compositions.
const routes = new WeakMap<object, AgentRoute>();
export function routeOf(binding: object): AgentRoute | undefined {
  return routes.get(binding);
}

function contribute<K extends Kind, B extends Binding<K>>(
  kind: K,
  binding: B,
  route: AgentRoute,
): B {
  const name = binding.definition.name;
  checkName(route.member, `member for ${route.tool} (operation "${name}")`);
  if (binding.kind !== `rizom-${kind}-binding`)
    throw new Error(
      `${route.tool}.${route.member} requires a bound ${kind}; check operation "${name}"`,
    );
  const previous = routes.get(binding);
  if (previous)
    throw new Error(
      `Operation "${name}" already has an agent route ${previous.tool}.${previous.member}; choose either that route or ${route.tool}.${route.member}, not both`,
    );
  const copy = Object.freeze({ ...binding });
  routes.set(copy, Object.freeze(route));
  return copy;
}

/** Publish one contract from a shared package. Each contributor uses its
 * input and output schemas directly; the operation alone parses them. */
export function defineAgentCapability<
  K extends Kind,
  I extends z.ZodObject,
  O extends z.ZodType,
>(options: {
  name: string;
  description: string;
  kind: K;
  input: I;
  output: O;
}): AgentCapability<K, I, O> {
  checkName(options.name, "capability name");
  const tool = `capability_${options.name}`;
  const description = z.string().trim().min(1).parse(options.description);
  const kind = z.enum(["read", "action"]).parse(options.kind);
  const { input, output } = options;
  const family: AgentCapability<K, I, O> = {
    input,
    output,
    bind(member, binding) {
      if (
        binding.definition.input !== input ||
        binding.definition.output !== output
      ) {
        throw new Error(
          `${tool}.${member}: ${kind} "${binding.definition.name}" has different ${binding.definition.input !== input ? "input" : "output"} schemas; use family.input and family.output from the imported capability, not copies`,
        );
      }
      return contribute(kind, binding, { tool, description, member, family });
    },
  };
  return Object.freeze(family);
}

/** Contribute an object-valued read to the agent's existing report catalogue. */
function report<
  B extends Binding<"read", z.ZodObject, z.ZodType<Record<string, unknown>>>,
>(member: string, binding: B): B {
  return contribute("read", binding, {
    tool: "system_analytics",
    description: "Analytics reports",
    member,
    family: report,
  });
}
export const analytics: { readonly report: typeof report } = Object.freeze({
  report,
});

/** Default to the lifecycle step's name. An explicit alias comes first,
 * just as it does for other named contributions. */
export function transition<B extends Binding<"action">>(
  ...args: [binding: B] | [member: string, binding: B]
): B {
  const binding = args.length === 1 ? args[0] : args[1];
  const member = args.length === 1 ? binding.definition.name : args[0];
  const { definition } = binding;
  if (
    !("lifecycle" in definition) ||
    !definition.lifecycle ||
    !("entityType" in definition.input.shape) ||
    !("entityId" in definition.input.shape)
  ) {
    throw new Error(
      `Transition ${member} requires a lifecycle step with entityType and entityId; declare the lifecycle on action "${definition.name}" or leave its binding unwrapped`,
    );
  }
  return contribute("action", binding, {
    tool: "system_transition",
    description: "Move entries through their lifecycle.",
    member,
    family: transition,
  });
}

type NoInput = z.ZodObject<Record<string, never>>;
export function hasOperationInput(input: z.ZodObject): boolean {
  return (
    Object.keys(input.shape).length > 0 ||
    (!!input.def.catchall && !(input.def.catchall instanceof z.ZodNever))
  );
}

function requireEmpty(route: string, binding: Binding<Kind>): void {
  const { input, name } = binding.definition;
  if (hasOperationInput(input))
    throw new Error(
      `${route}: operation "${name}" must take no input; use z.object({}) without a catchall`,
    );
}

function status<
  B extends Binding<"read", NoInput, z.ZodType<{ status: string }>>,
>(member: string, binding: B): B {
  requireEmpty(`system_connections.${member}`, binding);
  return contribute("read", binding, {
    tool: "system_connections",
    description: "Check one connection, including how to connect or reconnect.",
    member,
    family: status,
  });
}
function disconnect<
  B extends Binding<"action", NoInput, z.ZodType<{ disconnected: boolean }>>,
>(member: string, binding: B): B {
  requireEmpty(`system_disconnect.${member}`, binding);
  if (
    !("confirmation" in binding.definition) ||
    !binding.definition.confirmation
  )
    throw new Error(
      `Disconnect ${member} requires confirmation; declare static or prepared confirmation on action "${binding.definition.name}"`,
    );
  return contribute("action", binding, {
    tool: "system_disconnect",
    description: "Disconnect only the named connection after confirmation.",
    member,
    family: disconnect,
  });
}
export const connections: {
  readonly status: typeof status;
  readonly disconnect: typeof disconnect;
} = Object.freeze({ status, disconnect });

/** An Admin-only detail extends the existing capacity report, not its CLI. */
export function capacityDetail<
  B extends Binding<"read", NoInput, z.ZodType<Record<string, unknown>>>,
>(member: string, binding: B): B {
  requireEmpty(`system_capacity.${member}`, binding);
  if (binding.definition.permission !== "admin")
    throw new Error(
      `Capacity detail ${member} requires admin permission; read "${binding.definition.name}" declares ${binding.definition.permission}`,
    );
  return contribute("read", binding, {
    tool: "system_capacity",
    description: "Capacity details",
    member,
    family: capacityDetail,
  });
}
