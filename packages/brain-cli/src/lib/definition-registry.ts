import type { BrainDefinition } from "@brains/app";
import type { BrainDefinition as DeclarativeBrainDefinition } from "@brains/sdk";
import type { BrainYamlConfig } from "./brain-yaml";

/** A definition `brain.yaml` can name: the bundled one or a scoped package's. */
export type LoadableBrainDefinition =
  BrainDefinition | DeclarativeBrainDefinition;

/** A declarative brain with an interface has its routes served over HTTP. */
async function withRuntimeOwnedInterfaceHost(
  definition: DeclarativeBrainDefinition,
): Promise<BrainDefinition> {
  const { normalizeDeclarativeBrainDefinition } = await import("@brains/app");
  const normalized = normalizeDeclarativeBrainDefinition(definition);
  return definition.plugins.some(
    ({ definition: plugin }) => plugin.family === "interface",
  )
    ? { ...normalized, http: true }
    : normalized;
}

/**
 * The bundled canonical definition, or what loads it. A loader keeps the
 * brain's whole module graph out of a process that never boots it: the
 * supervisor, and every command that is not `start`.
 */
let canonicalDefinition:
  BrainDefinition | (() => Promise<BrainDefinition>) | undefined;

/** Install the one bundled canonical definition, or its loader, during package startup. */
export function setCanonicalDefinition(
  definition: BrainDefinition | (() => Promise<BrainDefinition>),
): void {
  canonicalDefinition = definition;
}

export async function getCanonicalDefinition(): Promise<BrainDefinition> {
  if (!canonicalDefinition) {
    throw new Error("Canonical brain definition is not registered");
  }
  if (typeof canonicalDefinition === "function") {
    canonicalDefinition = await canonicalDefinition();
  }
  return canonicalDefinition;
}

export function hasCanonicalDefinition(): boolean {
  return canonicalDefinition !== undefined;
}

function isRuntimeBrainDefinition(value: unknown): value is BrainDefinition {
  return (
    value !== null &&
    typeof value === "object" &&
    "capabilities" in value &&
    Array.isArray(value.capabilities) &&
    "interfaces" in value &&
    Array.isArray(value.interfaces)
  );
}

/** Load the bundled canonical definition or an explicitly scoped external one. */
export async function loadDefinition(
  name: string,
): Promise<LoadableBrainDefinition> {
  if (name === "brain") return getCanonicalDefinition();
  const { isDeclarativeBrainDefinition, registerBrainDefinitionPackages } =
    await import("@brains/app");
  const module = await import(name);
  const definition: unknown = module.default;
  if (
    !isRuntimeBrainDefinition(definition) &&
    !isDeclarativeBrainDefinition(definition)
  ) {
    throw new Error(
      `Brain definition package "${name}" has no valid default definition export`,
    );
  }
  await registerBrainDefinitionPackages(name, definition, process.cwd());
  return isDeclarativeBrainDefinition(definition)
    ? withRuntimeOwnedInterfaceHost(definition)
    : definition;
}

/** Only boot needs a model. Offline commands can still inspect a definition without one. */
export async function loadDefinitionForBoot(config: BrainYamlConfig): Promise<{
  definition: LoadableBrainDefinition;
  model: string;
}> {
  const definition = await loadDefinition(config.brain);
  const model = config.model ?? definition.model;
  if (!model?.trim()) {
    throw new Error(
      'No AI model configured. Set "model" in defineBrain() or brain.yaml.',
    );
  }
  return { definition, model };
}

export function resetCanonicalDefinition(): void {
  canonicalDefinition = undefined;
}
