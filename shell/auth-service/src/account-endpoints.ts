import { requireSameOriginJson } from "@brains/plugins";
import type { AccountSettingsRegistry } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import {
  AUTH_ACCOUNT_MUTATION_ACTIONS,
  type AuthAccountSnapshot,
  personDisplayNameSchema,
} from "@brains/contracts";
import type { AuthAccountContext, AuthAccountService } from "./account-service";
import { getErrorMessage } from "@brains/utils/error";
import { privateJsonResponse, readJsonRequest } from "./http-responses";
import { webAuthnRequestContext } from "./issuer";
import { isSecureRequest } from "./secure-request";
import { AuthRouteTable, type AuthRoute } from "./route-table";
import {
  clearAuthSessionCookie,
  clearNotificationCookie,
} from "./session-store";
import { registrationResponseSchema } from "./webauthn-request-schemas";

export interface AuthAccountOperations {
  resolveSession(request: Request): Promise<AuthAccountContext | undefined>;
  account: AuthAccountService;
  accountSettings?: AccountSettingsRegistry;
}

interface AccountRouteContext {
  account: AuthAccountContext;
  service: AuthAccountService;
  accountSettings?: AccountSettingsRegistry;
}

const accountMutationSchema = z.union([
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.updateDisplayName),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.updateDisplayName),
    displayName: personDisplayNameSchema,
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.renamePasskey),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.renamePasskey),
    credentialId: z.string().trim().min(1).max(2_000),
    name: z.string().trim().min(1).max(60),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokePasskey),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokePasskey),
    credentialId: z.string().trim().min(1).max(2_000),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeSession),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeSession),
    sessionId: z.string().trim().min(1).max(200),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeOtherSessions),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeOtherSessions),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAllSessions),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAllSessions),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.createAppPassword),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.createAppPassword),
    label: z.string().trim().min(1).max(100),
    access: z.enum(["read", "write"]).default("read"),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAppPassword),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.revokeAppPassword),
    appPasswordId: z.string().trim().min(1).max(200),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.forgetSignInApproval),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.forgetSignInApproval),
    clientId: z.string().trim().min(1).max(2_000),
  }),
  z.strictObject({
    action: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.removeLinkedBrain),
    confirmation: z.literal(AUTH_ACCOUNT_MUTATION_ACTIONS.removeLinkedBrain),
    linkedBrainId: z.string().trim().min(1).max(200),
  }),
]);

const pluginSettingsMutationSchema = z.union([
  z.strictObject({
    action: z.literal("save"),
    definitionId: z.string().trim().min(1).max(1_000),
    values: z.record(z.string(), z.unknown()),
  }),
  z.strictObject({
    action: z.literal("delete"),
    definitionId: z.string().trim().min(1).max(1_000),
  }),
]);

const emptyJsonSchema = z.strictObject({});

const accountRoutes = new AuthRouteTable<AccountRouteContext>([
  {
    method: "GET",
    path: "/auth/account",
    handler: async (_request, context): Promise<Response> =>
      privateJsonResponse({ account: await accountSnapshot(context) }),
  },
  {
    method: "POST",
    path: "/auth/account/mutations",
    handler: handleAccountMutation,
  },
  {
    method: "POST",
    path: "/auth/account/plugin-settings",
    handler: handlePluginSettingsMutation,
  },
  {
    method: "POST",
    path: "/auth/account/passkeys/options",
    handler: handlePasskeyOptions,
  },
  {
    method: "POST",
    path: "/auth/account/passkeys/verify",
    handler: handlePasskeyVerify,
  },
] satisfies AuthRoute<AccountRouteContext>[]);

export async function handleAuthAccountRequest(
  request: Request,
  operations: AuthAccountOperations,
): Promise<Response> {
  const account = await operations.resolveSession(request);
  if (!account) {
    return privateJsonResponse({ error: "Authentication required" }, 401);
  }

  try {
    return (
      (await accountRoutes.dispatch(request, {
        account,
        service: operations.account,
        ...(operations.accountSettings
          ? { accountSettings: operations.accountSettings }
          : {}),
      })) ?? privateJsonResponse({ error: "Not Found" }, 404)
    );
  } catch (error) {
    return privateJsonResponse(
      { error: getErrorMessage(error, "Account request failed") },
      400,
    );
  }
}

async function handleAccountMutation(
  request: Request,
  context: AccountRouteContext,
): Promise<Response> {
  const requestError = requireSameOriginJson(request);
  if (requestError) return requestError;

  const parsed = accountMutationSchema.safeParse(
    await readJsonRequest(request),
  );
  if (!parsed.success) {
    return privateJsonResponse(
      { error: "Invalid or unconfirmed account mutation" },
      400,
    );
  }

  switch (parsed.data.action) {
    case "updateDisplayName":
      await context.service.updateDisplayName(
        context.account,
        parsed.data.displayName,
      );
      return accountResponse(await accountSnapshot(context));
    case "renamePasskey":
      await context.service.renamePasskey(
        context.account,
        parsed.data.credentialId,
        parsed.data.name,
      );
      return accountResponse(await accountSnapshot(context));
    case "revokePasskey":
      await context.service.revokePasskey(
        context.account,
        parsed.data.credentialId,
      );
      return accountResponse(await accountSnapshot(context));
    case "revokeSession":
      await context.service.revokeSession(
        context.account,
        parsed.data.sessionId,
      );
      return accountResponse(await accountSnapshot(context));
    case "revokeOtherSessions": {
      const result = await context.service.revokeOtherSessions(context.account);
      return privateJsonResponse({
        account: await accountSnapshot(context),
        revoked: { sessions: result.sessions },
      });
    }
    case "createAppPassword": {
      const created = await context.service.createAppPassword(context.account, {
        label: parsed.data.label,
        access: parsed.data.access,
      });
      // The only response that ever carries the password.
      return privateJsonResponse({
        account: await accountSnapshot(context),
        appPassword: created.appPassword,
      });
    }
    case "revokeAppPassword":
      await context.service.revokeAppPassword(
        context.account,
        parsed.data.appPasswordId,
      );
      return accountResponse(await accountSnapshot(context));
    case "forgetSignInApproval":
      await context.service.forgetSignInApproval(
        context.account,
        parsed.data.clientId,
      );
      return accountResponse(await accountSnapshot(context));
    case "removeLinkedBrain": {
      const revoked = await context.service.removeLinkedBrain(
        context.account,
        parsed.data.linkedBrainId,
      );
      return withClearedSessionCookies(
        privateJsonResponse({ revoked, signedOut: true }),
        request,
      );
    }
    case "revokeAllSessions": {
      const revoked = await context.service.revokeAllSessions(context.account);
      return withClearedSessionCookies(
        privateJsonResponse({ revoked, signedOut: true }),
        request,
      );
    }
  }
}

async function handlePluginSettingsMutation(
  request: Request,
  context: AccountRouteContext,
): Promise<Response> {
  const requestError = requireSameOriginJson(request);
  if (requestError) return requestError;
  if (!context.accountSettings) {
    return privateJsonResponse(
      { error: "Account settings runtime is unavailable" },
      503,
    );
  }
  const parsed = pluginSettingsMutationSchema.safeParse(
    await readJsonRequest(request),
  );
  if (!parsed.success) {
    return privateJsonResponse(
      { error: "Invalid account settings request" },
      400,
    );
  }
  if (parsed.data.action === "save") {
    await context.accountSettings.save(
      parsed.data.definitionId,
      context.account.userId,
      parsed.data.values,
    );
  } else {
    await context.accountSettings.delete(
      parsed.data.definitionId,
      context.account.userId,
    );
  }
  return accountResponse(await accountSnapshot(context));
}

async function accountSnapshot(
  context: AccountRouteContext,
): Promise<AuthAccountSnapshot> {
  const account = await context.service.getSnapshot(context.account);
  const pluginSettings = context.accountSettings
    ? await context.accountSettings.listForms(context.account.userId)
    : [];
  return { ...account, pluginSettings: [...pluginSettings] };
}

async function handlePasskeyOptions(
  request: Request,
  context: AccountRouteContext,
): Promise<Response> {
  const requestError = requireSameOriginJson(request);
  if (requestError) return requestError;
  if (!emptyJsonSchema.safeParse(await readJsonRequest(request)).success) {
    return privateJsonResponse({ error: "Invalid passkey request" }, 400);
  }

  return privateJsonResponse(
    await context.service.generatePasskeyRegistrationOptions(
      context.account,
      webAuthnRequestContext(request),
    ),
  );
}

async function handlePasskeyVerify(
  request: Request,
  context: AccountRouteContext,
): Promise<Response> {
  const requestError = requireSameOriginJson(request);
  if (requestError) return requestError;
  const credential = registrationResponseSchema.safeParse(
    await readJsonRequest(request),
  );
  if (!credential.success) {
    return privateJsonResponse({ error: "Invalid passkey response" }, 400);
  }

  const verified = await context.service.verifyPasskeyRegistration(
    context.account,
    credential.data,
    webAuthnRequestContext(request),
  );
  if (!verified) {
    return privateJsonResponse({ error: "Passkey registration failed" }, 400);
  }
  return privateJsonResponse({
    verified: true,
    account: await accountSnapshot(context),
  });
}

function accountResponse(account: AuthAccountSnapshot): Response {
  return privateJsonResponse({ account });
}

function withClearedSessionCookies(
  response: Response,
  request: Request,
): Response {
  const headers = new Headers(response.headers);
  headers.append(
    "Set-Cookie",
    clearAuthSessionCookie(isSecureRequest(request)),
  );
  clearNotificationCookie(request, headers);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
