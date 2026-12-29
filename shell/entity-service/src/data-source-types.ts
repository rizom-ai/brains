import type { BaseEntity, ContentVisibility } from "@brains/contracts";
import type { z } from "@brains/utils/zod";
import type { SearchOptions, SearchResult } from "./entity-read-types";
import type { EntityServiceClient } from "./entity-service-types";

/**
 * Context passed to all DataSource operations
 * Contains internal state that should not be mixed with user query parameters
 */
export interface BaseDataSourceContext {
  /**
   * Whether to filter to only published/complete content
   * Set by site-builder: true for production, false for preview
   */
  publishedOnly?: boolean;

  /**
   * Scoped entity service that auto-applies publishedOnly filter
   * Datasources should use this instead of their injected entityService
   * to ensure consistent filtering behavior across environments
   */
  entityService: EntityServiceClient;
}

export type DataSourceSchema<T> = z.ZodType<T, unknown>;

/**
 * DataSource Interface
 *
 * Provides data for templates through fetch, generate, or transform operations.
 * DataSources are registered in the DataSourceRegistry and referenced by templates
 * via their dataSourceId property.
 */
/** Runtime-only, read-only access for caller-bound generation. */
export interface DataSourceGenerationContext {
  readonly visibilityScope: ContentVisibility;
  readonly signal?: AbortSignal;
  getEntity(entityType: string, id: string): Promise<BaseEntity | null>;
  search(
    query: string,
    options?: Pick<SearchOptions, "limit" | "weight">,
  ): Promise<SearchResult[]>;
}

export interface DataSource {
  /**
   * Unique identifier for this data source
   */
  id: string;

  /**
   * The name another package's data source reads this one by:
   * `<package name>:<local id>`. Set for a declared source, whatever
   * scope its id is registered under.
   */
  publicId?: string | undefined;

  /**
   * Human-readable name for this data source
   */
  name: string;

  /**
   * Optional description of what this data source provides
   */
  description?: string;

  /**
   * Optional: Fetch existing data
   * Used by data sources that aggregate or retrieve data (e.g., dashboard stats, API data)
   * DataSources validate output using the provided schema
   * @param query - Query parameters for fetching data
   * @param outputSchema - Schema for validating output data
   * @param context - Context with environment
   */
  fetch?: <T>(
    query: unknown,
    outputSchema: z.ZodSchema<T>,
    context: BaseDataSourceContext,
  ) => Promise<T>;

  /**
   * Optional: Generate new content
   * Used by data sources that create content (e.g., AI-generated content, reports)
   */
  generate?: <T>(
    request: unknown,
    schema: z.ZodSchema<T>,
    signal?: AbortSignal,
  ) => Promise<T>;

  /**
   * Opt-in scoped generation. All content reads must use this runtime context,
   * not ambient entity services/caches. Never fall back to generate().
   */
  generateScoped?: <T>(
    request: unknown,
    schema: z.ZodSchema<T>,
    context: DataSourceGenerationContext,
  ) => Promise<T>;

  /**
   * Optional: Transform content between formats
   * Used by data sources that convert content (e.g., markdown to HTML, data formatting)
   */
  transform?: <T>(
    content: unknown,
    format: string,
    schema: z.ZodSchema<T>,
  ) => Promise<T>;
}

/**
 * DataSource capabilities for discovery and validation
 */
export interface DataSourceCapabilities {
  canFetch: boolean;
  canGenerate: boolean;
  canTransform: boolean;
}
