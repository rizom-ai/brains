// Schemas
export * from "./schemas";

// Types
export type * from "./types";

// Core services
export { EvaluationService } from "./evaluation-service";
export type { EvaluationServiceConfig } from "./evaluation-service";

export { TestRunner } from "./test-runner";
export { MetricCollector } from "./metric-collector";
export { LLMJudge } from "./llm-judge";

// Plugin evaluation support
export { EvalHandlerRegistry } from "./eval-handler-registry";
export { PluginRunner } from "./plugin-runner";
export type { PluginRunnerOptions } from "./plugin-runner";
export { PluginLLMJudge } from "./plugin-llm-judge";
export type { IPluginLLMJudge } from "./plugin-llm-judge";
export { OutputValidator } from "./output-validator";
export { evaluateCriteria } from "./criteria-evaluator";
export type { CriteriaEvaluationResult } from "./criteria-evaluator";

// Remote agent service for connecting to running instances
export { RemoteAgentService } from "./remote-agent-service";
export type { RemoteAgentServiceConfig } from "./remote-agent-service";

// Loaders
export { YAMLLoader } from "./loaders";
export type { YAMLLoaderOptions } from "./loaders/yaml-loader";
export {
  loadEvalConfig,
  resolveEvalSelection,
  resolveEvalConfig,
  shellTestCasesDirectory,
} from "./eval-config-loader";
export { loadPluginEvalConfig, parseEvalYaml } from "./eval-yaml-loader";
export type { EvalYamlConfig, EvalYamlConfigInput } from "./eval-yaml-loader";
export type {
  EvalSelection,
  LoadEvalConfigOptions,
} from "./eval-config-loader";

// Reporters
export { ConsoleReporter, JSONReporter } from "./reporters";
export type { ConsoleReporterOptions } from "./reporters/console-reporter";
export type { JSONReporterOptions } from "./reporters/json-reporter";

// Runner
export { runEvaluations, main as runEvaluationsCLI } from "./run-evaluations";
export type { RunEvaluationsOptions } from "./run-evaluation-types";

// Environment
export { loadEvalEnv } from "./load-eval-env";
export {
  createFakePeerFetch,
  isSafeSeedAgentUrl,
  readSeedPeers,
  SEED_PEER_ADDRESS,
  type FakePeer,
} from "./fake-a2a-peers";
export {
  EVAL_LINK_READER_HOST,
  EVAL_PAGES_DIRECTORY,
  createEvalNetworkFetch,
  evalPagePath,
  evalProviderHosts,
} from "./eval-network";
export {
  bootEvalApp,
  prepareEvalEnvironment,
  serveSeedPeers,
} from "./eval-environment";
export { waitForIndexReadiness, waitForJobsToDrain } from "./eval-settle";
