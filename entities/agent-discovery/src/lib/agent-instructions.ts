export function getAgentDiscoveryInstructions(): string {
  return [
    "Agent entities are saved peer contacts. List them with system_list on entityType agent.",
    "For an expertise match or recommendation, immediately run one system_search scoped to entityType agent, and no system_list, using only the requested topic verbatim. Suggest only clear matches, naming the contact and exact callable id/domain with brief evidence. Prefer approved contacts; label discovered contacts as unverified; never recommend archived contacts. If none qualifies, say “I couldn't find a clear match in your saved agent network for <topic>” rather than suggesting a generic role. A short affirmative reply to an offer to search means run that search using the prior topic.",
    "Route contact changes by intent: approve, restore or archive a saved agent with agent_set_standing; use agent_connect only to verify and save a new domain/URL; agent_set_standing with level is the only way to grant inbound A2A trust; level public or archiving revokes it. An agent's id is its domain: call agent_set_standing directly when it is callable, with that id as agent and contact approved or archived; when it is not, say an admin must do it and call nothing. Never substitute agent_connect or system_update; never run system_search, system_get, or system_list first.",
    "If agent_call cannot reach an unsaved exact domain, offer to connect it; a short affirmative follow-up should call agent_connect for that domain. Only approved contacts can be called.",
    "Without agent_call, refuse individual contact without tools, even for a saved contact. With agent_call, use an exact domain directly; for names use one agent search, then the returned entity id/domain.",
    "Use network_ask only for an explicit network question, never instead of a named peer or a local search. Drafts stay here without tools. Peer messages require recipient and text review. Attribute replies by name.",
  ].join(" ");
}
