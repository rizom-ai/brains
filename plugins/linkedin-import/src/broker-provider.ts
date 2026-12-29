import type { OAuthBrokerProvider } from "@brains/contracts";
import {
  createLinkedInBrokerProvider as createProvider,
  PORTABILITY_SCOPES,
} from "@brains/linkedin-oauth";

/**
 * LinkedIn's adapter for the managed OAuth broker, composed by the brain
 * catalog: consent for the profile import's portability scope.
 */
export function createLinkedInBrokerProvider(app: {
  clientId: string;
  clientSecret: string;
}): OAuthBrokerProvider {
  return createProvider({ ...app, scopes: PORTABILITY_SCOPES });
}
