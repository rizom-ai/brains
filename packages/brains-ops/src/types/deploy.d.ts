export interface EnvSchemaEntry {
  key: string;
  required: boolean;
  sensitive: boolean;
}

export function prepareDeployHost(options: {
  rootDir: string;
  directory: string;
  identityFile: string;
  instanceName: string;
  project: string;
  token: string;
  privateEnrollment?: string;
  fetchImpl?: (url: string, init: RequestInit) => Promise<Response>;
}): Promise<{ serverId: number; serverIp: string; configPath: string }>;

export function readJsonResponse(
  response: Response,
  label: string,
): Promise<unknown>;

export function parseEnvFile(filePath: string): Record<string, string>;

export function parseEnvSchema(
  content: string,
  options?: { skipSections?: Set<string> },
): EnvSchemaEntry[];

export function parseEnvSchemaFile(
  filePath: string,
  options?: { skipSections?: Set<string> },
): EnvSchemaEntry[];

export function requireEnv(name: string): string;

export function writeGitHubOutput(key: string, value: string): void;

export function writeGitHubEnv(key: string, value: string): void;
