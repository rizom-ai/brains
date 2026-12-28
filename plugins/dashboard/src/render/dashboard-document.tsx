/** @jsxImportSource react */
import { DEFAULT_FAVICON_HREF } from "@brains/contracts";
import {
  CONSOLE_CLIMATE_SCRIPT,
  CONSOLE_PALETTE_SCRIPT,
} from "@brains/console-theme";
import { dashboardThemeCSS } from "./dashboard-theme";
import type { JSX } from "react";
import { OperatorDocumentBody } from "@brains/operator-view-react";
import { Colophon } from "./colophon";
import { QuestionDraft } from "./ask-panel";
import { openAskHref } from "./doors";
import { portraitPicks, publicCollections } from "./explorer-data";
import { readingPaths } from "./reading-paths";
import {
  ReadingIndex,
  Directory,
  OverviewLink,
  SharedWords,
} from "./reading-index";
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
  const picks = portraitPicks(input, collections);
  const paths = readingPaths(collections, input.references);
  const topics = collections.find((group) => group.id === "topics");
  const peers = collections.find((group) => group.id === "peers");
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
        <script
          nonce={input.nonce}
          dangerouslySetInnerHTML={{ __html: CONSOLE_CLIMATE_SCRIPT }}
        />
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
              __html: dashboardThemeCSS(),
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
          collections={collections}
          homeHref={dashboardPath}
          embeddedAsk={!!input.askEnabled}
          askHref={askHref}
          loginHref={input.authAccess?.loginUrl ?? "/login"}
        />
        <main
          className="brain-page brain-visit"
          data-component="dashboard:dashboard"
        >
          <Masthead input={input} collections={collections} picks={picks} />
          <div className="brain-screen" tabIndex={-1}>
            <OverviewLink />
            <div className="brain-split">
              <KnowledgeMapPanel
                block={knowledgeMap}
                entityTotal={input.appInfo.entities}
                featuredZone={picks.topics?.zone}
              />
              {(!!topics || !!picks.works || collections.length > 1) && (
                <div className="brain-catalog">
                  {collections.length > 1 && (
                    <a
                      className="brain-option brain-follow"
                      data-threads-link=""
                      hidden
                      href="#threads"
                    >
                      <span>
                        Follow a word
                        <small>Find the same word across public records</small>
                      </span>
                    </a>
                  )}
                  {topics && <Directory collection={topics} />}
                  {picks.works && (
                    <a className="brain-option" href="#works">
                      Published work
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="brain-screen" tabIndex={-1}>
            <OverviewLink />
            <div className="brain-split">
              <ProximityMapPanel
                block={proximityMap}
                widget={proximityWidget}
                count={peers?.items.length ?? 0}
              />
              {peers && <Directory collection={peers} />}
            </div>
          </div>
          {collections.length > 1 && <SharedWords />}
          {collections.map((collection) => (
            <ReadingIndex
              key={collection.id}
              collection={collection}
              pick={picks[collection.id]}
              host={input.title}
              paths={paths}
              askHref={askHref}
            />
          ))}
          <div className="brain-screen" tabIndex={-1}>
            <OverviewLink />
            <OverviewPanel input={input} />
            <Holdings input={input} />
            <SystemPanel
              input={input}
              now={now}
              hasKnowledgeMap={knowledgeMap !== undefined}
              knowledgeMapZones={knowledgeMap?.zones.length ?? 0}
              hasNetworkMap={proximityMap !== undefined && !!peers}
            />
          </div>
          {askHref && collections.length > 0 && (
            <QuestionDraft askHref={askHref} />
          )}
        </main>
        <Colophon appInfo={input.appInfo} />

        {input.assetUrls ? (
          <script data-dashboard-script src={input.assetUrls.dashboardScript} />
        ) : (
          <>
            <script
              nonce={input.nonce}
              dangerouslySetInnerHTML={{ __html: CONSOLE_PALETTE_SCRIPT }}
            />
            <script
              nonce={input.nonce}
              dangerouslySetInnerHTML={{ __html: DASHBOARD_UI_SCRIPT }}
            />
          </>
        )}
        {(input.widgetScripts ?? []).map((script, index) => (
          <script
            key={`widget-script:${index}`}
            data-dashboard-widget-script
            nonce={input.nonce}
            dangerouslySetInnerHTML={{ __html: script }}
          />
        ))}
      </OperatorDocumentBody>
    </html>
  );
}
