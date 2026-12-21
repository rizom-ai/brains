/** @jsxImportSource react */
import { DEFAULT_FAVICON_HREF } from "@brains/contracts";
import {
  CONSOLE_CLIMATE_SCRIPT,
  CONSOLE_PALETTE_SCRIPT,
} from "@brains/console-theme";
import { RIZOM_CONSOLE_CSS } from "@brains/brand-rizom/console";
import type { JSX } from "react";
import {
  OperatorDocumentBody,
  OperatorSections,
} from "@brains/operator-view-react";
import { Colophon } from "./colophon";
import { openAskHref } from "./doors";
import { publicCollections } from "./explorer-data";
import { KnowledgeMapPanel } from "./knowledge-map";
import { Masthead } from "./masthead";
import { OverviewPanel, Holdings } from "./overview-panel";
import { PublicHeader } from "./public-header";
import { ProximityMapPanel } from "./proximity-map";
import { SystemPanel } from "./system-panel";
import {
  findCartesianMap,
  findRadialMap,
  findRenderableWidget,
} from "./public-card-data";
import { DASHBOARD_STYLES } from "./styles";
import type { DashboardRenderInput } from "./types";
import { DASHBOARD_UI_SCRIPT } from "./ui-script";

export function DashboardDocument({
  input,
}: {
  input: DashboardRenderInput;
}): JSX.Element {
  const knowledgeMap = findCartesianMap(input.widgets);
  const proximityMap = findRadialMap(input.widgets);
  const proximityWidget = findRenderableWidget(
    input.widgets,
    "agent-discovery",
    "agent-proximity",
  );
  const dashboardPath = input.dashboardPath ?? "/dashboard";
  const askHref = openAskHref(input);
  const collections = publicCollections(input, knowledgeMap, proximityMap);
  const networkCount =
    collections.find((group) => group.id === "peers")?.items.length ?? 0;
  const now = new Date();

  return (
    <html
      lang="en"
      data-brand="rizom"
      data-climate="instrument"
      data-theme="dark"
      data-profile-accent={input.artwork?.accent}
    >
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, viewport-fit=cover"
        />
        <title>{input.title}</title>
        <link rel="icon" type="image/svg+xml" href={DEFAULT_FAVICON_HREF} />
        <script dangerouslySetInnerHTML={{ __html: CONSOLE_CLIMATE_SCRIPT }} />
        {input.assetUrls?.themeStyles ? (
          <link
            data-dashboard-theme
            rel="stylesheet"
            href={input.assetUrls.themeStyles}
          />
        ) : (
          <style
            data-dashboard-theme
            dangerouslySetInnerHTML={{
              __html: RIZOM_CONSOLE_CSS,
            }}
          />
        )}
        {input.assetUrls ? (
          <link
            data-dashboard-styles
            rel="stylesheet"
            href={input.assetUrls.dashboardStyles}
          />
        ) : (
          <style
            data-dashboard-styles
            dangerouslySetInnerHTML={{ __html: DASHBOARD_STYLES }}
          />
        )}
        {input.widgetStyles && input.widgetStyles.length > 0 && (
          <style
            data-dashboard-widget-styles
            dangerouslySetInnerHTML={{
              __html: input.widgetStyles.join("\n\n"),
            }}
          />
        )}
      </head>
      <OperatorDocumentBody>
        <PublicHeader
          collections={collections}
          homeHref={dashboardPath}
          askHref={askHref}
          loginHref={input.authAccess?.loginUrl ?? "/login"}
        />
        <main className="brain-page" data-component="dashboard:dashboard">
          <Masthead
            input={input}
            askHref={askHref}
            collections={collections}
            networkCount={networkCount}
          />
          <OperatorSections className="brain-chapters">
            <KnowledgeMapPanel
              block={knowledgeMap}
              entityTotal={input.appInfo.entities}
            />
            <Holdings input={input} />
            <ProximityMapPanel block={proximityMap} widget={proximityWidget} />
            <OverviewPanel input={input} />
            <SystemPanel
              input={input}
              now={now}
              hasKnowledgeMap={knowledgeMap !== undefined}
              knowledgeMapZones={knowledgeMap?.zones.length ?? 0}
              hasNetworkMap={proximityMap !== undefined && networkCount > 0}
            />
          </OperatorSections>
          <Colophon
            title={input.title}
            appInfo={input.appInfo}
            baseUrl={input.baseUrl}
          />
        </main>

        {input.assetUrls ? (
          <script data-dashboard-script src={input.assetUrls.dashboardScript} />
        ) : (
          <>
            <script
              dangerouslySetInnerHTML={{ __html: CONSOLE_PALETTE_SCRIPT }}
            />
            <script dangerouslySetInnerHTML={{ __html: DASHBOARD_UI_SCRIPT }} />
          </>
        )}
        {(input.widgetScripts ?? []).map((script, index) => (
          <script
            key={`widget-script:${index}`}
            data-dashboard-widget-script
            dangerouslySetInnerHTML={{ __html: script }}
          />
        ))}
      </OperatorDocumentBody>
    </html>
  );
}
