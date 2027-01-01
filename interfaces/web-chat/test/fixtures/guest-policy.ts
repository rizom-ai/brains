import type { EnabledGuestPolicy } from "../../src/guest-policy";

// Every visitor in these tests comes from one network, so its limits are out
// of reach; guest-network.test.ts holds the real ones.
// Test policy only; no production defaults or launch approval.
export const testGuestPolicy: EnabledGuestPolicy = {
  enabled: true,
  origin: "https://brain.test",
  issuance: {
    requestsPerMinute: 30,
    requestsPerDay: 100,
    maxStoredCredentials: 100,
    networkCredentials: 100,
  },
  limits: {
    messageCharacters: 4000,
    userTurns: 20,
    requestsPerMinute: 5,
    requestsPerDay: 20,
    networkRequestsPerHour: 1000,
    networkRequestsPerDay: 1000,
    networkConcurrency: 1000,
    globalRequestsPerMinute: 30,
    globalRequestsPerDay: 100,
    globalConcurrency: 4,
    requestTimeoutSeconds: 90,
  },
  retention: { idleSeconds: 86400, maxAgeSeconds: 604800 },
  budget: {
    dailyUsd: 10,
    maxTurnUsd: 0.1,
    networkHourlyShare: 1,
    networkDailyShare: 1,
  },
  usageRecord: {
    maxRecords: 100,
    maxDenialRecords: 100,
    retentionSeconds: 604800,
    questionBytes: 16000,
    maxStoredBytes: 1_000_000,
  },
  disclosure: {
    provider: "Test provider",
    notice:
      "Messages reach this Brain and its AI provider. Do not share sensitive information.",
    deletionLimitations: "Provider and security-log retention are separate.",
  },
};
