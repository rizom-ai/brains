/** @jsxImportSource react */
import { Button, toneText } from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReactElement, ReactNode } from "react";
import {
  navigationPageHref,
  type NavigationItem,
  type NavigationPage,
  type NavigationSection,
} from "../../src/navigation-tree";
import type {
  SectionBand,
  SectionEntry,
  SectionLine,
  SectionPage,
} from "../../src/section-contract";
import { composedSection, STUDIO_TYPES_ID } from "../../src/section-pages";
import type { StudioWorkspaceInfo } from "./api";
import { useConnectionAttention } from "./connection-attention";
import { isPlainLinkClick } from "./link-click";
import { nextStep } from "./section-next-step";
import { useStudioApi } from "./studio-api-context";
import {
  deriveNavigationModel,
  itemAttention,
  openNavigationPage,
  type NavigationProps,
} from "./studio-navigation-model";
import { StudioPageHead, studioAccessRequirement } from "./studio-page-head";
import { getStudioRouterBasePath } from "./studio-router";
import { sectionPageStyles as s } from "./studio-section-page.styles";
import { StudioStatus } from "./studio-status";
import { formatDay, formatUpdated } from "./ui-utils";

/** How often an open section page asks again. */
const REFRESH_MS = 30_000;

type States = SectionPage["states"];

interface SectionPageProps {
  workspace: StudioWorkspaceInfo;
  navigation: NavigationProps;
  /** Opens a Studio path in place. */
  onNavigate: (href: string) => void;
}

/**
 * The page a section opens on: what is new in it, then its pages. The pages
 * come from the menu's own tree, so this lists what the menu lists.
 */
export default function StudioSectionPage(
  props: SectionPageProps,
): ReactElement {
  const { workspace, navigation } = props;
  const { sections } = deriveNavigationModel(navigation);
  const id = composedSection(workspace.id);
  const section = sections.find((entry) => entry.id === (id ?? "library"));
  return (
    <div {...stylex.props(s.page)} data-studio-section-page={workspace.id}>
      <StudioPageHead
        model={{
          access: studioAccessRequirement(workspace.permission),
          title: workspace.label,
          totals: [],
        }}
        intro={workspace.description}
      />
      {workspace.id === STUDIO_TYPES_ID && section ? (
        <PageMap
          label="All types"
          items={libraryTypes(section).map(asItem)}
          navigation={navigation}
        />
      ) : (
        id && <LiveSection {...props} id={id} section={section} />
      )}
    </div>
  );
}

const asItem = (page: NavigationPage): NavigationItem => ({
  ...page,
  parts: [],
  menu: [],
});

/** Every kind of entry the Library holds, the ones off the menu too. */
function libraryTypes(section: NavigationSection): NavigationPage[] {
  return [...section.items, ...section.offMenu].filter(
    ({ kind }) => kind === "type",
  );
}

function LiveSection(
  props: SectionPageProps & {
    id: NonNullable<ReturnType<typeof composedSection>>;
    section: NavigationSection | undefined;
  },
): ReactElement {
  const { id, section, navigation } = props;
  const api = useStudioApi();
  const { data, error, hasNextPage, isFetchingNextPage, fetchNextPage } =
    useInfiniteQuery({
      queryKey: ["studio", "section", id],
      queryFn: ({ pageParam }) => api.fetchSection(id, pageParam),
      initialPageParam: 0,
      getNextPageParam: ({ next }: SectionPage) => next,
      refetchInterval: REFRESH_MS,
    });
  const connections = useConnectionAttention(
    id === "settings" ? (navigation.workspaces ?? []) : [],
  );
  const [first] = data?.pages ?? [];
  // A page further on continues the first one's bands.
  const bands = (first?.bands ?? []).map((band) => ({
    ...band,
    entries: (data?.pages ?? []).flatMap(
      ({ bands: more }) =>
        more.find((entry) => entry.id === band.id)?.entries ?? [],
    ),
    ...(band.id === "attention" && {
      lines: [...(band.lines ?? []), ...connections.lines],
      ...(connections.pending && { empty: "Checking connections…" }),
    }),
  }));
  const told = new Set(
    bands.flatMap(({ lines = [] }) => lines.map(({ page }) => page)),
  );
  return (
    <>
      {id === "library" && section && (
        <TypeFilter section={section} navigation={navigation} />
      )}
      {!first && (
        <StudioStatus {...(error ? { tone: "error" as const } : {})}>
          {error
            ? "This could not be read. It tries again shortly."
            : "Loading…"}
        </StudioStatus>
      )}
      {bands.length > 0 && (
        <div {...stylex.props(s.bands, bands.length > 1 && s.bandsPair)}>
          {bands.map((band) => (
            <Band
              key={band.id}
              band={band}
              navigation={navigation}
              onNavigate={props.onNavigate}
            />
          ))}
        </div>
      )}
      {hasNextPage && (
        <div {...stylex.props(s.more)}>
          <Button
            type="button"
            variant="secondary"
            disabled={isFetchingNextPage}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading…" : "Show older entries"}
          </Button>
        </div>
      )}
      {section && id !== "library" && (
        <SectionMap
          section={section}
          navigation={navigation}
          states={first?.states}
          told={told}
        />
      )}
    </>
  );
}

/** One type of the Library at a time: each opens that type's own list. */
function TypeFilter(props: {
  section: NavigationSection;
  navigation: NavigationProps;
}): ReactElement | null {
  const types = props.section.items.filter(({ kind }) => kind === "type");
  if (types.length === 0) return null;
  return (
    <nav {...stylex.props(s.filter)} aria-label="Filter by type">
      <span {...stylex.props(s.chip, s.chipOn)} aria-current="true">
        Everything
      </span>
      {types.map((page) => (
        <PageLink
          key={page.key}
          page={page}
          navigation={props.navigation}
          style={s.chip}
        >
          {page.label}
          {page.tally !== undefined && (
            <span {...stylex.props(s.count)}>{page.tally}</span>
          )}
        </PageLink>
      ))}
    </nav>
  );
}

function Band(props: {
  band: SectionBand;
  navigation: NavigationProps;
  onNavigate: (href: string) => void;
}): ReactElement {
  const { band, onNavigate } = props;
  const { entries, lines = [] } = band;
  const step =
    entries.length + lines.length === 0
      ? nextStep(band.id, props.navigation)
      : null;
  const headingId = `section-band-${band.id}`;
  return (
    <section aria-labelledby={headingId} data-section-band={band.id}>
      <h2 id={headingId} {...stylex.props(s.bandHead)}>
        {band.title}
      </h2>
      {entries.length + lines.length === 0 ? (
        <p {...stylex.props(s.empty)}>
          {band.empty}
          {step && (
            <PathLink href={step.href} onNavigate={onNavigate} style={s.step}>
              {step.label}
            </PathLink>
          )}
        </p>
      ) : (
        <ul {...stylex.props(s.list)}>
          {lines.map((line) => (
            <li key={line.id}>
              <PathLink
                href={line.href}
                onNavigate={onNavigate}
                style={s.entry}
              >
                <span {...stylex.props(s.entryTitle)}>{line.title}</span>
                <LineNote line={line} />
              </PathLink>
            </li>
          ))}
          {entries.map((entry) => (
            <li
              key={`${entry.entityType}/${entry.id}/${entry.due?.label ?? ""}`}
            >
              <PathLink
                href={entry.href}
                onNavigate={onNavigate}
                style={s.entry}
              >
                <span {...stylex.props(s.entryTitle)}>{entry.title}</span>
                <EntryNote entry={entry} />
              </PathLink>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A link to an address in Studio, opened in place. */
function PathLink(props: {
  href: string;
  onNavigate: (href: string) => void;
  style: stylex.StyleXStyles;
  children: ReactNode;
}): ReactElement {
  return (
    <a
      href={props.href}
      {...stylex.props(props.style)}
      onClick={(event) => {
        if (!isPlainLinkClick(event)) return;
        event.preventDefault();
        props.onNavigate(props.href);
      }}
    >
      {props.children}
    </a>
  );
}

function LineNote({ line }: { line: SectionLine }): ReactElement | null {
  return line.detail ? (
    <span {...stylex.props(s.entryNote, toneText(line.tone))}>
      {line.detail}
    </span>
  ) : null;
}

function EntryNote({ entry }: { entry: SectionEntry }): ReactElement {
  const tone = entry.failed || entry.due?.overdue ? "error" : undefined;
  const note = entry.due
    ? `${entry.due.label} ${formatDay(entry.due.day)}`
    : entry.failed
      ? "Did not go out"
      : entry.at
        ? formatUpdated(entry.at)
        : "";
  return (
    <span {...stylex.props(s.entryNote)}>
      {entry.typeLabel}
      {note && (
        <>
          {" · "}
          <span {...stylex.props(toneText(tone))}>
            {note}
            {entry.due?.overdue && ", overdue"}
          </span>
        </>
      )}
    </span>
  );
}

function SectionMap(props: {
  section: NavigationSection;
  navigation: NavigationProps;
  states?: States | undefined;
  told?: ReadonlySet<string | undefined> | undefined;
}): ReactElement {
  const { section } = props;
  return (
    <PageMap
      label={`Pages in ${section.label}`}
      items={[
        ...section.items,
        ...[...section.menu, ...section.offMenu].map(asItem),
      ]}
      navigation={props.navigation}
      states={props.states}
      told={props.told}
    />
  );
}

function PageMap(props: {
  label: string;
  items: readonly NavigationItem[];
  navigation: NavigationProps;
  states?: States | undefined;
  /** The pages whose state is above already, with the reason. */
  told?: ReadonlySet<string | undefined> | undefined;
}): ReactElement {
  const { navigation, states, told } = props;
  return (
    <ul {...stylex.props(s.list, s.map)} aria-label={props.label}>
      {props.items.map((item) => {
        const isTold = told?.has(item.id) ?? false;
        const attention = isTold
          ? 0
          : itemAttention(item, navigation.workspaceBadges);
        const state = isTold ? undefined : states?.[item.id];
        const inside = [...item.parts.slice(1), ...item.menu];
        return (
          <li key={item.key} {...stylex.props(s.tile)}>
            <PageLink page={item} navigation={navigation} style={s.tileLink}>
              {item.label}
              {item.tally !== undefined && (
                <span {...stylex.props(s.count)}>{item.tally}</span>
              )}
            </PageLink>
            {item.about && <p {...stylex.props(s.about)}>{item.about}</p>}
            {attention > 0 && (
              <p {...stylex.props(s.state, toneText("warn"))}>
                {attention} {attention === 1 ? "needs" : "need"} you
              </p>
            )}
            {state && (
              <p {...stylex.props(s.state, toneText(state.tone))}>
                {state.label}
              </p>
            )}
            {inside.length > 0 && (
              <p {...stylex.props(s.inside)}>
                {inside.map((page) => (
                  <PageLink
                    key={page.key}
                    page={page}
                    navigation={navigation}
                    style={s.insideLink}
                  >
                    {page.label}
                  </PageLink>
                ))}
              </p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function PageLink(props: {
  page: NavigationPage;
  navigation: NavigationProps;
  style: stylex.StyleXStyles;
  children: ReactElement | string | (ReactElement | string | false)[];
}): ReactElement {
  return (
    <a
      href={navigationPageHref(getStudioRouterBasePath(), props.page)}
      {...stylex.props(props.style)}
      onClick={(event) => {
        if (!isPlainLinkClick(event)) return;
        event.preventDefault();
        openNavigationPage(props.page, props.navigation);
      }}
    >
      {props.children}
    </a>
  );
}
