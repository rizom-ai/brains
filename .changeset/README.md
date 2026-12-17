# Changesets

Changesets use two independent queues so a core release cannot publish a site
or theme package, and a site release cannot publish core runtime packages.

## Choose a release lane

Run `bun changeset`. The wrapper infers the lane from the packages the
changeset touches and adds a `core--` or `site--` filename prefix:

- core — `@brains/*`, `@rizom/brain`, `@rizom/brain-ui`, `@rizom/ops`, and other
  non-site packages.
- site — public `@rizom/site*` and `@rizom/theme*` packages.

`bun changeset core` / `bun changeset site` still work as an explicit override
(required for a changeset that lists no packages). Do not run the raw
Changesets CLI to create a changeset. A changeset may reference packages from
only one lane; dependency propagation must also stay in that lane.

`bun run changeset:check` validates both queues and their assembled release
plans. CI runs this before either release pipeline versions packages.

## Release commands

The workflows use lane-scoped commands:

- `bun run changeset:version:core` / `bun run changeset:publish:core`
- `bun run changeset:version:site` / `bun run changeset:publish:site`

Both lanes publish prereleases with `--tag alpha` and stable versions with
`--tag latest`. The wrapper validates the selected versions before setting
`.changeset/pre.json` aside for Changesets. CI verifies the selected tags after
publication. A mismatch fails the release; the workflows never repair tags.

Unscoped publish commands are intentionally not exposed. The site pipeline also
verifies prepared package metadata before npm publish and registry metadata
after publish.

## Exiting prerelease mode

Changesets prerelease state spans the whole repository, so `pre exit` cannot be
versioned independently by lane. Commit the reviewed `.changeset/pre.json` exit
state to `main`; Core CI and Core Release own the single global version pass.
Site Release defers while the exit state is present. Core Release keeps the
versioning lock and dispatches Site Release with the generated commit's full
SHA. Site CI runs on that commit, not a later tip of `main`. Site Release
checks the final Brain alpha and publishes the stable site lane under its own
publish-only lock. Core Release then verifies that run, the site tags and the
exact registry pairing before publishing stable Brain.

If publication stops between lanes, stable Site can be on `latest` while Brain
is still alpha. Do not run raw `changeset version` or publish either lane by
hand. Dispatch **Release** on `main` with `stable_version_sha` set to the full
SHA of the global version commit (the commit removing `.changeset/pre.json`).
This resumes without versioning again, even after `main` moves. A published
SDK alone does not count as a completed Site Release. Later commits cannot
resume normal releases until both stable packages are verified on `latest`.
