import {
  instantiatePluginPackageDefinition,
  type Plugin,
} from "@brains/plugins";
import {
  assessmentConfigSchema,
  assessmentGapsPackage,
  derivedSwotPackage,
  swotPackage,
  type AssessmentConfigInput,
} from "../src";
import packageJson from "../package.json";

/** The assessment capability's plugins, as the canonical brain installs them. */
export function createAssessmentPlugins(
  config: AssessmentConfigInput = {},
): Plugin[] {
  const { enableSwotDerivation } = assessmentConfigSchema.parse(config);
  const metadata = { name: packageJson.name, version: packageJson.version };
  return instantiatePluginPackageDefinition(
    enableSwotDerivation ? derivedSwotPackage : swotPackage,
    {},
    metadata,
    { pluginId: "swot" },
  );
}

/** What tells other plugins of the assessment's gaps. */
export function createAssessmentGapsPlugins(): Plugin[] {
  return instantiatePluginPackageDefinition(
    assessmentGapsPackage,
    {},
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "assessment-gaps" },
  );
}
