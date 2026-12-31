import { SdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import {
  studioAttentionItemSchema,
  studioWorkspaceRegistrationSchema,
  type StudioAttentionItem,
  type StudioWorkspaceActor,
  type StudioWorkspaceAgentSurface,
  type StudioWorkspaceAskSurface,
  type StudioWorkspaceReading,
  type StudioWorkspaceRegistration,
} from "../contracts/studio-workspace-contracts";
import type { UserPermissionLevel } from "@brains/templates";
import type { StudioWorkspaceDescriptor } from "../types/studio-workspace";
import type { StudioSection } from "../contracts/studio-workspace-contracts";

export interface StoredStudioWorkspace extends Omit<
  StudioWorkspaceDescriptor,
  "entityTypes" | "section" | "asks"
> {
  /** The section the registration named; descriptors default it to Brain. */
  section?: StudioWorkspaceDescriptor["section"];
  /** Static, user-facing discovery text. Never sourced from workspace data. */
  keywords?: readonly string[];
  permission: UserPermissionLevel;
  entityTypes: NonNullable<StudioWorkspaceRegistration["entityTypes"]>;
  libraryProvider?: StudioWorkspaceRegistration["libraryProvider"];
  accessHandler: StudioWorkspaceRegistration["accessHandler"];
  dataProvider: StudioWorkspaceRegistration["dataProvider"];
  actionHandler?: StudioWorkspaceRegistration["actionHandler"];
  badgeProvider?: StudioWorkspaceRegistration["badgeProvider"];
  attentionProvider?: StudioWorkspaceRegistration["attentionProvider"];
  paletteActions?: StudioWorkspaceRegistration["paletteActions"];
  /** What the brain reads for a question about the page. */
  ask?: StudioWorkspaceAskSurface;
  /** What the brain's agent reads and runs here; none when it may not. */
  agent?: StudioWorkspaceAgentSurface;
}

/** An action a caller may run from ⌘K, with the page that offers it. */
export interface StudioPaletteWorkspaceAction {
  workspaceId: string;
  workspaceLabel: string;
  name: string;
  label: string;
  /** It needs input or a confirmation: ⌘K opens its page with its form. */
  opens?: true;
  /** The page state it opens on, such as a tab. */
  query?: Record<string, string>;
}

/** What one workspace says needs the person, for Home's "Needs you". */
export interface StudioWorkspaceAttention {
  workspaceId: string;
  pluginId: string;
  label: string;
  items: StudioAttentionItem[];
}

const permissionRank: Record<UserPermissionLevel, number> = {
  public: 0,
  trusted: 1,
  admin: 2,
};

function meetsFloor(
  actor: StudioWorkspaceActor,
  floor: UserPermissionLevel,
): boolean {
  return permissionRank[actor.userPermissionLevel] >= permissionRank[floor];
}

function assertFloor(
  id: string,
  actor: StudioWorkspaceActor,
  floor: UserPermissionLevel,
): void {
  if (!meetsFloor(actor, floor)) {
    throw new Error(`Studio workspace "${id}" requires ${floor} permission`);
  }
}

/**
 * The plugin that serves the brain's workspaces in the browser: Studio,
 * when it mounts. Without one, workspaces still register, for the agent.
 */
export interface StudioWorkspaceHost {
  pluginId: string;
  /** Where the host serves a workspace, in the section it belongs to. */
  workspaceUrl(workspaceId: string, section: StudioSection): string;
  /** Ids only the host registers, such as its own Home. */
  reservedIds: readonly string[];
}

/**
 * The brain's Studio workspaces, kept by the shell in every serving
 * process: Studio draws them and the agent reads and runs them, each as its
 * caller.
 */
export class StudioWorkspaceRegistry {
  private readonly workspaces = new Map<string, StoredStudioWorkspace>();
  private host: StudioWorkspaceHost | undefined;

  /** Mount the host that serves the workspaces; the returned call unmounts it. */
  mountHost(host: StudioWorkspaceHost): () => void {
    if (this.host) {
      throw new SdkError("conflict", {
        publicMessage: `A Studio workspace host is already mounted: ${this.host.pluginId}`,
      });
    }
    this.host = host;
    return (): void => {
      if (this.host === host) this.host = undefined;
    };
  }

  /** Where the mounted host serves a workspace; none without a host. */
  workspaceUrlOf(id: string): string | undefined {
    const workspace = this.workspaces.get(id);
    return this.host && workspace
      ? // A workspace that names no section belongs to Brain.
        this.host.workspaceUrl(id, workspace.section ?? "brain")
      : undefined;
  }

  register(input: StudioWorkspaceRegistration): StoredStudioWorkspace {
    const parsed = studioWorkspaceRegistrationSchema.parse(input);
    const libraryProvider = parsed.libraryProvider;
    if (Boolean(parsed.lifecycle?.libraryViews) !== Boolean(libraryProvider))
      throw new Error("Library views require a matching provider");
    if (
      this.host &&
      parsed.pluginId !== this.host.pluginId &&
      this.host.reservedIds.includes(parsed.id)
    ) {
      throw new SdkError("invalid_input", {
        publicMessage: `Studio workspace id is reserved by the host: ${parsed.id}`,
      });
    }
    if (this.workspaces.has(parsed.id)) {
      throw new SdkError("conflict", {
        publicMessage: `Studio workspace already registered: ${parsed.id}`,
      });
    }
    const occupiedIds = new Set(
      Array.from(this.workspaces.values()).flatMap((workspace) => [
        workspace.id,
        ...(workspace.aliases?.map((alias) => alias.id) ?? []),
      ]),
    );
    const requestedIds = [
      parsed.id,
      ...(parsed.aliases?.map((alias) => alias.id) ?? []),
    ];
    const duplicateRequested = requestedIds.find(
      (id, index) => requestedIds.indexOf(id) !== index,
    );
    if (duplicateRequested || requestedIds.some((id) => occupiedIds.has(id))) {
      throw new SdkError("conflict", {
        publicMessage: `Studio workspace id or alias already registered: ${duplicateRequested ?? requestedIds.find((id) => occupiedIds.has(id)) ?? parsed.id}`,
      });
    }
    const viewType =
      parsed.lifecycle?.libraryViews && parsed.lifecycle.entityType;
    if (
      viewType &&
      Array.from(this.workspaces.values()).some(
        ({ lifecycle }) =>
          lifecycle?.libraryViews && lifecycle.entityType === viewType,
      )
    ) {
      throw new SdkError("conflict", {
        publicMessage: `Library views already registered for ${viewType}`,
      });
    }
    const sourceEntityTypes = parsed.entityTypes;
    const entityTypes =
      typeof sourceEntityTypes === "function"
        ? async (actor: StudioWorkspaceActor): Promise<string[]> => {
            if (!meetsFloor(actor, parsed.permission)) return [];
            return sourceEntityTypes(actor);
          }
        : sourceEntityTypes;
    const sourceActionHandler = parsed.actionHandler;
    const sourceBadgeProvider = parsed.badgeProvider;
    const sourceAttentionProvider = parsed.attentionProvider;
    const sourceAgent = parsed.agent;
    const workspace: StoredStudioWorkspace = {
      id: parsed.id,
      pluginId: parsed.pluginId,
      label: parsed.label,
      ...(parsed.description && { description: parsed.description }),
      ...(parsed.keywords && { keywords: parsed.keywords }),
      rendererName: parsed.rendererName,
      priority: parsed.priority,
      permission: parsed.permission,
      ...(parsed.urlQuery ? { urlQuery: true } : {}),
      ...(parsed.aliases ? { aliases: parsed.aliases } : {}),
      entityTypes,
      ...(parsed.lifecycle ? { lifecycle: parsed.lifecycle } : {}),
      ...(parsed.opens ? { opens: parsed.opens } : {}),
      ...(parsed.ask ? { ask: parsed.ask } : {}),
      ...(parsed.section ? { section: parsed.section } : {}),
      ...(parsed.paletteActions
        ? { paletteActions: parsed.paletteActions }
        : {}),
      accessHandler: async (actor): Promise<boolean> =>
        meetsFloor(actor, parsed.permission)
          ? parsed.accessHandler(actor)
          : false,
      ...(libraryProvider && {
        libraryProvider: async (actor, read, signal): Promise<void> => {
          assertFloor(parsed.id, actor, parsed.permission);
          if (!(await parsed.accessHandler(actor)))
            throw new Error("Library unavailable");
          return libraryProvider(actor, read, signal);
        },
      }),
      dataProvider: async (actor, query, signal): Promise<unknown> => {
        assertFloor(parsed.id, actor, parsed.permission);
        return parsed.dataProvider(actor, query, signal);
      },
      ...(sourceActionHandler
        ? {
            actionHandler: async (request, actor, signal): Promise<unknown> => {
              assertFloor(parsed.id, actor, parsed.permission);
              return sourceActionHandler(request, actor, signal);
            },
          }
        : {}),
      ...(sourceBadgeProvider
        ? {
            badgeProvider: async (actor): Promise<number | undefined> => {
              if (!meetsFloor(actor, parsed.permission)) return undefined;
              return sourceBadgeProvider(actor);
            },
          }
        : {}),
      ...(sourceAttentionProvider
        ? {
            attentionProvider: async (
              actor,
            ): Promise<readonly StudioAttentionItem[]> => {
              if (!meetsFloor(actor, parsed.permission)) return [];
              return sourceAttentionProvider(actor);
            },
          }
        : {}),
      ...(sourceAgent
        ? {
            agent: {
              ...sourceAgent,
              dataProvider: async (actor, query, signal): Promise<unknown> => {
                assertFloor(parsed.id, actor, parsed.permission);
                return sourceAgent.dataProvider(actor, query, signal);
              },
            },
          }
        : {}),
    };
    this.workspaces.set(workspace.id, workspace);
    return workspace;
  }

  /** Every registered workspace, for offering by floor; access is checked on open. */
  listOffered(): Pick<
    StoredStudioWorkspace,
    | "id"
    | "label"
    | "description"
    | "permission"
    | "priority"
    | "keywords"
    | "section"
    | "opens"
  >[] {
    return Array.from(this.workspaces.values()).map(
      ({
        id,
        label,
        description,
        permission,
        priority,
        keywords,
        section,
        opens,
      }) => ({
        id,
        label,
        permission,
        priority,
        ...(description && { description }),
        ...(keywords && { keywords }),
        ...(section && { section }),
        ...(opens && { opens }),
      }),
    );
  }

  /** Whether a page is the one page of this kind of entry. */
  hasPageFor(entityType: string): boolean {
    return [...this.workspaces.values()].some(
      ({ opens }) => opens?.entityType === entityType,
    );
  }

  /**
   * What the brain reads for a question about a page as it stands: none where
   * the page offers nothing to read, or this level may not open or read it.
   * It names the read alone; what the asker gets of it, the read decides.
   */
  readingOf(
    id: string,
    level: UserPermissionLevel,
    query: unknown,
  ): (StudioWorkspaceReading & { label: string; presents?: true }) | undefined {
    const workspace = this.workspaces.get(id);
    if (!workspace?.ask) return undefined;
    const floors = [workspace.permission, workspace.ask.permission];
    return floors.every(
      (floor) => permissionRank[level] >= permissionRank[floor],
    )
      ? {
          label: workspace.label,
          ...workspace.ask.reading(query),
          ...(workspace.ask.presentTool && { presents: true as const }),
        }
      : undefined;
  }

  get(id: string): StoredStudioWorkspace | undefined {
    return this.workspaces.get(id);
  }

  /**
   * The workspaces the brain's agent may read for a caller: those with an
   * agent surface that admit them, by priority.
   */
  async listForAgent(
    actor: StudioWorkspaceActor,
  ): Promise<
    (StoredStudioWorkspace & { agent: StudioWorkspaceAgentSurface })[]
  > {
    const offered = Array.from(this.workspaces.values())
      .filter(
        (
          workspace,
        ): workspace is StoredStudioWorkspace & {
          agent: StudioWorkspaceAgentSurface;
        } => workspace.agent !== undefined,
      )
      .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    const admitted = await Promise.all(
      offered.map(async (workspace) =>
        (await workspace.accessHandler(actor)) ? workspace : undefined,
      ),
    );
    return admitted.filter(
      (
        workspace,
      ): workspace is StoredStudioWorkspace & {
        agent: StudioWorkspaceAgentSurface;
      } => workspace !== undefined,
    );
  }

  /**
   * Withdraw one workspace, or every workspace, a plugin registered: whether
   * any was withdrawn. The host's own workspaces stay.
   */
  withdraw(pluginId: string, workspaceId?: string): boolean {
    if (pluginId === this.host?.pluginId) return false;
    return this.unregister(pluginId, workspaceId) > 0;
  }

  /** Take an unloaded plugin's workspaces away, and its mount if it hosted. */
  unregisterPlugin(pluginId: string): void {
    this.unregister(pluginId);
    if (this.host?.pluginId === pluginId) this.host = undefined;
  }

  unregister(pluginId: string, workspaceId?: string): number {
    let removed = 0;
    for (const [id, workspace] of this.workspaces) {
      if (
        workspace.pluginId === pluginId &&
        (workspaceId === undefined || workspace.id === workspaceId)
      ) {
        this.workspaces.delete(id);
        removed += 1;
      }
    }
    return removed;
  }

  /** The plugins whose workspaces say for themselves what needs the person. */
  pluginsWithAttention(): Set<string> {
    return new Set(
      Array.from(this.workspaces.values())
        .filter((workspace) => workspace.attentionProvider !== undefined)
        .map((workspace) => workspace.pluginId),
    );
  }

  /** A plugin's first page the person may open, by priority. */
  async pageOf(
    pluginId: string,
    actor: StudioWorkspaceActor,
  ): Promise<string | undefined> {
    const candidates = Array.from(this.workspaces.values())
      .filter((workspace) => workspace.pluginId === pluginId)
      .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    for (const workspace of candidates)
      if (await workspace.accessHandler(actor)) return workspace.id;
    return undefined;
  }

  /** What needs the person, from every workspace they may open, by priority. */
  /**
   * The actions a caller may run from ⌘K: offered by a workspace that admits
   * them, at a permission they hold. The action handler checks again when one
   * runs.
   */
  async listPaletteActions(
    actor: StudioWorkspaceActor,
  ): Promise<StudioPaletteWorkspaceAction[]> {
    const sorted = Array.from(this.workspaces.values())
      .filter((workspace) => (workspace.paletteActions?.length ?? 0) > 0)
      .sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    const admitted = await Promise.all(
      sorted.map(async (workspace) =>
        (await workspace.accessHandler(actor)) ? workspace : undefined,
      ),
    );
    return admitted.flatMap((workspace) =>
      (workspace?.paletteActions ?? [])
        .filter((action) => meetsFloor(actor, action.permission ?? "trusted"))
        .map((action) => ({
          workspaceId: workspace?.id ?? "",
          workspaceLabel: workspace?.label ?? "",
          name: action.name,
          label: action.label,
          ...(action.opens ? { opens: true as const } : {}),
          ...(action.query ? { query: action.query } : {}),
        })),
    );
  }

  async listAttention(
    actor: StudioWorkspaceActor,
  ): Promise<StudioWorkspaceAttention[]> {
    const sorted = Array.from(this.workspaces.values()).sort(
      (a, b) => a.priority - b.priority || a.id.localeCompare(b.id),
    );
    const resolved = await Promise.all(
      sorted.map((workspace) => resolveAttention(workspace, actor)),
    );
    return resolved.filter(
      (entry): entry is StudioWorkspaceAttention => entry !== undefined,
    );
  }

  async listDescriptors(
    actor: Parameters<StudioWorkspaceRegistration["accessHandler"]>[0],
  ): Promise<StudioWorkspaceDescriptor[]> {
    const sorted = Array.from(this.workspaces.values()).sort(
      (a, b) => a.priority - b.priority || a.id.localeCompare(b.id),
    );
    const admitted = await Promise.all(
      sorted.map(async (workspace) => ({
        workspace,
        admitted: await workspace.accessHandler(actor),
      })),
    );
    return Promise.all(
      admitted
        .filter(({ admitted: isAdmitted }) => isAdmitted)
        .map(async ({ workspace }) => {
          const badge = await resolveBadge(workspace, actor);
          const descriptor: StudioWorkspaceDescriptor = {
            id: workspace.id,
            pluginId: workspace.pluginId,
            label: workspace.label,
            ...(workspace.description && {
              description: workspace.description,
            }),
            rendererName: workspace.rendererName,
            priority: workspace.priority,
            permission: workspace.permission,
            ...(workspace.urlQuery ? { urlQuery: true } : {}),
            ...(workspace.aliases ? { aliases: workspace.aliases } : {}),
            entityTypes:
              typeof workspace.entityTypes === "function"
                ? await workspace.entityTypes(actor)
                : workspace.entityTypes,
            ...(workspace.lifecycle ? { lifecycle: workspace.lifecycle } : {}),
            ...(workspace.opens ? { opens: workspace.opens } : {}),
            ...(workspace.ask && meetsFloor(actor, workspace.ask.permission)
              ? {
                  asks: true as const,
                  ...(workspace.ask.presentTool && {
                    presentTool: workspace.ask.presentTool,
                  }),
                }
              : {}),
            // A workspace that names no section belongs to Brain.
            section: workspace.section ?? "brain",
            ...(badge !== undefined ? { badge } : {}),
          };
          return descriptor;
        }),
    );
  }
}

/** One workspace's attention, or none when it fails or says nothing. */
async function resolveAttention(
  workspace: StoredStudioWorkspace,
  actor: StudioWorkspaceActor,
): Promise<StudioWorkspaceAttention | undefined> {
  if (!workspace.attentionProvider) return undefined;
  if (!(await workspace.accessHandler(actor))) return undefined;
  try {
    const items = z
      .array(studioAttentionItemSchema)
      .parse(await workspace.attentionProvider(actor));
    return items.length > 0
      ? {
          workspaceId: workspace.id,
          pluginId: workspace.pluginId,
          label: workspace.label,
          items,
        }
      : undefined;
  } catch {
    // A source that cannot say what needs the person is left out; Home
    // keeps the rest.
    return undefined;
  }
}

async function resolveBadge(
  workspace: StoredStudioWorkspace,
  actor: Parameters<StudioWorkspaceRegistration["accessHandler"]>[0],
): Promise<number | undefined> {
  if (!workspace.badgeProvider) return undefined;
  try {
    const badge = await workspace.badgeProvider(actor);
    return typeof badge === "number" && Number.isInteger(badge) && badge >= 0
      ? badge
      : undefined;
  } catch {
    return undefined;
  }
}
