import { RIZOM_PRINT_CSS } from "@brains/brand-rizom";
import { RIZOM_CONSOLE_CSS } from "@brains/brand-rizom/console";
import { resolveConsoleThemeCSS } from "@brains/console-theme";
import postcss from "postcss";

/** The runtime already composed theme-base, the site and instance overrides.
 * Keep their token cascade and typefaces, not page layouts or site utilities.
 * Called once at route registration, never per visitor. */
export function dashboardThemeCSS(themeCSS?: string): string {
  if (!themeCSS?.trim()) return `${RIZOM_CONSOLE_CSS}\n${RIZOM_PRINT_CSS}`;

  const sheet = postcss.parse(resolveConsoleThemeCSS(themeCSS));
  sheet.walkAtRules((rule) => {
    if (
      !["import", "font-face", "layer", "media", "supports"].includes(rule.name)
    )
      rule.remove();
  });
  sheet.walkRules((rule) => {
    if (
      !rule.selectors.some((selector) =>
        /^(?:html|:root|\[data-(?:theme|climate))/.test(selector),
      )
    ) {
      rule.remove();
      return;
    }
    rule.walkDecls((decl) => {
      if (!decl.prop.startsWith("--")) decl.remove();
    });
    if (!rule.nodes.length) rule.remove();
  });
  return sheet.toString();
}
