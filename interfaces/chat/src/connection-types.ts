import type {
  ConnectionField,
  ConnectionType,
} from "@brains/contracts/owner-connection";

const behavior: ConnectionField[] = [
  {
    kind: "toggle",
    key: "requireMention",
    label: "Require a mention",
    checked: true,
    hint: "Shared spaces can still record messages when replies require a mention.",
  },
  {
    kind: "toggle",
    key: "allowDMs",
    label: "Allow direct messages",
    hint: "Direct messages are outside the selected channels or rooms.",
  },
  {
    kind: "toggle",
    key: "captureUrls",
    label: "Capture links without a mention",
    enabledBy: "requireMention",
  },
];
const teamChannels: ConnectionField = {
  kind: "list",
  key: "teamChannels",
  label: "Team channel IDs",
  optional: true,
  hint: "Channels only your team can read. Here the brain may use what is shared with the team; in every other channel it keeps to what is public. Leave empty to use the brain's configured spaces.",
};
const messaging = { kind: "connection", group: "Messaging" } as const;
export const discordType: ConnectionType = {
  ...messaging,
  id: "discord",
  title: "Discord",
  description: "Bring a bot into selected Discord channels.",
  limit: 10,
  guidance:
    "Create a bot in the Discord Developer Portal, enable Message Content Intent and invite it with read history, send and thread permissions. Each connection needs its own bot and channels.",
  fields: [
    { kind: "secret", key: "botToken", label: "Bot token" },
    {
      kind: "list",
      key: "allowedChannels",
      label: "Channel IDs",
      hint: "Turn on Developer Mode, then right-click a channel and choose Copy Channel ID. Enter up to 20 IDs, separated by commas.",
    },
    teamChannels,
    ...behavior,
    {
      kind: "toggle",
      key: "useThreads",
      label: "Reply in threads",
      checked: true,
    },
  ],
};
export const slackType: ConnectionType = {
  ...messaging,
  id: "slack",
  title: "Slack",
  description: "Chat with your Brain in a Slack workspace.",
  limit: 1,
  guidance:
    "Enable Socket Mode and event subscriptions. Use tokens from the same Slack app. Invite the bot to each channel. Testing checks both tokens and membership, not event delivery.",
  fields: [
    { kind: "secret", key: "botToken", label: "Bot token (xoxb-)" },
    { kind: "secret", key: "appToken", label: "App token (xapp-)" },
    {
      kind: "list",
      key: "allowedChannels",
      label: "Channel IDs",
      hint: "Enter up to 20 IDs such as C0123456789, separated by commas.",
    },
    teamChannels,
    ...behavior,
  ],
};
export const matrixType: ConnectionType = {
  ...messaging,
  id: "matrix",
  title: "Matrix",
  description: "Join conversations in selected Matrix rooms.",
  limit: 1,
  guidance:
    "Join the rooms first with the dedicated bot on the approved homeserver. Testing signs in temporarily, checks membership and signs out.",
  fields: [
    { kind: "password", key: "password", label: "Bot password" },
    {
      kind: "list",
      key: "allowedChannels",
      label: "Room IDs",
      hint: "Enter up to 20 IDs such as !room:example.org, separated by commas.",
    },
    ...behavior,
  ],
};
