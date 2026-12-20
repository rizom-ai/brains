import { readFileSync } from "node:fs";
import { parseEnvSchema } from "./helpers";

const envSchemaPath = ".env.schema";
const schema = parseEnvSchema(readFileSync(envSchemaPath, "utf8"));
const requiredKeys = schema
  .filter((entry) => entry.required && entry.key !== "BWS_ACCESS_TOKEN")
  .map((entry) => entry.key);

const missing: string[] = [];
for (const key of requiredKeys) {
  if (!process.env[key]) {
    missing.push(key);
  }
}

const discordKeys = [
  "DISCORD_BOT_TOKEN",
  "DISCORD_PUBLIC_KEY",
  "DISCORD_APPLICATION_ID",
];
if (discordKeys.some((key) => process.env[key])) {
  for (const key of discordKeys) {
    if (!process.env[key]) missing.push(key);
  }
}

if (missing.length > 0) {
  const gitHint = missing.includes("GIT_SYNC_TOKEN")
    ? "\nFor Git sync, set GIT_SYNC_TOKEN to a token with read and write access to the content repository."
    : "";
  throw new Error(`Missing required secrets: ${missing.join(", ")}${gitHint}`);
}
