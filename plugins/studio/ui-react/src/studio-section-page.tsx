/** @jsxImportSource react */
import { Button, toneText } from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";
import {
  navigationPageHref,
  type NavigationItem,
  type NavigationPage,
  type NavigationSection,
} from "../../src/navigation-tree";
import type {
  SectionBand,
  SectionEntry,
  SectionPage,
} from "../../src/section-contract";
import { composedSection, STUDIO_TYPES_ID } from "../../src/section-pages";
import type { StudioWorkspaceInfo } from "./api";
import { isPlainLinkClick } from "./link-click";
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
  const hasBands = id === "work" || id === "library" || id === "publish";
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
      ) : id && (hasBands || id === "settings") ? (
        <LiveSection {...props} id={id} section={section} hasBands={hasBands} />
      ) : (
        section && <SectionMap section={section} navigation={navigation} />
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
    hasBands: boolean;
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
  const [first] = data?.pages ?? [];
  // A page further on continues the first one's bands.
  const bands = (first?.bands ?? []).map((band) => ({
    ...band,
    entries: (data?.pages ?? []).flatMap(
      ({ bands: more }) =>
        more.find((entry) => entry.id === band.id)?.entries ?? [],
    ),
  }));
  return (
    <>
      {id === "library" && section && (
        <TypeFilter section={section} navigation={navigation} />
      )}
      {!first && props.hasBands && (
        <StudioStatus {...(error ? { tone: "error" as const } : {})}>
          {error
            ? "This could not be read. It tries again shortly."
            : "Loading…"}
        </StudioStatus>
      )}
      {bands.length > 0 && (
        <div {...stylex.props(s.bands, bands.length > 1 && s.bandsPair)}>
          {bands.map((band) => (
            <Band key={band.id} band={band} onNavigate={props.onNavigate} />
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
  onNavigate: (href: string) => void;
}): ReactElement {
  const { band } = props;
  const headingId = `section-band-${band.id}`;
  return (
    <section aria-labelledby={headingId} data-section-band={band.id}>
      <h2 id={headingId} {...stylex.props(s.bandHead)}>
        {band.title}
      </h2>
      {band.entries.length === 0 ? (
        <p {...stylex.props(s.empty)}>{band.empty}</p>
      ) : (
        <ul {...stylex.props(s.list)}>
          {band.entries.map((entry) => (
            <li
              key={`${entry.entityType}/${entry.id}/${entry.due?.label ?? ""}`}
            >
              <a
                href={entry.href}
                {...stylex.props(s.entry)}
                onClick={(event) => {
                  if (!isPlainLinkClick(event)) return;
                  event.preventDefault();
                  props.onNavigate(entry.href);
                }}
              >
                <span {...stylex.props(s.entryTitle)}>{entry.title}</span>
                <EntryNote entry={entry} />
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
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
    />
  );
}

function PageMap(props: {
  label: string;
  items: readonly NavigationItem[];
  navigation: NavigationProps;
  states?: States | undefined;
}): ReactElement {
  const { navigation, states } = props;
  return (
    <ul {...stylex.props(s.list, s.map)} aria-label={props.label}>
      {props.items.map((item) => {
        const attention = itemAttention(item, navigation.workspaceBadges);
        const state = states?.[item.id];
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
