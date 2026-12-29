# @brains/site-builder-plugin

The brain's static site: the routes it serves, the templates that fill them,
and the builds that write them out to the directories the runtime's HTTP host
serves.

## Composition

Site-builder is a declarative service. The canonical brain composes it as the
`site-builder` capability, under the plugin id `site-builder`; a brain
configures it in `brain.yaml` under `plugins.site-builder`, and a site package
supplies its layouts, routes and templates. The package default-exports the
definition; `createSiteBuilderPackage({ onSetup })` hands a test the pipeline
it builds.

## What it registers

- **Actions:** `build-preview` (offered when the brain has a preview, to
  whoever can open it: Admin while the preview requires login, Trusted when
  it is public) and `build-production` (Admin, asks first), on the agent's
  `site-builder_act` tool and as Studio's **Build preview** and **Build
  production**. Each requests a debounced build.
- **Job:** `site-builder:site-build`, one build at a time with a 30-minute
  deadline. It renders every route with the brain's layouts and templates,
  records the outcome in its build status, and writes the output the HTTP
  host serves.
- **Resources:** `brain://site` (the site's metadata, domain and URLs),
  `site://routes` and `site://templates`.
- **Data source:** `site:navigation`, the navigation items of one slot, which
  site menus and footers read.
- **Templates:** the templates the brain's config names, under
  `site-builder:<name>`.
- **Contracts:** it answers the route contracts other packages declare their
  pages over and list them with, in every process, and gathers each
  package's head scripts, pages and layout slots when a build runs.
- **Static site output:** the production and preview sites and the preview
  image directory. Production serves images from its active generation, never
  from preview. An image shared with a draft stays public while published
  content uses it. The next production build drops images no longer referenced
  by public content. A built production site is rebuilt at startup, which fills
  its images after an upgrade.

## Builds

A build is requested by the tool, the Studio workspace, and, with
`autoRebuild`, when a projection wave changes any type but notes. Once
startup content settles, every environment that already has output is built
again, since a start may bring new renderer code. Preview includes public
drafts; production includes published public content only.

## Operator surfaces

When Studio is installed, site-builder registers a **Site** workspace once
the brain is ready, with separate Preview and Live status, bounded recent
results, the route inventory, **Build preview**, and a confirmed **Update
live site** action, and takes it off Studio when it shuts down.

When the Dashboard is installed, site-builder adds a read-only site-health
widget to the **Publishing** tab. It reports preview and live health; build
controls stay in Studio, the tool and chat.

Build status is a site-builder-owned projection stored in runtime state.

## Configuration

| Key                   | Default                  | Meaning                                                     |
| --------------------- | ------------------------ | ----------------------------------------------------------- |
| `previewOutputDir`    | `./dist/site-preview`    | Where preview builds are written                            |
| `productionOutputDir` | `./dist/site-production` | Where production builds are written                         |
| `sharedImagesDir`     | `./dist/images`          | Preview images, outside the production site directory       |
| `workingDir`          | `./.react-work`          | Working directory for builds                                |
| `siteInfo`            | `Brain`                  | Fallback site metadata when site-info answers none          |
| `themeCSS`            | none                     | Theme CSS injected into every build                         |
| `headScripts`         | `[]`                     | Scripts injected into every page head                       |
| `analyticsScript`     | none                     | The older analytics script, when no head script replaces it |
| `templates`           | none                     | Templates to register                                       |
| `routes`              | none                     | Routes to register                                          |
| `layouts`             | none                     | Layout components (`default` required to render a route)    |
| `autoRebuild`         | `true`                   | Rebuild when content changes                                |
| `rebuildDebounce`     | `5000`                   | Milliseconds to wait before an automatic rebuild            |
| `staticAssets`        | none                     | Inline static assets a site package supplies                |
| `installable`         | none                     | Makes the site installable and readable offline (below)     |
| `languages`           | none                     | The site's languages, the first its default                 |

### Installable site

`installable` turns a site into one a browser offers to install and that reads offline what a reader opened:

```yaml
plugins:
  site-builder:
    installable:
      shortName: Paperstage # under the icon; the site's title if not set
      themeColor: "#1b1b1b" # the installed window's title bar
      backgroundColor: "#f4efe6" # while it opens
```

Every build then writes `/site.webmanifest` (name and description from the site's metadata, the site's `favicon.svg` or `favicon.png` as its icon) and `/site-sw.js`, and every page links the one and registers the other. A site with a `favicon.svg` also gets PNGs drawn from it (with resvg): `/apple-touch-icon.png` (180×180, on the background color, else the theme color, else white, since iOS reads no SVG and shows transparent corners black), linked on every page, and `/icon-192.png` and `/icon-512.png` in the manifest. The manifest lists the site's primary navigation as its `shortcuts`, which a launcher offers on a long press and a page outside the site's layout can read for its ways out. A site's own file under any of these paths is kept. The worker asks the network first, so a reader online always gets the current page, and keeps a copy of what the brain marks as cacheable: a `Cache-Control` without `no-store` or `private`, so Studio, chat and other signed-in surfaces are never kept. Versioned files (`?v=`) and other sites' fonts and stylesheets come from the copy first. A page never opened shows an offline notice. Its caches are named `site-pages-v1` and `site-files-v1`; a worker of a newer version drops older `site-` caches.

## License

AGPL-3.0-only
