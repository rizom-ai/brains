/**
 * First-party components of `@rizom/brain-ui`, for the packages in this
 * repository. Not published: the public names are in `./index`, and a name
 * moves there only with a fixture that uses it and a ledger entry.
 */

// Utilities
export { cn } from "./lib/utils";
export { cssVariables, type CSSVariableProperties } from "./css-properties";
export {
  MAP_LABEL_FLOOR_PX,
  MAP_LABEL_LAYOUT_PX,
  MAP_LABEL_TIERS,
  mapLabelStyles,
  mapLabelUnits,
  mapLabelView,
  mapLabelWidth,
  type MapLabelTier,
} from "./map-labels";

// Alert
export { Alert, alertVariants } from "./Alert";
export type { AlertProps } from "./Alert";

// Button
export { Button, buttonVariants } from "./Button";
export type { ButtonProps } from "./Button";

// LinkButton
export { LinkButton, linkButtonVariants } from "./LinkButton";
export type { LinkButtonProps } from "./LinkButton";

// ThemeToggle
export { ThemeToggle, themeToggleVariants } from "./ThemeToggle";
export type { ThemeToggleProps } from "./ThemeToggle";

// Navigation
export { NavLinks, navLinksVariants } from "./NavLinks";
export type { NavLinksProps, NavigationItem } from "./NavLinks";

// Layout
export { WavyDivider } from "./WavyDivider";
export type { WavyDividerProps } from "./WavyDivider";
export { AnimatedWaveDivider } from "./AnimatedWaveDivider";
export type { AnimatedWaveDividerProps } from "./AnimatedWaveDivider";
export { PresentationLayout } from "./PresentationLayout";
export type { PresentationLayoutProps } from "./PresentationLayout";

// Social
export { SocialLinks } from "./SocialLinks";
export type { SocialLinksProps, SocialLink } from "./SocialLinks";

// CTA
export { CTASection } from "./CTASection";
export type { CTASectionProps } from "./CTASection";

// Footer
export { Footer } from "./Footer";
export { FooterContent } from "./FooterContent";
export type { FooterContentProps } from "./FooterContent";

// Header

export { Header } from "./Header";
export type { HeaderProps } from "./Header";
export { Logo, logoVariants } from "./Logo";
export type { LogoProps } from "./Logo";
export { OgCard, OG_CARD_CSS, splitWordmark } from "./OgCard";
export type { OgCardProps, WordmarkParts } from "./OgCard";

// Prose
export { ProseContent } from "./ProseContent";
export type { ProseContentProps } from "./ProseContent";
export { ProseHeading, proseHeadingVariants } from "./ProseHeading";
export type { ProseHeadingProps, HeadingLevel } from "./ProseHeading";

// Card components
export { cardVariants } from "./Card";
export type { CardVariant } from "./Card";
export { CardImage, cardImageVariants } from "./CardImage";
export type { CardImageProps, CardImageSize } from "./CardImage";

// Cover image
export { CoverImage } from "./CoverImage";
export type { CoverImageProps } from "./CoverImage";

// Empty state
export { EmptyState } from "./EmptyState";
export type { EmptyStateProps } from "./EmptyState";

// List page
export { ListPageHeader } from "./ListPageHeader";
export type { ListPageHeaderProps } from "./ListPageHeader";

// Tags
export { tagVariants } from "./TagsList";

// Back link
export { BackLink } from "./BackLink";
export type { BackLinkProps } from "./BackLink";

// Detail page
export { DetailPageHeader, detailPageHeaderVariants } from "./DetailPageHeader";
export type { DetailPageHeaderProps } from "./DetailPageHeader";

// Stats
export { StatBadge, statBadgeVariants } from "./StatBadge";
export type { StatBadgeProps } from "./StatBadge";
export { StatBox } from "./StatBox";
export type { StatBoxProps } from "./StatBox";

// Source reference
export { SourceReferenceCard } from "./SourceReferenceCard";
export type { SourceReferenceCardProps } from "./SourceReferenceCard";

// Entry card
export { EntryCard } from "./EntryCard";
export type { EntryCardProps } from "./EntryCard";

// Status badge
export { StatusBadge, statusBadgeVariants } from "./StatusBadge";
export type { StatusBadgeProps } from "./StatusBadge";

// Content list
export { ContentListItem } from "./ContentListItem";
export type {
  ContentItem,
  ContentListItemProps,
  SeriesInfo,
} from "./ContentListItem";
export { ContentArchive } from "./ContentArchive";
export type {
  ContentArchiveProps,
  ContentArchivePagination,
} from "./ContentArchive";
export { ContentList } from "./ContentList";
export type { ContentListProps } from "./ContentList";
export { SectionHeader } from "./SectionHeader";
export type { SectionHeaderProps } from "./SectionHeader";
export { SubjectsList } from "./SubjectsList";
export type { SubjectsListProps } from "./SubjectsList";

// Inline emphasis ( *...* → highlight span ) + soft line breaks
export { renderHighlightedText } from "./highlighted-text";

// Head management
export { HeadProvider, Head, useHead, HeadContext } from "./Head";
export type {
  HeadProps,
  HeadProviderProps,
  HeadCollectorInterface,
} from "./Head";

// Image-aware markdown rendering
export { markdownToHtml } from "./markdown-html";
export type {
  ImageRenderer,
  MarkdownToHtmlOptions,
  WikiLinkResolver,
} from "./markdown-html";
export {
  ImageRendererProvider,
  WikiLinkResolverProvider,
  useImageRenderer,
  useMarkdownToHtml,
} from "./ImageRendererProvider";
export type { ImageRendererProviderProps } from "./ImageRendererProvider";

// Pagination
export { Pagination } from "./Pagination";
export type { PaginationProps } from "./Pagination";

// Breadcrumb
export { Breadcrumb } from "./Breadcrumb";
export type { BreadcrumbProps, BreadcrumbItem } from "./Breadcrumb";

// Newsletter
export { NewsletterSignup, newsletterSignupVariants } from "./NewsletterSignup";
export type { NewsletterSignupProps } from "./NewsletterSignup";

// Shared SSR primitives for dashboard widgets
export {
  createWidgetInstanceId,
  EmptyState as WidgetPrimitiveEmptyState,
  KeyValueList,
  WidgetActionLink,
  WidgetActions,
  WidgetEmptyState,
  WidgetFilter,
  WidgetList,
  WidgetListItem,
  WidgetMetaLine,
  WidgetStatusPill,
  WidgetTabs,
  WidgetTags,
} from "./WidgetPrimitives";
// Standalone hosts must include the immutable stylesheet for compiled widgets.
export {
  OperatorMapList,
  operatorViewStylexCSS,
  type OperatorMapListEntry,
} from "@brains/operator-view-react";
export type {
  KeyValueItem,
  WidgetDataAttributes,
  WidgetElementProps,
  WidgetFilterOption,
  WidgetTabDefinition,
} from "./WidgetPrimitives";
