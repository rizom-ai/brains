import {
  defineBundle,
  type CapabilityBundleDefinition,
} from "@brains/app/instance-overrides";
import {
  publishingAgentInstructions,
  publishingBundleConfig,
  teamAgentInstructions,
  teamBundleConfig,
  trustedContentEntityActions,
} from "./bundle-policy";

export { CANONICAL_BUNDLE_CONTRACT } from "./bundle-contract";

export const CORE_BUNDLE_ID = "core";
export const MEDIA_BUNDLE_ID = "media";
export const AUTOMATION_BUNDLE_ID = "automation";
export const WEB_BUNDLE_ID = "web";
export const CHAT_BUNDLE_ID = "chat";
export const SITE_BUNDLE_ID = "site";
export const PUBLISHING_BUNDLE_ID = "publishing";
export const FEDERATION_BUNDLE_ID = "federation";
export const TEAM_BUNDLE_ID = "team";
export const MATRIX_BUNDLE_ID = "matrix";

export const coreBundle: CapabilityBundleDefinition = defineBundle({
  id: CORE_BUNDLE_ID,
  members: [
    "profile",
    "prompt",
    "conflict",
    "style-guide",
    "directory-sync",
    "note",
    "refined-note",
    "link",
    "topics",
    "unified-inbox",
    "mcp",
    "a2a",
    "agents",
  ],
  evalDisable: ["mcp"],
});

export const mediaBundle: CapabilityBundleDefinition = defineBundle({
  id: MEDIA_BUNDLE_ID,
  members: ["document", "image"],
});

export const automationBundle: CapabilityBundleDefinition = defineBundle({
  id: AUTOMATION_BUNDLE_ID,
  members: ["playbooks", "onboarding"],
});

export const webBundle: CapabilityBundleDefinition = defineBundle({
  id: WEB_BUNDLE_ID,
  members: [
    "auth-service",
    "admin",
    "dashboard",
    "studio",
    "comment",
    "webdav",
    "public-spend",
  ],
  // The runtime serves the web surface, health, the built site and the drive
  // over HTTP; the drive signs people in through auth-service. Public spend
  // holds the budget public Ask and the Paperstage editor spend from.
  http: true,
  config: [{ member: "dashboard", value: { routePath: "/" } }],
  permissions: [
    {
      member: "mcp",
      config: { rules: [{ pattern: "mcp:http", level: "public" }] },
    },
    {
      member: "studio",
      config: {
        entityActions: {
          "grouping-definitions": {
            create: "admin",
            update: "admin",
            delete: "admin",
            publish: "never",
          },
        },
      },
    },
  ],
  evalDisable: ["dashboard"],
});

export const chatBundle: CapabilityBundleDefinition = defineBundle({
  id: CHAT_BUNDLE_ID,
  members: [
    "chat",
    "web-chat",
    "ask-content",
    "email",
    "notifications",
    "conversation-memory",
    "faq",
  ],
  permissions: [
    {
      member: "chat",
      config: { rules: [{ pattern: "discord:*", level: "public" }] },
    },
    {
      member: "web-chat",
      config: { rules: [{ pattern: "web-chat:*", level: "admin" }] },
    },
  ],
  evalDisable: ["chat", "web-chat", "email", "faq"],
});

export const siteBundle: CapabilityBundleDefinition = defineBundle({
  id: SITE_BUNDLE_ID,
  members: [
    "site-info",
    "site-content",
    "site-builder",
    "form",
    "translation",
    "analytics",
  ],
  config: [
    {
      member: "dashboard",
      value: { routePath: "/dashboard" },
      overrides: WEB_BUNDLE_ID,
    },
  ],
});

export const publishingBundle: CapabilityBundleDefinition = defineBundle({
  id: PUBLISHING_BUNDLE_ID,
  members: [
    "blog",
    "series",
    "portfolio",
    "decks",
    "pamphlet",
    "content-pipeline",
    "social-media",
    // Videos are kept for the social posts that go out with them.
    "video",
    "newsletter",
    "stock-photo",
  ],
  config: publishingBundleConfig,
  agentInstructions: publishingAgentInstructions,
});

export const federationBundle: CapabilityBundleDefinition = defineBundle({
  id: FEDERATION_BUNDLE_ID,
  // Both directions: the brain publishes itself, and points to what other
  // brains publish. The lexicon registry is the authority's alone, added by
  // the one brain that serves it.
  members: ["atproto", "references"],
  evalDisable: ["atproto"],
});

export const teamBundle: CapabilityBundleDefinition = defineBundle({
  id: TEAM_BUNDLE_ID,
  members: [],
  config: teamBundleConfig,
  permissions: [
    {
      member: "note",
      config: { entityActions: { note: trustedContentEntityActions } },
    },
    {
      member: "refined-note",
      config: {
        entityActions: { "refined-note": trustedContentEntityActions },
      },
    },
    {
      member: "link",
      config: { entityActions: { link: trustedContentEntityActions } },
    },
    {
      member: "image",
      config: { entityActions: { image: trustedContentEntityActions } },
    },
    {
      member: "docs",
      config: { entityActions: { doc: trustedContentEntityActions } },
    },
    {
      member: "conversation-memory",
      config: {
        entityActions: {
          decision: trustedContentEntityActions,
          insight: trustedContentEntityActions,
          "action-item": trustedContentEntityActions,
        },
      },
    },
    {
      member: "mcp",
      config: { rules: [{ pattern: "mcp:http", level: "admin" }] },
      overrides: WEB_BUNDLE_ID,
    },
  ],
  agentInstructions: teamAgentInstructions,
});

/**
 * The brain's own Matrix homeserver, fronted at its domain. The chat bundle's
 * interface talks on it as the brain's bot.
 */
export const matrixBundle: CapabilityBundleDefinition = defineBundle({
  id: MATRIX_BUNDLE_ID,
  members: ["matrix-server"],
  http: true,
  permissions: [
    {
      member: "chat",
      config: { rules: [{ pattern: "matrix:*", level: "public" }] },
    },
  ],
});

export const canonicalBundles: CapabilityBundleDefinition[] = [
  coreBundle,
  mediaBundle,
  automationBundle,
  webBundle,
  chatBundle,
  siteBundle,
  publishingBundle,
  federationBundle,
  matrixBundle,
  teamBundle,
];
