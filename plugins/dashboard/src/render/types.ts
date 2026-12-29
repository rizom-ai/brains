import type { PublishedQuestion, SocialLinkPlatform } from "@brains/contracts";
import type { DashboardAppearance } from "@brains/contracts/dashboard-appearance";
import type {
  AppInfo,
  EntityCount,
} from "@brains/sdk/internal/service-runtime";
import type { WidgetComponent } from "../widget-registry";
import type { WidgetData } from "../widget-schema";

export type { EntityCount };

export interface CharacterInput {
  name?: string;
  role: string;
  purpose: string;
  values: string[];
}

export interface ProfileInput {
  name: string;
  organization?: string | undefined;
  description?: string | undefined;
  website?: string | undefined;
  email?: string | undefined;
  socialLinks?:
    | readonly {
        platform: SocialLinkPlatform;
        url: string;
        label?: string | undefined;
      }[]
    | undefined;
}

export interface RenderableWidgetData extends WidgetData {
  component?: WidgetComponent | undefined;
}

export interface DashboardSessionPrincipal {
  displayName: string;
  role: "admin" | "trusted" | "public";
  permissionLevel: "admin" | "trusted" | "public";
}

export interface DashboardAuthAccess {
  principal?: DashboardSessionPrincipal;
  loginUrl: string;
  logoutUrl: string;
}

export interface DashboardAssetUrls {
  dashboardStyles: string;
  dashboardScript: string;
  themeStyles?: string;
}

/**
 * The brain's own readiness, as `/health/ready` reports it publicly: whether
 * it is ready and operational, and when it was checked. No check details.
 */
export interface DashboardReadiness {
  status: "ready" | "not_ready";
  operationalStatus: "operational" | "degraded";
  checkedAt: string;
}

export interface DashboardArtwork extends Pick<
  DashboardAppearance,
  "introduction" | "featured"
> {
  logo?: string;
  cover?: string;
}

export interface PublishedWork {
  id: string;
  title: string;
  type: string;
  url: string;
  excerpt?: string | undefined;
  year?: number;
}

export interface DashboardRenderInput {
  /** Marks the page's inline scripts as its own, for its Content-Security-Policy. */
  nonce?: string;
  title: string;
  baseUrl: string | undefined;
  widgets: Record<string, RenderableWidgetData>;
  questions?: readonly PublishedQuestion[];
  works?: readonly PublishedWork[];
  references?: readonly PublishedWork[];
  /** Client styles and scripts collected from first-party widget renderers. */
  widgetStyles?: string[];
  widgetScripts?: string[];
  assetUrls?: DashboardAssetUrls;
  dashboardPath?: string;
  askHref?: string;
  askEnabled?: boolean;
  character: CharacterInput;
  profile: ProfileInput;
  appInfo: Omit<AppInfo, "version" | "uptime">;
  /** What only an admin sees of the running brain. */
  runtime?: Pick<AppInfo, "version" | "uptime">;
  artwork?: DashboardArtwork;
  authAccess?: DashboardAuthAccess;
  /** Unset when the brain's readiness could not be read. */
  readiness?: DashboardReadiness;
}

// exactOptionalPropertyTypes = true treats `x?: string` and
// `x: string | undefined` differently. The handler explicitly passes
// `baseUrl` (including when the value is undefined), so the shape
// above matches exactly what the handler builds.
