import booksTheme from "@rizom/theme-books";
import defaultTheme from "@rizom/theme-default";
import rizomAiTheme, { FONT_IMPORT_RE } from "@rizom/theme-rizom-ai";
import thefourthTheme from "@rizom/theme-thefourth";
import rizomTheme from "@brains/theme-rizom";
import { withThemeBase } from "@brains/theme-base";

/**
 * Site themes to probe for isolation. A fixture opened with `?theme=<name>`
 * supplies the site's theme to the shell; Studio must ignore it in both climates.
 * The fixture serves no remote fonts.
 */
const fixtureTheme = (themeCSS: string): string =>
  withThemeBase(themeCSS).replace(FONT_IMPORT_RE, "");

export const FIXTURE_THEMES: Readonly<Record<string, string>> = {
  books: fixtureTheme(booksTheme),
  default: fixtureTheme(defaultTheme),
  rizom: fixtureTheme(rizomTheme),
  "rizom-ai": fixtureTheme(rizomAiTheme),
  thefourth: fixtureTheme(thefourthTheme),
};
