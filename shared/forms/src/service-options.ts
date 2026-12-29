import type { WebRouteRole } from "@brains/contracts";
import type { BaseEntity } from "@brains/sdk/internal/entity-runtime";
import type { ServiceRuntime } from "@brains/sdk/internal/service-runtime";
import type { FormCopy } from "./copy";
import type { FormDefinition, FormDefinitionInput } from "./definition";
import type { FormSectionRenderer } from "./http";
import type { FormInboxActions } from "./inbox";
import type { FormPolicyOverrides } from "./policy";
import type { FormDraft } from "./render";
import type { FormStarter } from "./starters";
import type { FormTarget } from "./target";

/** A form a target package ships. */
export interface BuiltInForm {
  definition: FormDefinitionInput;
  /** What the engine says around it, in the package's own words. */
  copy?: FormCopy | undefined;
  /** A draft from the link that opened it. */
  prefill?: ((url: URL) => FormDraft) | undefined;
  /** Where its state lives, when not under `forms.<id>`. */
  state?: { admission: string; storage: string } | undefined;
  /** Its entry in the brain's list of endpoints. */
  endpoint?: { label: string; priority: number } | undefined;
  /** The well-known role its page and post claim. */
  role?: WebRouteRole | undefined;
  /** Where a saved post sends the visitor instead of its thanks page, such as
   * the page of the record it became. Given the record's id; a path on the
   * brain's own origin. */
  saved?: ((id: string) => string) | undefined;
  /** Its own section in place of the engine's, such as an editor around its
   * one field; the engine still issues the token and handles the post. */
  render?: FormSectionRenderer | undefined;
  /** When a visitor is issued its token; see `FormHttpOptions.tokenAt`. */
  tokenAt?: "page" | "save" | undefined;
}

export interface FormServiceOptions<E extends BaseEntity> {
  /** Names the service in its errors and health, such as "Contact". */
  label: string;
  target: FormTarget<E>;
  forms: BuiltInForm[];
  /** New forms for the target that Studio offers to start from. */
  starters?: readonly FormStarter[] | undefined;
  overrides?: FormPolicyOverrides | undefined;
  /** What the package does with a form's record once it is stored, such as
   * queueing a job of its own; the queue holds ids, never submitted content. */
  stored?: ((form: FormDefinition, id: string) => Promise<void>) | undefined;
  /** What the package offers on its records in the Inbox, beside Done. */
  inboxActions?: FormInboxActions<E> | undefined;
  /** The package's own recovery, run with the engine's maintenance: at
   * start and daily. A failure fails the maintenance. */
  maintain?: ((signal: AbortSignal) => Promise<void>) | undefined;
}

/** What the engine runs on: a target package's service runtime, as the
 * forms engine's service class read its context. */
export type FormRuntime = Pick<
  ServiceRuntime,
  | "pluginId"
  | "executionOnly"
  | "logger"
  | "siteUrl"
  | "localSiteUrl"
  | "preferLocalUrls"
  | "previewUrl"
  | "themeCSS"
  | "entityReads"
  | "entityWrites"
  | "permissions"
  | "classRuntimeState"
  | "identity"
  | "hasPlugin"
  | "routeByRole"
  | "inboxSource"
  | "template"
  | "messaging"
  | "answer"
  | "listen"
  | "jobs"
  | "recurringCheck"
  | "operationalHealth"
  | "endpoint"
>;
