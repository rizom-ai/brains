import {
  createBuiltInStudioWorkspaceRegistration,
  createServicePluginContext,
  instantiatePluginPackageDefinition,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { createMockShell, registerAll } from "@brains/plugins/test";
import { createActionItem } from "@brains/action-items";
import {
  MEMORY_WORKSPACE_ID,
  conversationMemoryPackage,
  registerMemoryWorkspace,
} from "@brains/conversation-memory";

const PRODUCT = {
  conversationId: "visual-product",
  channelId: "discord:guild:product",
  channelName: "product",
  interfaceType: "discord",
};

const person = (
  name: string,
): { identity: { kind: "user"; userId: string }; displayName: string } => ({
  identity: { kind: "user", userId: `usr_${name.toLowerCase()}` },
  displayName: name,
});

function at(day: string): { start: string; end: string } {
  return { start: `${day}T13:58:00.000Z`, end: `${day}T14:02:00.000Z` };
}

/**
 * The pickup's ids name the conversation and the message an entry came
 * from, which is how the page knows what was said in the same stretch.
 */
const KEEP_THE_FIELD = "visual-product-decision-42-1";

/** A short and a long title of each kind, one recorded by hand, one overturned. */
const ENTRIES: ReadonlyArray<{
  id: string;
  entityType: "decision" | "insight";
  title: string;
  text: string;
  created: string;
  metadata: Record<string, unknown>;
}> = [
  {
    id: KEEP_THE_FIELD,
    entityType: "decision",
    title: "Keep the company field on the sign-up form",
    text: "Invoicing needs the company name, so the field stays. It becomes optional for freelancers.",
    created: "2026-11-28T14:02:00.000Z",
    metadata: {
      ...PRODUCT,
      timeRange: at("2026-11-28"),
      status: "active",
      decidedBy: [person("Jo"), person("Niels")],
    },
  },
  {
    id: "visual-product-insight-40-1",
    entityType: "insight",
    title: "The mail server dropped last week's sign-ups",
    text: "Confirmation mails bounced all week, so people who signed up never got in. It was not the form.",
    created: "2026-11-28T13:48:00.000Z",
    metadata: {
      ...PRODUCT,
      timeRange: at("2026-11-27"),
      status: "active",
      statedBy: [person("Niels")],
    },
  },
  {
    id: "newsletter-every-two-weeks",
    entityType: "decision",
    title: "Send the newsletter every two weeks",
    text: "Weekly took a full day. From December it goes out every other Thursday.",
    created: "2026-11-26T10:00:00.000Z",
    metadata: {
      ...PRODUCT,
      timeRange: at("2026-11-26"),
      status: "active",
      decidedBy: [person("Niels")],
    },
  },
  {
    id: "no-discount-codes",
    entityType: "decision",
    title: "No discount codes before the January launch",
    text: "Early sign-ups get the founder rate instead, which needs no code.",
    created: "2026-11-25T09:30:00.000Z",
    metadata: { status: "active" },
  },
  {
    id: "drop-the-company-field",
    entityType: "decision",
    title: "Drop the company field from the sign-up form",
    text: "Freelancers have no company name to give.",
    created: "2026-11-24T14:02:00.000Z",
    metadata: {
      ...PRODUCT,
      timeRange: at("2026-11-24"),
      status: "superseded",
      supersededBy: KEEP_THE_FIELD,
      decidedBy: [person("Jo"), person("Niels")],
    },
  },
];

/** The reader was last here on the 27th and comes back on the 28th. */
const LAST_VISIT = "2026-11-27T12:00:00.000Z";
const THIS_VISIT = "2026-11-28T15:00:00.000Z";

/**
 * Seed decisions and insights, then read the production Memory workspace as
 * a member who has been here before, so what was recorded since is new.
 */
export async function createMemoryFixture(): Promise<
  (query: Record<string, string>) => Promise<unknown>
> {
  const shell = createMockShell();
  await registerAll(
    shell,
    instantiatePluginPackageDefinition(
      conversationMemoryPackage,
      {},
      { name: "@brains/conversation-memory", version: "0.0.0" },
      { pluginId: "conversation-memory" },
    ),
  );
  const entityService = shell.getEntityService();
  for (const entry of ENTRIES) {
    await entityService.createEntity({
      entity: {
        id: entry.id,
        entityType: entry.entityType,
        visibility: "shared",
        content: `# ${entry.title}\n\n${entry.text}`,
        metadata: entry.metadata,
        created: entry.created,
        updated: entry.created,
      },
    });
  }
  // The work taken on in the same stretch of conversation as the decision.
  await createActionItem(
    { entityService, visibility: "shared" },
    {
      id: "visual-product-message-43-1",
      projected: true,
      title: "Fix bounce handling on the mail server",
      text: "Fix bounce handling on the mail server.",
      actor: { kind: "user", userId: "usr_niels" },
      actorName: "Niels",
      assignee: { name: "Niels", id: "user:usr_niels" },
      origin: {
        kind: "conversation",
        conversationId: PRODUCT.conversationId,
        interfaceType: "discord",
        channelId: PRODUCT.channelId,
      },
    },
  );
  // The fixture brain has no index: a search finds the entries about the
  // company field, the overturned decision as the best match.
  const found = (
    await Promise.all(
      ["drop-the-company-field", KEEP_THE_FIELD].map((id) =>
        entityService.getEntity({
          entityType: "decision",
          id,
          visibilityScope: "restricted",
        }),
      ),
    )
  ).flatMap((entity, index) =>
    entity ? [{ entity, score: 1 - index / 10, excerpt: "" }] : [],
  );
  Object.assign(entityService, { search: async () => found });
  const context = createServicePluginContext(shell, "conversation-memory");
  let registration: StudioWorkspaceRegistration | undefined;
  let clock = LAST_VISIT;
  await registerMemoryWorkspace(
    {
      studio: {
        isAvailable: () => true,
        source: (input) =>
          createBuiltInStudioWorkspaceRegistration({ ...input, context }),
        register: async (registered): Promise<string> => {
          registration = { ...registered, pluginId: "conversation-memory" };
          return `/studio/workspaces/${MEMORY_WORKSPACE_ID}`;
        },
        unregister: async () => true,
      },
      classRuntimeState: shell.getRuntimeState(),
      assignableMembers: async () => [],
    },
    { entityService },
    { now: () => new Date(clock) },
  );
  const workspace = registration;
  if (!workspace) throw new Error("Memory fixture did not register");
  const actor: StudioWorkspaceActor = {
    interfaceType: "studio",
    userId: "visual-admin",
    actor: { kind: "user", userId: "visual-admin" },
    userPermissionLevel: "admin",
    visibilityScope: "restricted",
    isAnchor: false,
  };
  await workspace.dataProvider(actor, {});
  clock = THIS_VISIT;
  return (query) => workspace.dataProvider(actor, query);
}
