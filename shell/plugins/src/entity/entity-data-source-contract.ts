import type { JsonObject, JsonObjectOutputGuard } from "@brains/contracts";
import type { PaginationInfo } from "@brains/entity-service";
import type { z } from "@brains/utils/zod";
import type { SharedState } from "../public/shared-state";
import type { EntityNavigation, EntitySourceQuery } from "./entity-list-read";
import type {
  AnyEntityDefinition,
  DataSourceSortField,
  EntityOf,
  EntityReader,
} from "./entity-definition-contract";

/** The data sources a package declares: a plain `fetch`, or a list-and-detail source over one type. */

/** A shared runtime-state record, as a data source reads it. */
export interface SharedStateReader<TValue> {
  /** The record under `key`, parsed by the declaration's schema; null when absent. */
  get(key: string): Promise<TValue | null>;
}

/** What the build tells a data source about the read it is serving. */
export interface DataSourceReadContext {
  /** True for a production build, which shows only published records. */
  readonly publishedOnly?: boolean | undefined;
  /**
   * Reads a runtime-state record its owner declared shared with
   * `defineSharedState`. A package's private runtime state is never readable.
   */
  readonly sharedState: <TValue>(
    state: SharedState<TValue, unknown>,
  ) => SharedStateReader<TValue>;
  /** Reads other packages' data sources at this build's context. */
  readonly dataSources: DataSourceReader;
}

/** Another package's data sources, as a data source reads them. */
export interface DataSourceReader {
  /**
   * Fetches the source a package declares as `<package name>:<local id>`,
   * at the calling build's reads: public records, and only published ones in
   * a production build. The answer is validated by `schema`. Null when no
   * installed package serves the source; a read that would re-enter a source
   * this build is already reading is refused.
   */
  fetch<TSchema extends z.ZodType>(
    source: `${string}:${string}`,
    query: unknown,
    schema: TSchema,
  ): Promise<z.output<TSchema> | null>;
}

/**
 * A source of data a template reads from: one `fetch` over definition-typed
 * reads. The author returns plain data and the runtime validates it against
 * the caller's schema.
 */
export interface DataSourceDefinition {
  readonly kind: "rizom-data-source";
  /** Local id. The runtime scopes it to the installed package. */
  readonly id: string;
  readonly name: string;
  readonly description: string;
  fetch(
    query: unknown,
    entities: EntityReader,
    context: DataSourceReadContext,
  ): Promise<unknown>;
}

/** The query a template sends a list-and-detail source. */
export type DataSourceQuery = EntitySourceQuery;

/** What a list view may read beyond its page, such as related entries. */
export interface EntityListContext {
  readonly entities: EntityReader;
}

/**
 * What a detail view is given. `siblings` is the list the runtime already
 * loads to resolve prev/next, so a view that orders its neighbors
 * differently computes that itself.
 */
export interface EntityDetailContext<TTransformed> {
  readonly item: TTransformed;
  readonly navigation: EntityNavigation<TTransformed> | null;
  readonly siblings: readonly TTransformed[];
  readonly entities: EntityReader;
}

/**
 * A list-and-detail source over one declared type. The runtime derives the
 * entity schema from `entity`, as `EntityOf` does, and keeps every read —
 * listing, counting, paging, lookup and prev/next — on its own side; the
 * author supplies order and pure functions over loaded entities.
 */
export interface EntityDataSourceInput<
  TDefinition extends AnyEntityDefinition,
  TTransformed,
  TListResult extends object,
> {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly entity: TDefinition;
  readonly defaultSort: readonly DataSourceSortField[];
  /** Items per list page when the query names no page size (default 100). */
  readonly defaultLimit?: number | undefined;
  /** How a detail query's `id` finds the entity (default: `metadata.slug`). */
  readonly lookupField?: "slug" | "id" | undefined;
  /** Resolve prev/next for a detail view (default false). */
  readonly enableNavigation?: boolean | undefined;
  /** Most entities read to resolve prev/next (default 1000). */
  readonly navigationLimit?: number | undefined;
  /**
   * Narrow the list by something the query asked for, as an exact match on
   * the type's own metadata. Applied in the database query, so a filtered
   * list pages over the filtered set.
   */
  filter?(query: DataSourceQuery):
    | {
        readonly metadata?:
          Partial<z.output<TDefinition["metadata"]>> | undefined;
      }
    | undefined;
  transform(entity: EntityOf<TDefinition>): TTransformed;
  list(
    items: readonly TTransformed[],
    pagination: PaginationInfo | null,
    query: DataSourceQuery,
    context: EntityListContext,
  ):
    | (TListResult & JsonObjectOutputGuard<TListResult>)
    | Promise<TListResult & JsonObjectOutputGuard<TListResult>>;
  detail?(
    context: EntityDetailContext<TTransformed>,
  ): unknown | Promise<unknown>;
}

export interface EntityDataSourceDefinition<
  TDefinition extends AnyEntityDefinition = AnyEntityDefinition,
  TTransformed = EntityOf<TDefinition>,
  TListResult extends object = JsonObject,
> extends EntityDataSourceInput<TDefinition, TTransformed, TListResult> {
  readonly kind: "rizom-entity-data-source";
}

/**
 * An entity data source with its types erased, as a package stores a
 * heterogeneous list of them. Method syntax keeps a source that transforms
 * to a concrete shape assignable here.
 */
export interface AnyEntityDataSourceDefinition {
  readonly kind: "rizom-entity-data-source";
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly entity: AnyEntityDefinition;
  readonly defaultSort: readonly DataSourceSortField[];
  readonly defaultLimit?: number | undefined;
  readonly lookupField?: "slug" | "id" | undefined;
  readonly enableNavigation?: boolean | undefined;
  readonly navigationLimit?: number | undefined;
  filter?(
    query: DataSourceQuery,
  ):
    | { readonly metadata?: Readonly<Record<string, unknown>> | undefined }
    | undefined;
  transform(entity: EntityOf<AnyEntityDefinition>): unknown;
  /** Typed JSON at the declaration; the caller's schema validates it. */
  list(
    items: readonly unknown[],
    pagination: PaginationInfo | null,
    query: DataSourceQuery,
    context: EntityListContext,
  ): object | Promise<object>;
  detail?(context: EntityDetailContext<unknown>): unknown | Promise<unknown>;
}

/** Either declared form, as a package stores them. */
export type AnyDataSourceDeclaration =
  AnyEntityDataSourceDefinition | DataSourceDefinition;
