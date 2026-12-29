import {
  defineAccountSettings,
  capacityDetail,
  connections,
  transition,
  defineAgentCapability,
  type AgentCapability,
  defineDashboardWidget,
  defineAction,
  defineRead,
  defineServicePlugin,
  defineStudioWorkspace,
  defineWorkspaceAction,
  entityLifecycleSchema,
  lifecycleStepsFrom,
  z,
  type AccountSettingsDefinition,
  type AccountSettingsFieldDefinition,
  type AccountSettingsValue,
  type DashboardDigest,
  type DashboardOperatorView,
  type DashboardWidgetDefinition,
  type EntityLifecycle,
  type EntityLifecycleInput,
  type OperatorCaller,
  type OperatorConversation,
  type OperatorQueryReader,
  type OperatorReading,
  type OperatorView,
  type ActionDefinition,
  type ReadDefinition,
  type StudioWorkspaceAsk,
  type StudioWorkspaceDefinition,
  type StudioWorkspaceView,
  type StudioWorkspaceViewBlock,
  type WorkspaceActionConfirmation,
  type WorkspaceActionDefinition,
  type WorkspaceActionFormControl,
  type WorkspaceActionFormDefinition,
  type WorkspaceActionFormFieldDefinition,
  type WorkspaceActionFormFieldMap,
  type WorkspaceActionFormOption,
  type WorkspaceActionResultDefinition,
  type WorkspaceActionResultFieldDefinition,
  type WorkspaceActionResultFieldMap,
  type WorkspacePreparedConfirmation,
} from "@rizom/brain/services";

// Included by the standalone and packed typechecks, not loaded by a brain.

// Account settings, each field described through its own type.
const tokenField: AccountSettingsFieldDefinition = {
  label: "Access token",
  secret: true,
};
const archiveSettings = defineAccountSettings({
  title: "Archive",
  schema: z.object({ token: z.string().min(1) }),
  fields: { token: tokenField },
});
export const archiveSettingsDefinition: AccountSettingsDefinition =
  archiveSettings;
const storedSettings: AccountSettingsValue<typeof archiveSettings> = {
  token: "stored",
};
void storedSettings;

// An action, its form and its result, each written through its own type.
const archiveInput = z.object({
  reason: z.enum(["read", "stale"]),
  note: z.string(),
});
const archiveOutput = z.object({ archived: z.boolean() });
const confirmation: WorkspaceActionConfirmation = { kind: "prepared" };
const archiveReading = defineWorkspaceAction({
  name: "archive-reading",
  label: "Archive reading",
  permission: "trusted",
  confirmation,
  input: archiveInput,
  output: archiveOutput,
});
export const archiveActionDefinition: WorkspaceActionDefinition<
  "archive-reading",
  typeof archiveInput,
  typeof archiveOutput
> = archiveReading;

const reasons: readonly WorkspaceActionFormOption[] = [
  { value: "read", label: "Read" },
  { value: "stale", label: "No longer relevant" },
];
const noteControl: WorkspaceActionFormControl = "textarea";
const reasonField: WorkspaceActionFormFieldDefinition = {
  label: "Why",
  control: "select",
  options: reasons,
};
const formFields: WorkspaceActionFormFieldMap<typeof archiveInput> = {
  reason: reasonField,
  note: { label: "Note", control: noteControl },
};
const form: WorkspaceActionFormDefinition<typeof archiveInput> = {
  submitLabel: "Archive",
  fields: formFields,
};
const archivedField: WorkspaceActionResultFieldDefinition = {
  label: "Archived",
};
const resultFields: WorkspaceActionResultFieldMap<typeof archiveOutput> = {
  archived: archivedField,
};
const result: WorkspaceActionResultDefinition<typeof archiveOutput> = {
  title: "Reading archived",
  fields: resultFields,
};

/** What an operator is asked to confirm, at the revision it was prepared from. */
export function prepareArchive(
  caller: OperatorCaller,
): WorkspacePreparedConfirmation {
  return {
    summary: `${caller.actor.displayName ?? caller.actor.id} archives a reading`,
    revision: caller.permission,
  };
}

/** Where the brain's agent was asked to archive, when it was asked in chat. */
export function archiveAskedIn(
  caller: OperatorCaller,
): OperatorConversation | undefined {
  return caller.conversation;
}

/** Whether a read of the archive is a person's visit to it. */
export function isArchiveVisit(reading: OperatorReading): boolean {
  return reading === "page";
}

const archiveQuery = z.object({ shelf: z.string().optional() });

/** A view written outside the workspace that is handed what it reads. */
function archiveView(
  query: OperatorQueryReader,
): StudioWorkspaceView<typeof archiveReading> {
  const shelf = query.get(archiveQuery).shelf ?? "all";
  const blocks: StudioWorkspaceViewBlock<typeof archiveReading>[] = [
    { type: "text", id: "shelf", label: "Shelf", text: shelf },
    {
      type: "action",
      action: archiveReading,
      input: { reason: "read", note: "" },
      form,
      result,
    },
  ];
  const view: OperatorView<typeof archiveReading> = {
    title: "Archive",
    blocks,
  };
  return view;
}

// A workspace can omit the metadata field and use the default, "status".
const lifecycle: EntityLifecycleInput = {
  entityType: "reading",
  libraryViews: {
    version: 1,
    board: true,
    calendar: { field: "returnBy", label: "Return date" },
  },
  initial: "open",
  states: [
    { id: "open", label: "Open" },
    { id: "archived", label: "Archived" },
  ],
  steps: [
    {
      action: "archive-reading",
      label: "Archive",
      from: ["open"],
      to: "archived",
    },
  ],
};
const parsedLifecycle: EntityLifecycle = entityLifecycleSchema.parse(lifecycle);
export const initialActions = lifecycleStepsFrom(
  parsedLifecycle,
  parsedLifecycle.initial,
).map((step) => step.action);
export const workspaceLifecycle: StudioWorkspaceDefinition["lifecycle"] =
  lifecycle;

export const renderArchive = archiveView;

// A Dashboard widget's digest and view, each written through its own type.
const archiveWidgetData = z.object({ archived: z.number().int() });
export const archiveWidget: DashboardWidgetDefinition<
  "archive",
  typeof archiveWidgetData
> = defineDashboardWidget({
  id: "archive",
  title: "Archive",
  group: "knowledge",
  placement: "sidebar",
  permission: "trusted",
  data: archiveWidgetData,
  digest: ({ data }) => {
    const digest: DashboardDigest = {
      items: [{ label: "Archived", value: String(data.archived) }],
    };
    return digest;
  },
  view: ({ data }) => {
    const view: DashboardOperatorView = {
      blocks: [
        { type: "stats", items: [{ label: "Archived", value: data.archived }] },
      ],
    };
    return view;
  },
});

// A read, its name and schemas written through its own type.
const archiveReadInput = z.object({ limit: z.number().int().default(10) });
const archiveReadOutput = z.object({ archived: z.array(z.string()) });
export const archiveRead: ReadDefinition<
  "archived",
  typeof archiveReadInput,
  typeof archiveReadOutput
> = defineRead({
  name: "archived",
  description: "List the archived entries, newest first.",
  permission: "trusted",
  input: archiveReadInput,
  output: archiveReadOutput,
});

/** What the brain reads about the page, kept outside the workspace. */
const archiveAsk: StudioWorkspaceAsk = { read: archiveRead, input: () => ({}) };

export const archiveWorkspace: StudioWorkspaceDefinition =
  defineStudioWorkspace({
    id: "archive",
    label: "Archive",
    permission: "trusted",
    query: archiveQuery,
    data: z.object({ shelf: z.string() }),
    actions: [archiveReading],
    ask: archiveAsk,
    view: ({ data }) => ({
      title: data.shelf,
      blocks: [{ type: "text", id: "shelf", label: "Shelf", text: data.shelf }],
    }),
  });

// An external package can publish a shared contract without a shell change.
export const archives: AgentCapability<
  "read",
  typeof archiveReadInput,
  typeof archiveReadOutput
> = defineAgentCapability({
  name: "archives",
  description: "List archived entries by collection.",
  kind: "read",
  input: archiveReadInput,
  output: archiveReadOutput,
});
// Export a provider, not a runtime binding with private loader and context types.
export const archiveService = defineServicePlugin(
  { id: "reading-archive", config: z.object({}) },
  {
    operations: (context) => [
      archives.bind(
        "readings",
        archiveRead.bind(context, () => ({ archived: [] })),
      ),
    ],
  },
);
export { capacityDetail, connections, transition };

// An action, its name and schemas written through its own type.
const archiveActionInput = z.object({ id: z.string() });
const archiveActionOutput = z.object({ archived: z.string() });
export const archiveAction: ActionDefinition<
  "archive",
  typeof archiveActionInput,
  typeof archiveActionOutput
> = defineAction({
  name: "archive",
  description: "Archive one entry.",
  permission: "trusted",
  input: archiveActionInput,
  output: archiveActionOutput,
});
