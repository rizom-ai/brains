import { z } from "@brains/utils/zod";

/** A tool route may refuse a request before the host reads any body. */
type RequestAdmission = (visitorAddress?: string) => Promise<Response | null>;

export const apiRouteDefinitionSchema: z.ZodObject<{
  path: z.ZodString;
  method: z.ZodDefault<
    z.ZodEnum<{ GET: "GET"; POST: "POST"; PUT: "PUT"; DELETE: "DELETE" }>
  >;
  tool: z.ZodString;
  public: z.ZodDefault<z.ZodBoolean>;
  admit: z.ZodOptional<z.ZodCustom<RequestAdmission, RequestAdmission>>;
  successRedirect: z.ZodOptional<z.ZodString>;
  errorRedirect: z.ZodOptional<z.ZodString>;
}> = z.object({
  /** Path suffix (prefixed with /api/{pluginId}) */
  path: z.string(),
  /** HTTP method */
  method: z.enum(["GET", "POST", "PUT", "DELETE"]).default("POST"),
  /** Tool to invoke (without plugin prefix) */
  tool: z.string(),
  /** Allow unauthenticated access */
  public: z.boolean().default(false),
  /** Only null admits the request. The address comes from the HTTP host. */
  admit: z
    .custom<RequestAdmission>((value) => typeof value === "function")
    .optional(),
  /** Redirect URL on success (for form submissions) */
  successRedirect: z.string().optional(),
  /** Redirect URL on error (for form submissions) */
  errorRedirect: z.string().optional(),
});

export type ApiRouteDefinition = z.output<typeof apiRouteDefinitionSchema>;

/**
 * A registered API route with full path and plugin context
 * Returned by Shell.getPluginApiRoutes()
 */
export interface RegisteredApiRoute {
  /** The plugin that registered this route */
  pluginId: string;
  /** Full path including /api/{pluginId} prefix */
  fullPath: string;
  /** The original route definition */
  definition: ApiRouteDefinition;
}
