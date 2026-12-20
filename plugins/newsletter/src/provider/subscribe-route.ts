import { FORM_POLICY_DEFAULTS, FormAdmission } from "@brains/forms";
import type {
  ApiRouteDefinition,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";

export interface SignupState {
  readonly admission?: FormAdmission;
}

/** Signup has one POST and no token exchange. Charge every attempt, including
 * malformed bodies, against the forms submission limits before reading it. */
export function signupAdmission(runtime: ServiceRuntime): FormAdmission {
  const policy = FORM_POLICY_DEFAULTS.admission;
  return new FormAdmission(
    runtime.classRuntimeState,
    {
      ...policy,
      globalRequests: policy.globalSubmissions,
      networkRequests: policy.networkSubmissions,
    },
    { namespace: "newsletter.signup.admission", idPrefix: "signup" },
  );
}

export function subscribeRoute(
  state: SignupState | undefined,
): ApiRouteDefinition {
  return {
    path: "/subscribe",
    method: "POST",
    tool: "newsletter_signup",
    public: true,
    successRedirect: "/subscribe/thanks",
    errorRedirect: "/subscribe/error",
    admit: async (visitor): Promise<Response | null> => {
      const result = await state?.admission?.checkRequest(visitor);
      if (result?.kind === "allowed") return null;
      const reason = result?.reason;
      const status =
        reason === "rate-limited"
          ? 429
          : reason === "invalid-network"
            ? 403
            : 503;
      return Response.json(
        {
          success: false,
          error: "Could not process your signup. Please try again later.",
        },
        { status, headers: { "Cache-Control": "no-store" } },
      );
    },
  };
}
