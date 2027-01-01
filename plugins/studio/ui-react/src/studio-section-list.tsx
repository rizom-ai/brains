/** @jsxImportSource react */
import { useId, type ReactElement } from "react";
import {
  navigationPageHref,
  type NavigationItem,
  type NavigationSection,
  type StudioArea,
} from "../../src/navigation-tree";
import { isPlainLinkClick } from "./link-click";
import {
  itemAttention,
  openNavigationPage,
  sectionAttention,
  type NavigationModel,
  type NavigationProps,
} from "./studio-navigation-model";
import {
  navigationClassName as navClass,
  navigationStyles as nav,
} from "./studio-navigation.styles";
import { getStudioRouterBasePath } from "./studio-router";
import type { NavigationTree } from "./use-navigation-tree";

const areaMarks: Record<StudioArea, string> = {
  home: "M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-6h4v6",
  work: "M4 5h16v15H4z M8 12.5l3 3 5.5-6",
  library:
    "M12 5v16 M12 5C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 1z",
  publish: "M12 3v12 M7 8l5-5 5 5 M4 15v5h16v-5",
  chat: "M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 3v-3a2 2 0 0 1-2-2V6a2 2 0 0 1 3-2z",
  brain:
    "M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1z M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1",
  settings:
    "M4 7h9 M19 7h1 M4 17h1 M11 17h9 M16 4.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z M8 14.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
};

/** A section's icon; it stands in for the name while the rail is folded. */
export function StudioAreaMark({ area }: { area: StudioArea }): ReactElement {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={areaMarks[area]} />
    </svg>
  );
}

interface SectionListProps {
  model: NavigationModel;
  tree: NavigationTree;
  navigation: NavigationProps;
  /** Only the icons: the desktop rail, folded. */
  collapsed?: boolean | undefined;
  /** Rows a finger can hit: the phone's drawer. */
  touch?: boolean | undefined;
  /** A page was picked, the open one included. */
  onPicked?: (() => void) | undefined;
}

/**
 * Studio's sections, and under the open one its pages. The sidebar and the
 * phone's drawer both draw this, so they cannot list different things. A
 * section's name opens its page; the arrow only lists what is in it.
 */
export function StudioSectionList(props: SectionListProps): ReactElement {
  const { sections } = props.model;
  const upper = sections.filter(({ id }) => id !== "settings");
  const settings = sections.filter(({ id }) => id === "settings");
  return (
    <>
      <div className={navClass("studio-leaf-scroll", nav.leafScroll)}>
        {upper.map((section) => (
          <Section key={section.id} {...props} section={section} />
        ))}
      </div>
      {settings.length > 0 && (
        <div className={navClass("studio-navigation-foot", nav.areaFoot)}>
          {settings.map((section) => (
            <Section key={section.id} {...props} section={section} />
          ))}
        </div>
      )}
    </>
  );
}

function Section(
  props: SectionListProps & { section: NavigationSection },
): ReactElement {
  const { section, model, tree, navigation, collapsed, touch } = props;
  const listId = useId();
  const { place, current } = model;
  const here = place?.section.id === section.id;
  const expandable = section.listed && !collapsed;
  const listed = expandable && tree.openArea === section.id;
  const attention = sectionAttention(section, navigation.workspaceBadges);
  const open = (page: Parameters<typeof openNavigationPage>[0]): void => {
    openNavigationPage(page, navigation);
    props.onPicked?.();
  };
  return (
    <section
      aria-label={section.label}
      className={navClass("studio-area", nav.section)}
    >
      <div className={navClass("", nav.areaRow)}>
        <a
          className={navClass(
            here ? "studio-area-link active" : "studio-area-link",
            nav.areaLink,
            touch && nav.areaTouch,
            listed && nav.areaOpen,
            here && nav.areaActive,
            collapsed && nav.collapsedLink,
          )}
          href={navigationPageHref(getStudioRouterBasePath(), section.landing)}
          data-studio-section={section.id}
          aria-label={section.label}
          title={collapsed ? section.label : undefined}
          aria-current={
            !here
              ? undefined
              : section.landing.key === current
                ? "page"
                : "true"
          }
          aria-description={
            attention > 0
              ? `${attention} ${attention === 1 ? "needs" : "need"} you`
              : undefined
          }
          onClick={(event) => {
            if (!isPlainLinkClick(event)) return;
            event.preventDefault();
            open(section.landing);
          }}
        >
          <b className={navClass("", nav.ordinal, here && nav.ordinalActive)}>
            <StudioAreaMark area={section.id} />
          </b>
          <span
            data-area-label={section.label}
            className={navClass(
              "",
              nav.areaLabel,
              collapsed && nav.collapsedLabel,
            )}
          >
            {section.label}
            {attention > 0 && (
              <small
                className={navClass(
                  "",
                  nav.count,
                  touch && nav.areaCountTouch,
                  here && nav.countActive,
                )}
              >
                {attention}
              </small>
            )}
          </span>
          {collapsed && attention > 0 && (
            <span
              className={navClass("", nav.attentionDot)}
              aria-hidden="true"
            />
          )}
        </a>
        {expandable && (
          <button
            type="button"
            className={navClass(
              "studio-area-toggle",
              nav.areaToggle,
              here && nav.areaToggleActive,
              touch && nav.areaToggleTouch,
            )}
            aria-label={`${section.label} pages`}
            aria-expanded={listed}
            aria-controls={listed ? listId : undefined}
            onClick={() => tree.toggleArea(section.id)}
          >
            <svg
              className={navClass(
                "",
                nav.disclosure,
                listed && nav.disclosureOpen,
              )}
              width="14"
              height="14"
              viewBox="0 0 16 16"
              aria-hidden="true"
              focusable="false"
            >
              <path d="m6 4 4 4-4 4" />
            </svg>
          </button>
        )}
      </div>
      {listed && (
        <ul
          id={listId}
          className={navClass("studio-leaf-rail", nav.leaf, nav.list)}
          aria-label={`${section.label} pages`}
        >
          {section.items.map((item) => (
            <Leaf
              key={item.key}
              item={item}
              active={place?.item?.key === item.key}
              attention={itemAttention(item, navigation.workspaceBadges)}
              touch={touch}
              onOpen={() => open(item)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function Leaf(props: {
  item: NavigationItem;
  active: boolean;
  attention: number;
  touch: boolean | undefined;
  onOpen: () => void;
}): ReactElement {
  const { item, active, attention } = props;
  const count = attention > 0 ? attention : item.tally;
  return (
    <li>
      <a
        href={navigationPageHref(getStudioRouterBasePath(), item)}
        className={navClass(
          active ? "studio-leaf-link active" : "studio-leaf-link",
          nav.leafLink,
          props.touch && nav.leafTouch,
          active && nav.leafActive,
        )}
        data-studio-page={item.key}
        aria-current={active ? "page" : undefined}
        aria-label={
          attention > 0
            ? `${item.label}, ${attention} ${attention === 1 ? "needs" : "need"} you`
            : undefined
        }
        onClick={(event) => {
          if (!isPlainLinkClick(event)) return;
          event.preventDefault();
          props.onOpen();
        }}
      >
        <span className={navClass("", nav.leafText)}>{item.label}</span>
        {count !== undefined && (
          <span
            className={navClass(
              attention > 0 ? "count count--attention" : "count",
              nav.count,
              props.touch && nav.countTouch,
              attention > 0 && nav.countAttention,
              active && nav.countActive,
            )}
          >
            {count}
          </span>
        )}
      </a>
    </li>
  );
}
