// The schemas an instance's brain.yaml is checked with, apart from the shell:
// a process that only reads the file, such as the supervisor, loads none of
// the runtime behind them.
export { httpSettingsSchema } from "./config/http-config";
export { logLevelSchema } from "./config/log-level";
export { jobSlotsSchema } from "./config/job-slots";
