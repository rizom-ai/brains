import {
  entityGroupingSchema,
  type EntityGrouping,
} from "@brains/sdk/internal/entity-runtime";
import { getErrorMessage } from "@brains/utils/error";
import { isRecord } from "@brains/utils/is-record";
import { parseMarkdown } from "@brains/utils/markdown-frontmatter";
import {
  groupingDefinitionSchema,
  MAX_GROUPING_DEFINITIONS,
  type GroupingDefinition,
  type GroupingDefinitionsSnapshot,
} from "./grouping-definitions-contract";

interface DefinitionRow {
  content: string;
  contentHash: string;
  created?: string;
  updated?: string;
}
/**
 * A group a collection type brings with it: its members join it through a
 * list field named after the type, as people choose them.
 */
export interface MemberGroup {
  entityType: string;
  label: string;
  multiple: boolean;
  /** The types that join it: those declaring its field themselves. */
  types: readonly string[];
}

interface DefinitionSourceDependencies {
  projectKey?: string | null;
  getContributorTypes(): readonly string[];
  /** Groups collection types bring with them; none when omitted. */
  getMemberGroups?(): readonly MemberGroup[];
  read(): Promise<DefinitionRow | null>;
  validate(groupings: readonly EntityGrouping[]): void;
  replace(
    groupings: readonly EntityGrouping[],
    options?: { reprojectExisting?: boolean },
  ): void;
}

/**
 * Refreshes only in-memory schemas. In particular this never starts a database
 * write or reprojection from a persist validator or projection transaction.
 */
export class GroupingDefinitionSource {
  private previous: DefinitionRow | null | undefined;
  private previousTypes: string | undefined;
  private snapshot: GroupingDefinitionsSnapshot = {
    groupings: {},
    issues: [],
    excludedTypes: [],
  };
  private pending: Promise<void> = Promise.resolve();
  private readonly dependencies: DefinitionSourceDependencies;

  constructor(dependencies: DefinitionSourceDependencies) {
    this.dependencies = dependencies;
  }

  public ensureCurrent(options?: { afterWrite?: boolean }): Promise<void> {
    // Each caller gets its own read; a failed predecessor must not poison the
    // queue or make an older completion overwrite a newer installed revision.
    const current = this.pending.then(() =>
      this.refresh(options?.afterWrite === true),
    );
    this.pending = current.catch(() => {
      // The caller still observes the rejection through current. Only the
      // serialization tail recovers, so the next operation can retry.
    });
    return current;
  }

  private memberGroups(): readonly MemberGroup[] {
    return this.dependencies.getMemberGroups?.() ?? [];
  }

  /**
   * What Studio reads: the authored definitions and, beside them, each group
   * a collection type brings, offered over the types that join it.
   */
  public getEffectiveSnapshot(): GroupingDefinitionsSnapshot {
    const snapshot = this.getSnapshot();
    const contributors = this.dependencies.getContributorTypes();
    const builtIn = Object.fromEntries(
      this.memberGroups().map((group) => [
        group.entityType,
        {
          label: group.label,
          multiple: group.multiple,
          excludeTypes: contributors.filter(
            (type) => !group.types.includes(type),
          ),
        },
      ]),
    );
    return { ...snapshot, groupings: { ...builtIn, ...snapshot.groupings } };
  }

  public getSnapshot(): GroupingDefinitionsSnapshot {
    return structuredClone(this.snapshot);
  }

  public validateDefinitions(
    groupings: Record<string, GroupingDefinition>,
  ): GroupingDefinitionsSnapshot {
    return this.selectDefinitions(groupings);
  }

  private async refresh(afterWrite: boolean): Promise<void> {
    const row = await this.dependencies.read();
    const contributorTypes = [
      ...this.dependencies.getContributorTypes(),
    ].sort();
    const typeRevision = JSON.stringify(contributorTypes);
    if (
      this.previousTypes === typeRevision &&
      this.previous !== undefined &&
      row?.contentHash === this.previous?.contentHash &&
      row?.content === this.previous?.content &&
      row?.created === this.previous?.created &&
      row?.updated === this.previous?.updated
    )
      return;
    const snapshot: GroupingDefinitionsSnapshot = row
      ? this.parseStored(row.content)
      : { groupings: {}, issues: [], excludedTypes: [] };
    // A runtime default, not a write to the admin document. An authored
    // definition (even one awaiting repair) always wins. Validate against
    // real contributor fields before installing a custom Board key.
    const key = this.dependencies.projectKey;
    if (
      key &&
      !Object.hasOwn(snapshot.groupings, key) &&
      !snapshot.issues.some(
        (issue) => issue.path.length < 2 || issue.path[1] === key,
      ) &&
      !this.memberGroups().some((group) => group.entityType === key)
    ) {
      const candidate = {
        ...snapshot.groupings,
        [key]: { label: "Projects", multiple: true },
      };
      try {
        this.dependencies.validate(
          declarations(candidate, contributorTypes, this.memberGroups()),
        );
        snapshot.groupings = candidate;
      } catch (error) {
        snapshot.issues.push({
          path: ["groupings", key],
          message: getErrorMessage(error),
        });
      }
    }
    // An observer may have missed intermediate removals. Recheck retained
    // fields too; only the saving process can use its immediate before/after
    // view to limit a normal edit to added pairs. These are existing document
    // timestamps, not a persisted readiness marker.
    this.dependencies.replace(
      declarations(snapshot.groupings, contributorTypes, this.memberGroups()),
      {
        reprojectExisting: !afterWrite,
      },
    );
    // Publication follows successful replacement; a failure remains retryable.
    this.snapshot = snapshot;
    this.previous = row ? { ...row } : null;
    this.previousTypes = typeRevision;
  }

  private parseStored(content: string): GroupingDefinitionsSnapshot {
    let frontmatter: Record<string, unknown>;
    try {
      frontmatter = parseMarkdown(content, { cache: false }).frontmatter;
    } catch {
      // Invalid YAML must remain repairable; only malformed content fails open,
      // never a failed database read or failed registry replacement.
      return {
        groupings: {},
        excludedTypes: [],
        issues: [
          {
            path: ["groupings"],
            message:
              "Cannot parse grouping definitions. Repair the source Markdown.",
          },
        ],
      };
    }
    const entries =
      frontmatter["groupings"] === undefined ? {} : frontmatter["groupings"];
    if (!isRecord(entries))
      return {
        groupings: {},
        excludedTypes: [],
        issues: [
          {
            path: ["groupings"],
            message: "Groupings must be a mapping of keys to definitions.",
          },
        ],
      };
    return this.selectDefinitions(entries);
  }

  private selectDefinitions(
    entries: Record<string, unknown>,
  ): GroupingDefinitionsSnapshot {
    const excludedTypes = [
      ...new Set(
        Object.values(entries).flatMap((entry) => {
          if (!isRecord(entry) || !Array.isArray(entry["excludeTypes"]))
            return [];
          return entry["excludeTypes"].filter(
            (type): type is string => typeof type === "string",
          );
        }),
      ),
    ];
    const snapshot: GroupingDefinitionsSnapshot = {
      groupings: {},
      issues: [],
      excludedTypes,
    };
    for (const [key, value] of Object.entries(entries)) {
      const builtIn = this.memberGroups().find(
        (group) => group.entityType === key,
      );
      if (builtIn) {
        snapshot.issues.push({
          path: ["groupings", key],
          message: `${builtIn.label} is built in; it cannot be defined here.`,
        });
        continue;
      }
      const parsedKey = entityGroupingSchema.shape.key.safeParse(key);
      const parsed = groupingDefinitionSchema.safeParse(value);
      if (!parsedKey.success || !parsed.success) {
        const issues = [
          ...(!parsedKey.success ? parsedKey.error.issues : []),
          ...(!parsed.success ? parsed.error.issues : []),
        ];
        snapshot.issues.push(
          ...issues.map((issue) => ({
            path: [
              "groupings",
              key,
              ...issue.path.map((part) =>
                typeof part === "symbol" ? String(part) : part,
              ),
            ],
            message: issue.message,
          })),
        );
        continue;
      }
      if (Object.keys(snapshot.groupings).length >= MAX_GROUPING_DEFINITIONS) {
        snapshot.issues.push({
          path: ["groupings", key],
          message: `Define at most ${MAX_GROUPING_DEFINITIONS} groupings.`,
        });
        continue;
      }
      const candidate = { ...snapshot.groupings, [key]: parsed.data };
      try {
        this.dependencies.validate(
          declarations(
            candidate,
            this.dependencies.getContributorTypes(),
            this.memberGroups(),
          ),
        );
      } catch (error) {
        snapshot.issues.push({
          path: ["groupings", key],
          message: getErrorMessage(error),
        });
        continue;
      }
      snapshot.groupings = candidate;
    }
    return snapshot;
  }
}

function declarations(
  groupings: Record<string, GroupingDefinition>,
  contributorTypes: readonly string[],
  memberGroups: readonly MemberGroup[],
): EntityGrouping[] {
  // A collection type's own group comes first; its members are the
  // contributing types that declare its field, never the collection itself.
  const builtIn = memberGroups.flatMap((group) => {
    const types = contributorTypes.filter(
      (type) => type !== group.entityType && group.types.includes(type),
    );
    return types.length
      ? [
          {
            key: group.entityType,
            field: group.entityType,
            label: group.label,
            types,
            multiple: group.multiple,
          },
        ]
      : [];
  });
  return [
    ...builtIn,
    ...Object.entries(groupings).flatMap(([key, definition]) => {
      const types = contributorTypes.filter(
        (type) => !definition.excludeTypes?.includes(type),
      );
      // A definition may intentionally exclude every currently installed type.
      // Keep its source intact; it has no active schema/projection declaration.
      return types.length
        ? [
            {
              key,
              field: key,
              label: definition.label,
              types,
              // Carried for readers that choose a value on a record's behalf.
              multiple: definition.multiple,
              ...(definition.values && { values: [...definition.values] }),
            },
          ]
        : [];
    }),
  ];
}
