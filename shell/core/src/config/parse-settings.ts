import { KEY_PROVIDER_IDS, keyEnvVar } from "@brains/ai-service";
import { InvalidSettingsError, type InvalidSetting } from "@brains/utils/error";
import type { z } from "@brains/utils/zod";

type SettingName = Pick<InvalidSetting, "name" | "inBrainYaml">;

const inBrainYaml = (name: string): SettingName => ({
  name,
  inBrainYaml: true,
});
const environmentVariable = (name: string): SettingName => ({
  name,
  inBrainYaml: false,
});

/**
 * Where an operator sets each configuration field that is not a brain.yaml key
 * of the same name. App and shell configuration share the table; a field's
 * nested values belong to it.
 */
const SETTING_NAMES: ReadonlyMap<string, SettingName> = new Map([
  ["encryptionKey", environmentVariable("BRAIN_ENCRYPTION_KEY")],
  ...KEY_PROVIDER_IDS.map(
    (id) =>
      [`ai.providerKeys.${id}`, environmentVariable(keyEnvVar(id))] as const,
  ),
  ["ai.modelRuntimeUrl", inBrainYaml("modelRuntime.url")],
  ["ai.prepareAnchorChat", inBrainYaml("modelRuntime.prepareAnchorChat")],
  ["database.url", inBrainYaml("database")],
  ["deployment.domain", inBrainYaml("domain")],
  ["deployment.ports.production", inBrainYaml("port")],
  ["http.port", inBrainYaml("port")],
  ["logging.file", inBrainYaml("logFile")],
  ["logging.level", inBrainYaml("logLevel")],
  ["profileKind", inBrainYaml("kind")],
  ["siteBaseUrl", inBrainYaml("domain")],
]);

function settingName(path: readonly PropertyKey[]): SettingName {
  const field = path.map(String).join(".");
  // The models are top-level keys of brain.yaml.
  return (
    SETTING_NAMES.get(field) ??
    inBrainYaml(field.replace(/^ai\./, "") || "(root)")
  );
}

/** Parse configuration, refusing it in the operator's terms. */
export function parseSettings<S extends z.ZodType>(
  schema: S,
  input: unknown,
): z.output<S> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  throw new InvalidSettingsError(
    result.error.issues.map(({ path, message }) => ({
      ...settingName(path),
      message,
    })),
    { cause: result.error },
  );
}
