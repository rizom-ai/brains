import type { UserPermissionLevel } from "@brains/templates";
import type {
  ActionOperation,
  AgentRoute,
  ReadOperation,
} from "./contracts/operation";
import { meetsPermission } from "./operator/contract-assertions";

type Contribution = { pluginId: string; route: AgentRoute } & (
  | { kind: "read"; operation: ReadOperation }
  | { kind: "action"; operation: ActionOperation }
);
export interface AgentCapabilityEntry {
  tool: string;
  member: string;
  pluginId: string;
  operation: string;
  kind: "read" | "action";
  permission: UserPermissionLevel;
}

/** Per brain. Registration is independent of any transport. A release can
 * remove only its own contribution, even after a provider is replaced. */
export class AgentCapabilityRegistry {
  private readonly families = new Map<string, Map<string, Contribution>>();

  register(contribution: Contribution): () => void {
    const {
      route: { tool, member, family },
      pluginId,
      kind,
    } = contribution;
    const entries = this.families.get(tool) ?? new Map<string, Contribution>();
    const first = entries.values().next().value;
    if (first && (first.route.family !== family || first.kind !== kind)) {
      throw new Error(
        `Conflicting contracts for ${tool}: ${first.pluginId}.${first.operation.definition.name} and ${pluginId}.${contribution.operation.definition.name} must import the same capability definition`,
      );
    }
    const other = entries.get(member);
    if (other)
      throw new Error(
        `Duplicate ${tool}.${member} in ${other.pluginId}.${other.operation.definition.name} and ${pluginId}.${contribution.operation.definition.name}; choose a unique member name for one binding`,
      );
    entries.set(member, contribution);
    this.families.set(tool, entries);
    return (): void => {
      if (entries.get(member) !== contribution) return;
      entries.delete(member);
      if (!entries.size) this.families.delete(tool);
    };
  }

  members(tool: string, level: UserPermissionLevel): Contribution[] {
    return Array.from(this.families.get(tool)?.values() ?? []).filter(
      ({ operation }) =>
        meetsPermission(level, operation.definition.permission),
    );
  }

  describe(level: UserPermissionLevel): AgentCapabilityEntry[] {
    return Array.from(this.families.keys()).flatMap((tool) =>
      this.members(tool, level).map(({ route, pluginId, operation, kind }) => ({
        tool,
        member: route.member,
        pluginId,
        kind,
        operation: operation.definition.name,
        permission: operation.definition.permission,
      })),
    );
  }
}
