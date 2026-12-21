# Theming Guide

> **Complete guide to the Brains theming system using Tailwind v4**

This guide covers **website themes**. The public Dashboard follows the site’s colors and fonts. To change the introduction, images or featured records, see [Dashboard appearance](./studio.md#the-public-dashboard). Changing a website theme does not change Studio.

## Table of Contents

- [Architecture Overview](#architecture-overview)
- [How Themes Work](#how-themes-work)
- [Adding New Colors](#adding-new-colors)
- [Creating a New Theme](#creating-a-new-theme)
- [Dark Mode Implementation](#dark-mode-implementation)
- [Multi-Site Theming](#multi-site-theming)
- [Common Patterns](#common-patterns)
- [Troubleshooting](#troubleshooting)

---

## Architecture Overview

### 2-Tier Token Hierarchy

Our theming system uses a **2-tier hierarchy** that provides both flexibility and maintainability:

```
┌─────────────────┐
│ Palette Tokens  │ ← Raw color values (never change at runtime)
└────────┬────────┘
         │
         ↓
┌─────────────────┐
│ Semantic Tokens │ ← Meaningful names (change with theme/mode)
└─────────────────┘
```

**Tier 1: Palette Tokens** - The foundation

- Raw color values that never change
- Named by color family, not by purpose
- Examples (from `theme-default`): `--palette-paper`, `--palette-ink`, `--palette-amber`

**Tier 2: Semantic Tokens** - The interface

- Reference palette tokens
- Named by purpose/intent
- Change at runtime for dark mode
- Examples: `--color-brand`, `--color-text`, `--color-bg`

### Why This Approach?

✅ **Semantic meaning**: `--color-brand` is clearer than `--color-blue-500`
✅ **Runtime flexibility**: Dark mode just swaps semantic token values
✅ **Maintainability**: Change palette colors without touching components
✅ **Consistency**: Same token names across all themes

---

## How Themes Work

### CSS Variable Flow

Tokens live inside CSS cascade layers. `theme-base` declares the layer order
(`@layer theme-base, theme-override;`), themes wrap their tokens in
`@layer theme { :root {...} }`, and theme-specific utility overrides go in
`@layer theme-override`. `:root` holds the light-mode values and
`[data-theme="dark"]` overrides them. **Pages open in dark mode**: the site
HTML generator sets `data-theme="dark"` on `<html>` unless the site sets a
`themeMode` (`light`, or `system` to follow the visitor's own light or dark preference) or the visitor has stored a preference with the theme switch. The example below uses the
real `theme-default` palette (warm paper/ink/amber):

```css
@layer theme {
  /* ===== TIER 1: PALETTE (Never changes) ===== */
  :root {
    --palette-paper: #f4ede0;
    --palette-ink: #18132a;
    --palette-amber: #b8410c;
    --palette-amber-light: #ff8b3d;
    --palette-white: #ffffff;
  }

  /* ===== TIER 2: SEMANTIC (Changes at runtime) ===== */
  :root {
    /* Light-mode values */
    --color-brand: var(--palette-amber);
    --color-accent: var(--palette-amber);
    --color-bg: var(--palette-paper);
    --color-text: var(--palette-ink);
  }

  [data-theme="dark"] {
    /* Dark mode overrides */
    --color-brand: var(--palette-amber-light);
    --color-accent: var(--palette-amber-light);
    --color-bg: #0a0819;
    --color-text: var(--palette-paper);
  }
}

/* ===== EXPOSE TO TAILWIND ===== */
@theme inline {
  /* Auto-generates: bg-brand, text-brand, border-brand, etc. */
  --color-brand: var(--color-brand);
  --color-accent: var(--color-accent);
  /* ... more colors ... */
}
```

### The `@theme inline` Directive

**What it does**: Tailwind v4 generates utilities at build time. The browser resolves their CSS variables at runtime.

**Why `inline`?**: The `inline` keyword makes Tailwind use `var(--color-brand)` directly in the generated CSS instead of resolving it at build time. This is **essential** for dark mode and multi-site theming.

**Example output**:

```css
/* Tailwind auto-generates these from @theme inline: */
.bg-brand {
  background-color: var(--color-brand);
}
.text-brand {
  color: var(--color-brand);
}
.border-brand {
  border-color: var(--color-brand);
}
.ring-brand {
  --tw-ring-color: var(--color-brand);
}
/* Plus hover:, focus:, dark:, etc. variants! */
```

### Special Utilities

Some utilities need custom logic and can't be auto-generated. Shared ones live
in `@layer theme-base` (in `theme-base.css`); theme-specific overrides live in
`@layer theme-override`:

```css
@layer theme-base {
  /* bg-theme and text-theme use DIFFERENT variables */
  .bg-theme {
    background-color: var(--color-bg);
  }
  .text-theme {
    color: var(--color-text);
  }
}

@layer theme-override {
  /* Conditional utilities that change in dark mode */
  .text-nav {
    color: var(--color-brand);
  }
  [data-theme="dark"] .text-nav {
    color: var(--color-accent);
  }
}
```

---

## Adding New Colors

### Step 1: Add Palette Token (if needed)

```css
/* shared/theme-default/src/theme.css */
@layer theme {
  :root {
    /* Add new palette color */
    --palette-success-green: #10b981;
    --palette-danger-red: #ef4444;
  }
}
```

### Step 2: Add Semantic Token

```css
/* Add semantic tokens; :root holds light-mode values, dark overrides them */
@layer theme {
  :root {
    --color-success: var(--palette-success-green);
    --color-danger: var(--palette-danger-red);
  }

  [data-theme="dark"] {
    /* Adjust for dark mode if needed */
    --color-success: #34d399; /* Lighter for dark backgrounds */
    --color-danger: #f87171;
  }
}
```

### Step 3: Expose to Tailwind

```css
@theme inline {
  /* Add to @theme inline block */
  --color-success: var(--color-success);
  --color-danger: var(--color-danger);
}
```

### Step 4: Use in Components

```tsx
// Now you can use these utilities:
<button className="bg-success text-white">Success</button>
<div className="border-danger text-danger">Error</div>
```

**Auto-generated utilities** you get for free:

- `bg-success`, `bg-danger`
- `text-success`, `text-danger`
- `border-success`, `border-danger`
- `ring-success`, `ring-danger`
- Plus all variants: `hover:bg-success`, `focus:text-danger`, etc.

---

## Creating a New Theme

### Option 1: Duplicate Existing Theme

```bash
# Copy theme-default as starting point
cp -r shared/theme-default shared/theme-mytheme

# Update package.json
cd shared/theme-mytheme
# Edit: name, description, etc.
```

### Option 2: From Scratch

**1. Create package structure**:

```
shared/theme-mytheme/
├── package.json
├── src/
│   └── theme.css
└── README.md
```

**2. Create theme.css**:

```css
@layer theme {
  /* ===== TIER 1: PALETTE TOKENS ===== */
  :root {
    /* Define your color palette */
    --palette-primary: #6366f1;
    --palette-secondary: #ec4899;
    --palette-light: #f8fafc;
    --palette-dark: #0f172a;
  }

  /* ===== TIER 2: SEMANTIC TOKENS ===== */
  :root {
    /* Light-mode values */
    --color-brand: var(--palette-primary);
    --color-accent: var(--palette-secondary);
    --color-bg: var(--palette-light);
    --color-text: var(--palette-dark);

    /* More semantic tokens... */
  }

  [data-theme="dark"] {
    /* Dark mode overrides */
    --color-bg: var(--palette-dark);
    --color-text: var(--palette-light);
  }
}

/* ===== EXPOSE TO TAILWIND ===== */
@theme inline {
  --color-brand: var(--color-brand);
  --color-accent: var(--color-accent);
  /* Expose all colors you want utilities for */
}

/* ===== SPECIAL UTILITIES =====
   Shared bg-theme/text-theme already ship in theme-base.css under
   @layer theme-base; only add theme-specific overrides here. */
@layer theme-override {
  /* Theme-specific utilities go here */
  .text-logo {
    color: var(--color-brand);
  }
}
```

**3. Reference from `brain.yaml`**:

Themes are resolved by brain instances, not embedded in site packages. A site definition is structural-only: layouts, routes, sections, initial content, entity display, head scripts, and static assets. Theme packages live under `shared/theme-*` and export raw CSS; the resolver loads `site.package` and `site.theme` independently, then prepends the shared base to the chosen theme exactly once before handing it to site-builder.

**4. Pick the site package and theme in `brain.yaml`**:

```yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - site
site:
  package: "@brains/site-mytheme"
  theme: "@brains/theme-mytheme"
```

A shared site package can still choose a shared theme alongside its site package:

```yaml
site:
  package: "@rizom/site-rizom-ai"
  theme: "@rizom/theme-rizom-ai"
```

---

## Dark Mode Implementation

### How Dark Mode Works

1. **JavaScript toggles attribute**: `document.documentElement.dataset.theme = 'dark'`
2. **CSS responds**: `[data-theme="dark"]` selectors activate
3. **Semantic tokens swap**: `--color-brand` points to different palette color
4. **Components update**: All utilities reference semantic tokens via `var()`

### Dark Mode Best Practices

**✅ DO**:

```css
/* Semantic tokens that swap at runtime: :root holds the light value and
   [data-theme="dark"] overrides it. */
@layer theme {
  :root {
    --color-text: var(--palette-gray-900);
  }

  [data-theme="dark"] {
    --color-text: var(--palette-gray-100);
  }
}
```

**❌ DON'T**:

```css
/* Hard-coding colors defeats the purpose */
.my-component {
  color: #1f2937; /* Hard-coded! Won't change in dark mode */
}

/* Use semantic tokens instead */
.my-component {
  color: var(--color-text); /* ✅ Works in all modes */
}
```

### Testing Dark Mode

```typescript
// In your component/page
<button onclick="toggleTheme()">Toggle Dark Mode</button>

<script>
function toggleTheme() {
  const current = document.documentElement.dataset.theme;
  document.documentElement.dataset.theme = current === 'dark' ? 'light' : 'dark';
}
</script>
```

---

## Multi-Site Theming

### How It Works

Each brain instance picks a structural site package and a theme in `brain.yaml`:

```yaml
# brain.yaml
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - site
site:
  package: "@brains/site-default"
  theme: "@rizom/theme-default"
```

```yaml
# brain.yaml in a standalone Rizom app repo
brain: brain
bundleContract: capability-bundles-v1
bundles:
  - core
  - web
  - site
site:
  theme: "@rizom/theme-rizom-ai"
```

The brain resolver loads `site.package` and `site.theme` independently. App-specific composition belongs in the standalone app repo's local `src/site.tsx`; when `site.package` is explicit, the local file layers over that structural base instead of replacing its layouts, templates, or datasources. The consolidated `sites/rizom-ai` package and `shared/theme-rizom-ai` stay single-sourced in this repo. The resolver validates the theme package, joins it with any site and instance theme overrides, prepends the shared base once with `withThemeBase(...)` (`shell/app/src/resolver/site.ts`), and injects the resulting CSS into site-builder.

### Site Builder Integration

The brain resolver hands site-builder CSS in the correct order. It calls
`withThemeBase()` (`shared/theme-base/src/index.ts`), which prepends the
shared base before the chosen theme:

1. **theme-base.css** - shared `@theme inline` exposure, `@layer theme-base` utilities, status colors, layer-order declaration
2. **theme CSS** - your chosen theme's `@layer theme` tokens and `@layer theme-override` styles
3. **Tailwind processing** - generates utilities from both

**Result**: Each site gets its own theme, but all use the same component code!

### Authenticated app and console integration

Sites and authenticated applications are separate styling products. Public sites and Dashboard keep their site-facing CSS/component contracts; Studio and Web Chat compile `@brains/app-ui-react` StyleX controls into static app CSS. They share semantic tokens, not components.

Console climates alias the active theme's `--color-*` values. `instrument` selects `data-theme="dark"`; `paper` selects `data-theme="light"`. The app contract additionally guarantees `--color-bg-card`, `--color-success`, `--color-warning`, `--color-error`, and `--color-on-accent` from `theme-base`, and for print and media pages `--color-highlight`, `--color-on-highlight`, `--color-artwork` and `--color-on-artwork`, derived from the accent unless a theme names its own. A theme that draws its brand may also state image roles as `url()` values: `--brand-wordmark`, `--brand-mark` and `--brand-glyph-<name>`; pages that find none type the brand instead. The Dashboard uses the site’s theme tokens and font faces, not its page layout. With no site theme it uses the self-contained Rizom design, as Studio does on every Brain.

The two climates must look different for the Dashboard’s climate toggle to work. A theme whose site keeps one look in both modes, such as The Fourth, gives `[data-climate="instrument"]` its own dark values. Generated site pages don’t carry a climate, so the site is unchanged. The accessibility suite (`scripts/accessibility/studio-themes.test.ts`) fails any theme whose climates resolve to the same background.

`resolveConsoleThemeCSS()` hoists configured theme `@import` rules for the Dashboard. Web Chat removes those imports to preserve its no-third-party-request policy.

---

## Common Patterns

### Pattern 1: Conditional Colors

When a component needs different colors in different contexts:

```css
/* Example: Navigation text changes in dark mode */
.text-nav {
  color: var(--color-brand);
}
[data-theme="dark"] .text-nav {
  color: var(--color-accent);
}
```

### Pattern 2: Footer-Specific Styling

```css
/* Footer text should use footer-specific color */
.bg-footer .text-theme-inverse {
  color: var(--color-footer-text);
}
```

### Pattern 3: Component Variants

```typescript
// ThemeToggle.tsx
const variantClasses = {
  default: "bg-white/20 hover:bg-white/30 text-white",
  footer: "bg-theme-toggle hover:bg-theme-toggle-hover text-theme-toggle-icon",
};
```

### Pattern 4: Typography Integration

```css
@theme inline {
  /* Typography plugin respects these */
  --tw-prose-body: var(--color-text);
  --tw-prose-headings: var(--color-heading);
  --tw-prose-links: var(--color-brand);
}
```

---

## Troubleshooting

### Issue: Utilities not generating

**Symptom**: Classes like `bg-mybrand` don't work.

**Solution**: Make sure you added the color to `@theme inline`:

```css
@theme inline {
  --color-mybrand: var(--color-mybrand); /* Must be here! */
}
```

### Issue: Dark mode not working

**Symptom**: Colors don't change when toggling dark mode.

**Checklist**:

1. ✅ Using semantic tokens (`--color-brand`) not palette tokens?
2. ✅ Defined `[data-theme="dark"]` overrides?
3. ✅ Using `@theme inline` not `@theme`?
4. ✅ JavaScript setting `document.documentElement.dataset.theme`?

### Issue: Colors wrong in production

**Symptom**: Colors look different in built site vs development.

**Common cause**: Using `@theme` instead of `@theme inline`.

**Solution**:

```css
/* ❌ WRONG - resolves at build time */
@theme {
  --color-brand: #b8410c;
}

/* ✅ CORRECT - resolves at runtime */
@theme inline {
  --color-brand: var(--color-brand);
}
```

### Issue: !important needed for specificity

**Symptom**: Having to use `!important` to override styles.

**Solution**: Use proper CSS specificity instead:

```css
/* ❌ WRONG - using !important as a crutch */
.my-button {
  background: var(--color-brand) !important;
}

/* ✅ CORRECT - increase specificity properly */
.bg-footer .my-button {
  background: var(--color-brand);
}
```

Or create a component variant with the right specificity built-in.

---

## Key Takeaways

1. **2-Tier Hierarchy**: Palette → Semantic (never skip semantic layer!)
2. **@theme inline**: Required for runtime CSS variable resolution
3. **Semantic Tokens**: Always use these in components, never palette tokens
4. **Auto-Generation**: Let Tailwind generate utilities, don't write them manually
5. **Special Utilities**: Only for cases where bg/text need different variables
6. **Dark Mode**: Just swap semantic token values in `[data-theme="dark"]`
7. **Multi-Site**: Each brain chooses its theme, components work with all

---

## Further Reading

- [Tailwind CSS v4 Documentation](https://tailwindcss.com/docs)
- [CSS Custom Properties (MDN)](https://developer.mozilla.org/en-US/docs/Web/CSS/--*)
- Theme Examples:
  - [theme-default](../shared/theme-default/src/theme.css)
  - [theme-rizom](../shared/theme-rizom/src/theme.css)

---

**Questions?** Check existing themes for examples, or ask in the team channel.
