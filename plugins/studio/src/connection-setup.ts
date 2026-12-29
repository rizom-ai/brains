import { SdkError } from "@brains/contracts";
import {
  connectionSetupQuery,
  prefillFields,
  readConnectionSetup,
  type ConnectionType,
} from "@brains/contracts/owner-connection";
import { defineRead, type ReadDefinition } from "@brains/sdk/services";
import { z } from "@brains/utils/zod";
import { STUDIO_CONNECTIONS_ID, studioConnections } from "./account-workspace";
import type { StudioContext } from "./studio-context";
import { studioWorkspacePath } from "./studio-paths";

type SetupInput = z.ZodObject<{
  connection: z.ZodOptional<z.ZodString>;
  values: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
}>;
const setupInput: SetupInput = z.object({
  connection: z
    .string()
    .max(63)
    .optional()
    .describe("The connection's id. Leave out to list them."),
  values: z
    .record(z.string(), z.string().max(300))
    .optional()
    .describe(
      "Details to fill in, by the field keys the list gives. Never a password, key, token or secret.",
    ),
});

type SetupOutput = z.ZodObject<{
  connections: z.ZodOptional<
    z.ZodArray<
      z.ZodObject<{
        connection: z.ZodString;
        title: z.ZodString;
        description: z.ZodString;
        providers: z.ZodArray<z.ZodString>;
        fields: z.ZodArray<
          z.ZodObject<{ key: z.ZodString; label: z.ZodString }>
        >;
      }>
    >
  >;
  title: z.ZodOptional<z.ZodString>;
  url: z.ZodOptional<z.ZodString>;
  next: z.ZodOptional<z.ZodString>;
}>;
const setupOutput: SetupOutput = z.object({
  connections: z
    .array(
      z.object({
        connection: z.string(),
        title: z.string(),
        description: z.string(),
        providers: z.array(z.string()),
        fields: z.array(z.object({ key: z.string(), label: z.string() })),
      }),
    )
    .optional(),
  title: z.string().optional(),
  url: z.string().optional(),
  next: z.string().optional(),
});

export const connectionSetup: ReadDefinition<
  "connection-setup",
  SetupInput,
  SetupOutput
> = defineRead({
  name: "connection-setup",
  description:
    "List shared Studio connection setup forms (LinkedIn posting, email, chat) or get a setup link. Call without arguments first to match the person's details to field keys, then prefill the link. Nothing changes until an Admin saves in Studio. Never request or pass passwords, keys, tokens or secrets in chat.",
  permission: "admin",
  input: setupInput,
  output: setupOutput,
});

function refuse(message: string): never {
  throw new SdkError("invalid_input", { publicMessage: message });
}

/** The link to one connection's form, or the connections there are. */
export function connectionSetupLink(
  context: Pick<StudioContext, "ownerSurfaces" | "siteUrl">,
  routePath: string,
  { connection, values = {} }: z.output<SetupInput>,
): z.output<SetupOutput> {
  // Model providers have their own page, Models.
  const types = studioConnections(context).filter(
    ({ workspace }) => workspace !== "models",
  );
  if (connection === undefined) return { connections: types.map(summary) };
  const type = types.find(({ id }) => id === connection);
  if (!type) {
    return refuse(
      `Unknown connection. This brain has: ${types.map(({ id }) => id).join(", ") || "none"}.`,
    );
  }
  const query = connectionSetupQuery(type.id, values);
  // The form reads the link by the same rule, so a value it would drop is
  // refused here. Name no value: it may be a secret passed by mistake.
  const accepted = readConnectionSetup(query, [type])?.values ?? {};
  if (Object.keys(values).some((key) => !Object.hasOwn(accepted, key))) {
    const allowed = prefillFields(type).map(
      ({ key, label }) => `${key} (${label})`,
    );
    if (type.variants) allowed.push("provider");
    return refuse(
      `A link for ${type.title} can only fill in: ${allowed.join(", ") || "nothing"}. The person enters everything else in Studio.`,
    );
  }
  const path = `${studioWorkspacePath(routePath, STUDIO_CONNECTIONS_ID)}?${query}`;
  return {
    title: type.title,
    url: context.siteUrl ? new URL(path, context.siteUrl).toString() : path,
    next: "Give the person this link. They check the details, enter any secret and save.",
  };
}

function summary(
  type: ConnectionType,
): NonNullable<z.output<SetupOutput>["connections"]>[number] {
  return {
    connection: type.id,
    title: type.title,
    description: type.description,
    providers: (type.variants ?? []).map(({ id }) => id),
    fields: prefillFields(type).map(({ key, label }) => ({ key, label })),
  };
}
