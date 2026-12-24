import { sdkErrorCodeSchema, toSdkError } from "@brains/contracts";
import type { Tool } from "@brains/mcp-service";
import { createTool, inputCheckOf } from "@brains/mcp-service";
import { isPlainRecord } from "@brains/utils/predicates";
import type { AnalyticsReportDefinition } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import type { SystemServices } from "./types";

type Report = Pick<
  AnalyticsReportDefinition,
  "type" | "description" | "params"
>;

/**
 * A report's params as the model sees them: every field optional, defaults
 * left to the report, unknown keys kept. The registry parses with the
 * report's own schema; this copy only shows the fields and must neither drop
 * a param nor fill one in from another report's defaults.
 */
function displayParams(definition: Report): z.ZodObject {
  return z
    .looseObject(reportFields(definition, true))
    .describe(`Params for ${definition.type}`);
}

function reportFields(definition: Report, allOptional: boolean): z.ZodRawShape {
  return Object.fromEntries(
    Object.entries(definition.params.shape).map(([key, field]) => {
      const inner = field instanceof z.ZodDefault ? field.unwrap() : field;
      const described = field.description
        ? inner.describe(field.description)
        : inner;
      return [
        key,
        allOptional || field instanceof z.ZodDefault
          ? described.optional()
          : described,
      ];
    }),
  );
}

/** Strict tools need an object at the root. Inside it, the report's type
 * selects exactly one closed set of params. The registry alone applies
 * defaults and transforms, and sees the ordinary {type, params} call. */
function reportModelInput(
  definitions: Report[],
): NonNullable<Tool["modelInput"]> {
  return {
    inputSchema: (): Tool["inputSchema"] => {
      const branches = definitions.map((definition) => {
        const type = z.literal(definition.type);
        const fields = reportFields(definition, false);
        return Object.keys(fields).length
          ? z.strictObject({ type, params: z.strictObject(fields) })
          : z.strictObject({ type });
      });
      const [first, ...rest] = branches;
      if (!first) throw new Error("No analytics reports registered");
      return {
        report: inputCheckOf(z.discriminatedUnion("type", [first, ...rest])),
      };
    },
    toToolInput: ({ report }): Record<string, unknown> => {
      if (!isPlainRecord(report))
        throw new Error("Expected an analytics report");
      return report;
    },
  };
}

function inputSchema(definitions: Report[]): z.ZodObject<{
  type: z.ZodEnum<Record<string, string>>;
  params: z.ZodOptional<z.ZodType>;
}> {
  const [first, ...rest] = definitions.map((definition) => definition.type);
  if (first === undefined) throw new Error("No analytics reports registered");
  const variants = definitions
    .filter((definition) => Object.keys(definition.params.shape).length > 0)
    .map(displayParams);
  // Last, a catch-all: whatever a variant rejects still reaches the
  // registry, which names the report and the param at fault.
  const params = z.union([...variants, z.looseObject({})]);
  return z.object({
    type: z.enum([first, ...rest]).describe("The report to run"),
    params: params
      .optional()
      .describe("The report's params; each report lists its own"),
  });
}

function describe(definitions: Report[]): string {
  const catalogue = definitions
    .map((definition) => `${definition.type} (${definition.description})`)
    .join("; ");

  return `Aggregate metrics and reports over the brain, not its content: for actual content use system_list, system_get or system_search. Reports: ${catalogue}.`;
}

export function createAnalyticsTools(services: SystemServices): Tool[] {
  const direct = analyticsTool(services, false);
  const ownerReports = services.analytics.getDefinitions("admin", true);
  if (ownerReports.some((report) => report.agentOnly)) {
    const { handler } = analyticsTool(services, true);
    direct.agentVariant = (
      level,
    ): ReturnType<NonNullable<Tool["agentVariant"]>> => {
      const visible = services.analytics.getDefinitions(level, true);
      if (!visible.some((report) => report.agentOnly)) return undefined;
      return {
        handler,
        description: describe(visible),
        inputSchema: inputSchema(visible).shape,
        modelInput: reportModelInput(visible),
      };
    };
  } else if (ownerReports.some((report) => report.minVisibility === "admin")) {
    // Keep ordinary reports and grouped read operations one call away.
    // Only the owner sees the full administrative report catalog.
    direct.agentSpecialty = `Aggregate metrics and reports: ${ownerReports.map(({ type }) => type).join(", ")}.`;
  }
  return [direct];
}

function analyticsTool(
  { entityService, analytics }: SystemServices,
  agent: boolean,
): Tool {
  const definitions = analytics.getDefinitions("admin", agent);
  // The advertised enum is for discovery. Let the registry reject an unknown
  // report without a validation error listing the entire private catalogue.
  const tool = createTool(
    "system",
    "analytics",
    describe(definitions),
    z.object({
      type: z.string(),
      params: z.record(z.string(), z.unknown()).optional(),
    }),
    async (input, context) => {
      const permission = context.userPermissionLevel ?? "public";
      try {
        const data = await analytics.run({
          type: input.type,
          params: input.params,
          entityService,
          permission,
          ...(agent && { agentCaller: context }),
        });
        return { success: true, data };
      } catch (error) {
        // Read failures carry a public SDK code across the package boundary.
        if (!(
          error instanceof Error &&
          "code" in error &&
          sdkErrorCodeSchema.safeParse(error.code).success
        ))
          throw error;
        const failure = toSdkError(error).toJSON();
        return { success: false, error: failure.message, code: failure.code };
      }
    },
    {
      visibility: "public",
      sideEffects: "none",
      outputSchema: z
        .record(z.string(), z.unknown())
        .describe("Fields depend on the selected report"),
    },
  );
  return {
    ...tool,
    inputSchema: inputSchema(definitions).shape,
    inputSchemaFor: (level): Tool["inputSchema"] | undefined => {
      const visible = analytics.getDefinitions(level, agent);
      return visible.length ? inputSchema(visible).shape : undefined;
    },
    descriptionFor: (level) => describe(analytics.getDefinitions(level, agent)),
  };
}
