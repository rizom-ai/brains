/** @jsxImportSource react */
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@brains/app-ui-react";
import * as stylex from "@stylexjs/stylex";
import type { ReactElement } from "react";
import type {
  NavigationPage,
  NavigationPlace,
} from "../../src/navigation-tree";
import { isPlainLinkClick } from "./link-click";
import {
  navigationPageHref,
  openNavigationPage,
  type NavigationProps,
} from "./studio-navigation-model";
import { partsStyles as s } from "./studio-page-parts.styles";
import { getStudioRouterBasePath } from "./studio-router";
import { StudioPhoneIcon } from "./studio-phone-icon";

/** The tabs of the open page, where several pages show one thing. */
export function pageParts(
  place: NavigationPlace | null,
): readonly NavigationPage[] {
  const parts = place?.item?.parts ?? [];
  return parts.some(({ key }) => key === place?.page.key) ? parts : [];
}

/** What the open page keeps behind •••: its settings, or its section's. */
export function pageMenu(
  place: NavigationPlace | null,
): readonly NavigationPage[] {
  if (!place) return [];
  const { section, item, page } = place;
  if (page.key === section.landing.key && item?.key !== page.key)
    return [...section.menu, ...section.shortcuts];
  return item && !item.menu.some(({ key }) => key === page.key)
    ? item.menu
    : [];
}

/** The strip of tabs above a page that is one part of a thing. */
export function StudioPageParts(props: {
  place: NavigationPlace | null;
  navigation: NavigationProps;
}): ReactElement | null {
  const { place, navigation } = props;
  const parts = pageParts(place);
  if (!place?.item || parts.length === 0) return null;
  return (
    <nav
      {...stylex.props(s.strip)}
      aria-label={`${place.item.label} parts`}
      data-studio-page-parts=""
    >
      {parts.map((part) => {
        const active = part.key === place.page.key;
        return (
          <a
            key={part.key}
            {...stylex.props(s.tab, active && s.tabActive)}
            href={navigationPageHref(getStudioRouterBasePath(), part)}
            aria-current={active ? "page" : undefined}
            onClick={(event) => {
              if (!isPlainLinkClick(event)) return;
              event.preventDefault();
              if (!active) openNavigationPage(part, navigation);
            }}
          >
            {part.label}
          </a>
        );
      })}
    </nav>
  );
}

/** ••• beside the open page's name: the settings that belong to it. */
export function StudioPageMenu(props: {
  place: NavigationPlace | null;
  navigation: NavigationProps;
}): ReactElement | null {
  const pages = pageMenu(props.place);
  if (pages.length === 0) return null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          {...stylex.props(s.more)}
          data-studio-page-menu=""
          aria-label="More for this page"
          title="More for this page"
        >
          <StudioPhoneIcon name="more" size={18} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        {pages.map((page) => (
          <DropdownMenuItem
            key={page.key}
            onSelect={() => openNavigationPage(page, props.navigation)}
          >
            {page.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
