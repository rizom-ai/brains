import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import { OwnerConnection } from "@brains/sdk/internal/service-runtime";
import type {
  ConnectionDetails,
  ConnectionType,
} from "@brains/contracts/owner-connection";
import { z } from "@brains/utils/zod";

const credential = z.string().trim().min(1).max(512).regex(/^\S+$/);
const organizationId = z.string().regex(/^\d{1,20}$/);

type AppSchema = z.ZodObject<{
  clientId: z.ZodString;
  clientSecret: z.ZodString;
  organizationId: z.ZodOptional<z.ZodString>;
}>;
const appSchema: AppSchema = z.strictObject({
  clientId: credential,
  clientSecret: credential,
  /** The LinkedIn page posts appear on; without it, the Anchor's profile. */
  organizationId: organizationId.optional(),
});
/** The LinkedIn app the brain publishes with, as an Admin entered it in Studio. */
export type LinkedInApp = z.output<AppSchema>;

interface AppInput {
  clientId: string;
  clientSecret?: string | undefined;
  organizationId?: string | undefined;
}
const input: z.ZodType<AppInput> = z.strictObject({
  clientId: credential,
  clientSecret: credential.optional(),
  // The form sends an empty field as "".
  organizationId: z
    .union([z.literal("").transform(() => undefined), organizationId])
    .optional(),
});

function appSurface(redirectUri: string, startPath: string): ConnectionType {
  return {
    kind: "connection",
    id: "linkedin-publishing",
    title: "LinkedIn posting",
    group: "Publishing",
    description: "Publish posts to your LinkedIn profile or your page.",
    guidance: `Create an app at linkedin.com/developers and add this redirect URL on its Auth tab: ${redirectUri}. Your own profile needs Share on LinkedIn and Sign In with OpenID Connect; a page needs the Community Management API.`,
    afterChange:
      "The Anchor connects LinkedIn with it under Settings → Connections → LinkedIn.",
    next: { label: "Save and connect LinkedIn", path: startPath },
    limit: 1,
    fields: [
      { kind: "text", key: "clientId", label: "Client ID", prefill: true },
      {
        kind: "secret",
        key: "clientSecret",
        label: "Client secret",
        hint: "LinkedIn checks it when you connect, not when you save.",
      },
      {
        kind: "text",
        key: "organizationId",
        label: "Page number",
        hint: "The number in your page's admin address. Leave empty to post on your own profile.",
        optional: true,
        prefill: true,
      },
    ],
  };
}

/** The LinkedIn app, kept encrypted on the brain and managed under Connections. */
export function linkedInApp(
  runtime: ServiceRuntime,
  redirectUri: string,
  startPath: string,
): OwnerConnection<LinkedInApp, AppInput> {
  return new OwnerConnection<LinkedInApp, AppInput>(runtime, {
    surface: appSurface(redirectUri, startPath),
    delegated: true,
    schema: appSchema,
    input,
    describe: (app): ConnectionDetails => ({
      identity: app.organizationId
        ? `LinkedIn page ${app.organizationId}`
        : "Your LinkedIn profile",
      values: {
        clientId: app.clientId,
        ...(app.organizationId ? { organizationId: app.organizationId } : {}),
      },
    }),
    prepare: async (next, saved): Promise<LinkedInApp> => {
      // A saved secret belongs to its own app, never to another client ID.
      const clientSecret =
        next.clientSecret ??
        (saved?.clientId === next.clientId ? saved.clientSecret : undefined);
      if (!clientSecret) throw new Error("Missing client secret");
      return {
        clientId: next.clientId,
        clientSecret,
        ...(next.organizationId ? { organizationId: next.organizationId } : {}),
      };
    },
  });
}
