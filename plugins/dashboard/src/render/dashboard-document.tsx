/** @jsxImportSource react */
import { DEFAULT_FAVICON_HREF } from "@brains/contracts";
import {
  CONSOLE_CLIMATE_SCRIPT,
  CONSOLE_FONTS_URL,
  CONSOLE_PALETTE_SCRIPT,
  resolveConsoleThemeCSS,
  usesConsoleWebFonts,
} from "@brains/console-theme";
import type { JSX } from "react";
import {
  OperatorDocumentBody,
  OperatorPage,
  OperatorFrame,
  OperatorCanvas,
  OperatorSections,
} from "@brains/operator-view-react";
import { Colophon } from "./colophon";
import { AskPanel } from "./ask-panel";
import { openAskHref } from "./doors";
import { TabBar } from "./dashboard-tabs";
import { KnowledgeMapPanel } from "./knowledge-map";
import { Masthead } from "./masthead";
import { OverviewPanel } from "./overview-panel";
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
  const networkCount =
    proximityMap?.points.filter((point) => point.status !== "archived")
      .length ?? 0;
  const now = new Date();

  return (
    <html lang="en" data-climate="instrument" data-theme="dark">
      <head>
        <meta charSet="utf-8" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1.0, viewport-fit=cover"
        />
        <title>{input.title}</title>
        <link rel="icon" type="image/svg+xml" href={DEFAULT_FAVICON_HREF} />
        <script dangerouslySetInnerHTML={{ __html: CONSOLE_CLIMATE_SCRIPT }} />
        {usesConsoleWebFonts(input.themeCSS) && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link
              rel="preconnect"
              href="https://fonts.gstatic.com"
              crossOrigin="anonymous"
            />
            <link href={CONSOLE_FONTS_URL} rel="stylesheet" />
          </>
        )}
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
              __html: resolveConsoleThemeCSS(input.themeCSS),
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
          title={input.title}
          homeHref={dashboardPath}
          askHref={openAskHref(input)}
          loginHref={input.authAccess?.loginUrl ?? "/login"}
        />
        <OperatorPage className="console" data-component="dashboard:dashboard">
          <OperatorFrame
            className="frame"
            data-ui-tabs
            data-ui-tabs-default="overview"
            data-ui-tabs-hash="true"
          >
            <Masthead title={input.title} tagline={input.profile.description} />
            <TabBar
              knowledgeCount={input.appInfo.entities}
              networkCount={networkCount}
              askEnabled={input.askEnabled ?? false}
            />

            <OperatorCanvas className="canvas">
              <OperatorSections className="dashboard-tab-panels">
                <OverviewPanel input={input} />
                {input.askEnabled && <AskPanel />}
                <KnowledgeMapPanel
                  block={knowledgeMap}
                  entityTotal={input.appInfo.entities}
                />
                <ProximityMapPanel
                  block={proximityMap}
                  widget={proximityWidget}
                />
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
            </OperatorCanvas>
          </OperatorFrame>
        </OperatorPage>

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
