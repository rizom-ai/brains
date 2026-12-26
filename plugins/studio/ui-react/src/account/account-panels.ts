/**
 * The parts of the Account every brain has, as its page and the account menu
 * both name them: `query` is the address of each.
 */
export const ACCOUNT_PANELS = {
  security: { query: "security", icon: "security", label: "Security" },
  identities: {
    query: "identities",
    icon: "identities",
    label: "Connected accounts",
  },
  apps: { query: "apps", icon: "apps", label: "Apps & devices" },
} as const;
