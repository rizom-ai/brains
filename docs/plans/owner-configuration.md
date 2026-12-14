# Owner configuration for a running Brain

## Status

Approved direction. Start with the shared foundation and Discord. Installation and publication of plugin packages are separate decisions.

## Product contract

Once a Brain is running, its owner should be able to operate approved capabilities without access to its infrastructure. A self-hoster can be both owner and operator. On a managed Brain these roles can belong to different people.

- **Operator:** installs and upgrades trusted code, selects available capabilities, provisions services, encryption keys, storage and recovery, sets policy and can retain control of connections. Existing deployment settings remain authoritative. Never rewrite deployment files from Studio.
- **Owner:** manages shared connections, channels, automation, audiences, publication, approved AI choices and budgets within those limits. Show who manages each setting and distinguish saved intent from verified operation.
- **Individual:** owns personal consents, identities, sessions, devices and account settings. A shared bot must not silently inherit a personal grant or depend on its installing admin remaining a member.

## Delivery sequence

1. **Foundation.** Reuse existing schemas, persistence, encryption, authorization and Studio conventions. A declaration should identify the setting, owner, validation, sensitive values and application behavior. Keep a single authority per setting. Reject stale changes and fail closed without a key. Record changes without secrets. Never put credentials in content, chat, generic workspace actions, traces or logs. Retain the small public SDK surface.
2. **Discord.** Show availability, operator ownership and effective status. Guide the owner through the external app, intent and invite. Verify the bot before accepting credentials. Let the owner choose channels, mentions, DMs, threads and link capture explicitly, test, rotate and disconnect. Keep existing operator-managed deployments working. Reject a failed change without losing a working connection or disturbing Slack or Matrix. Coordinate web and worker behavior and survive a restart. A controlled restart is acceptable where necessary; don't require arbitrary plugin hot-loading.
3. **Other integrations.** Apply the proven pattern to Slack, Matrix, mail, newsletters and publishing. Keep server provisioning, sender verification and personal OAuth grants distinct from shared settings. Migrate one integration at a time with explicit transfer of authority, not silent overrides.
4. **Capability management.** Let owners enable or pause approved capabilities with clear prerequisites, permissions, data and queued-work consequences. Never install executable packages through chat or Studio. Keep policy changes such as team access explicit. Expose only safe, authorized operations to the assistant.

## Acceptance and remaining decisions

Exercise a clean self-hosted instance and an operator-managed instance. Check missing and wrong keys, denied callers, secret redaction, invalid replacements, concurrent writes, restart, disconnect, existing YAML and environment settings, unrelated connections, web/worker ownership and recovery. Verify Studio on desktop and mobile. Use simulated providers until a live trial is authorized. Do not claim delivery from a configuration save or infer a connected bot from bundle membership.

Decide further abstractions from the second real integration. A hosted Discord application or credential broker, provider-backed trials and changes to visibility defaults are outside this work.
