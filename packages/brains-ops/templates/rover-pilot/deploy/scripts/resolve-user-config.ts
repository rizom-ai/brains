import { readFileSync } from "node:fs";

import { derivePreviewDomain, loadPilotRegistry } from "@rizom/ops";

import {
  ghcrImageRepository,
  parseEnvFile,
  requireEnv,
  runtimeImageTag,
  sitePackagesFor,
  writeGitHubOutput,
} from "./helpers";

const handle = requireEnv("HANDLE");
const envPath = `users/${handle}/.env`;
const brainYamlPath = `users/${handle}/brain.yaml`;

const envEntries = parseEnvFile(envPath);
const repository = process.env["GITHUB_REPOSITORY"] ?? "";
const repositoryOwner = repository.split("/")[0] ?? "";

const brainYaml = readFileSync(brainYamlPath, "utf8");
const domainMatch = brainYaml.match(/^domain:\s*(.+)$/m);
const brainDomain = domainMatch?.[1]?.trim().replace(/^['"]|['"]$/g, "") ?? "";
if (!brainDomain) {
  throw new Error(`Missing domain in ${brainYamlPath}`);
}

// The models the runtime beside the brain serves: brain.yaml's local:
// models, unprefixed. None means the deploy runs no runtime.
const localModels = [
  ...new Set(
    [
      ...brainYaml.matchAll(
        /^(?:embeddingModel|answerModel|visionModel|model):\s*['"]?local:([^'"\s]+)/gm,
      ),
    ]
      .map((match) => match[1] ?? "")
      .filter(Boolean),
  ),
].join(",");

// The brain's own Matrix homeserver runs beside it with the matrix bundle.
const bundlesBlock =
  brainYaml.match(/^bundles:\s*\n((?:\s+-\s*.+\n?)+)/m)?.[1] ?? "";
const matrixEnabled = [...bundlesBlock.matchAll(/-\s*['"]?([\w-]+)/g)].some(
  (match) => match[1] === "matrix",
);

const registry = await loadPilotRegistry(process.cwd());
const user = registry.users.find((entry) => entry.handle === handle);
if (!user) {
  throw new Error(`Unknown user handle: ${handle}`);
}
const previewDomain = derivePreviewDomain(brainDomain, {
  sharedDomain: registry.pilot.domainSuffix,
});
const sharedZoneId = process.env["CF_ZONE_ID"] ?? "";
const cloudflareZoneId = user.cloudflareZoneId ?? sharedZoneId;
const sharedDomain = registry.pilot.domainSuffix
  .replace(/^\./, "")
  .toLowerCase();
// The shared wildcard covers team.example.org, not www.team.example.org.
// A handle override doesn't change that. The apex and delegated zones keep www.
const wwwDomain =
  cloudflareZoneId === sharedZoneId &&
  brainDomain.toLowerCase().endsWith(`.${sharedDomain}`)
    ? ""
    : `www.${brainDomain}`;

const brainVersion = envEntries["BRAIN_VERSION"] ?? "";

// Build and Deploy share one tag function: an instance runs the immutable
// image named by its Brain version and its own site pins. The generated env
// names the same image; a disagreement means the registry moved under it.
const imageTag = runtimeImageTag(
  brainVersion,
  sitePackagesFor(user.siteOverride),
);
const generatedTag = envEntries["IMAGE_TAG"];
if (generatedTag && generatedTag !== imageTag) {
  throw new Error(
    `${envPath} names ${generatedTag} but the registry resolves ${imageTag}; reconcile first`,
  );
}

const outputs: Record<string, string> = {
  brain_version: brainVersion,
  content_repo: envEntries["CONTENT_REPO"] ?? "",
  brain_domain: brainDomain,
  preview_domain: previewDomain,
  www_domain: wwwDomain,
  cloudflare_zone_id: cloudflareZoneId,
  brain_yaml_path: brainYamlPath,
  instance_name: `rover-${handle}`,
  image_repository: ghcrImageRepository(repository),
  image_tag: imageTag,
  registry_username: repositoryOwner,
  local_models: localModels,
  matrix_enabled: String(matrixEnabled),
};

const required = ["brain_version", "registry_username"];
for (const key of required) {
  if (!outputs[key]) {
    throw new Error(`Missing ${key} (derived from ${envPath})`);
  }
}

for (const [key, value] of Object.entries(outputs)) {
  writeGitHubOutput(key, value);
}
