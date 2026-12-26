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

## The stable release line

`.changeset/release-line.json` states the line stable releases stay on:
`{ "line": "0.2" }` allows `0.2.x`. Outside prerelease mode
`bun run changeset:check` refuses changesets that would publish a version
beyond it, such as a `minor` that would publish `0.3.0`, and fails when the
file is missing or invalid. The commit hook, CI and both release workflows run
that check. While `.changeset/pre.json` exists the file is not read: every
release is an alpha of the line already declared.

To open the next line on purpose, raise `line` in the pull request that adds
its first `minor` changeset. Patches still pass before that changeset lands.

## Release commands

The workflows use lane-scoped commands:

- `bun run changeset:version:core` / `bun run changeset:publish:core`
- `bun run changeset:version:site` / `bun run changeset:publish:site`

Every package either lane publishes lands on the `latest` npm dist-tag, prerelease or not: the wrapper sets `.changeset/pre.json` aside for `changeset publish`, which otherwise picks `latest` or `alpha` per package from its registry history. CI publishes through trusted publishing, which covers `npm publish` only, so it cannot move a dist-tag afterwards.

Once its registry checks pass, each release workflow tags the lane's
published versions, `name@version` (annotated), on the commit npm records as
each version's source, and pushes the tags (`scripts/push-release-tags.ts`).
A tag that fails to push fails the run after publishing. Rerunning it, or any
later run of the lane before its next version, pushes it. A tag on another
commit fails the run.
Versions published before tagging began stay untagged.

Unscoped publish commands are intentionally not exposed. The site pipeline also
verifies prepared package metadata before npm publish and registry metadata
after publish.

## Before certifying an alpha pair

From a clean checkout of the intended alpha commit, with full history and npm read access, run:

```sh
bun scripts/verify-stable-candidate.ts --preflight
```

This compares committed `HEAD` with the registry source commits for its exact Brain and Site versions, using the exit check's build inputs and exceptions. A passing registry consumer test alone cannot show that those inputs are unchanged. If the Site inputs changed, publish a matching Site alpha through the normal lane and recheck the pair before starting the soak. The check writes nothing, does not nominate a candidate and cannot verify an exit.

A release branch can stage fixes, but both publication workflows run from `main`. Keep changes outside the intended payload on work branches until stable publication or plan on another nomination.

## Exiting prerelease mode

Changesets prerelease state spans the whole repository, so `pre exit` cannot be
versioned independently by lane. Commit the reviewed `.changeset/pre.json` exit
state to `main`; Core CI and Core Release own the single global version pass.
Its one version commit covers both lanes, and each release workflow still
publishes only its own packages. Do not run raw `changeset version` or bypass
the lane-scoped publish commands.

The stable release must be the nominated pair's source and nothing else. The
commit that sets `.changeset/pre.json` to exit mode also adds
`.changeset/stable-candidate.json`, naming the nominated alphas and the
version commits npm records for them:

```json
{
  "@rizom/brain": {
    "version": "0.2.0-alpha.<N>",
    "commit": "<40-character id>"
  },
  "@rizom/site": { "version": "0.2.0-alpha.<M>", "commit": "<40-character id>" }
}
```

Take each commit from `npm view @rizom/brain@0.2.0-alpha.<N> gitHead` (and the
same for `@rizom/site`). Then check the exit commit before it lands:

```sh
bun scripts/verify-stable-candidate.ts <exit commit>
```

Core Release runs the same check before it versions an exit, and Site Release
runs it before it publishes the stable site. Ordinary alpha releases skip it.
It fails closed, listing every path, when:

- the file is missing or invalid;
- npm records another commit, or none, for a nominated version;
- the exit state declares a later alpha than the one nominated; or
- the release differs from the Brain alpha anywhere, or from the Site alpha in
  what the site lane builds from (its packages, the workspace packages they
  bundle, and the root files), beyond what the exit writes: package versions
  and the internal pins between them (including matching workspace versions
  and exact pins in `bun.lock`, never other dependency or integrity changes),
  changelogs, the prerelease state, the
  changesets and the nomination file it consumes, and the nomination record in
  `docs/public-release/evidence/`.

Any other change since the nomination needs new alphas and a new nomination.
The stable version commit removes `stable-candidate.json` with `pre.json`, so
later stable releases neither need nor read it.

Freeze merges to `main` from the commit that carries the exit state until the
stable `@rizom/brain` (0.2.0) is on npm. The release recovers when a commit
lands in between, but a commit that lands while Core Release versions makes
that run fail, the retries then run the workflow files of the new `main`
against the version commit, and a site change that lands cannot release until
the stable Brain is published.

The stable exit publishes the site lane first, then core:

1. Core Release versions every package in one commit, pushes it to `main`, and
   keeps the `npm-release-main` lock. Site Release defers while the exit state
   is present.
2. Core Release dispatches Site CI on `main`, pinned to the version commit with
   the `sha` input. Version commits pushed with `GITHUB_TOKEN` do not trigger
   push workflows, and a dispatch can only name a branch, so the commit travels
   as an input. Site CI checks that commit, not the tip of `main`.
3. Site Release follows the Site CI run. It proves that `main` contains the
   pinned commit and that it is the unfinished graduation, verifies that the
   final `@rizom/brain` alpha (the version before the exit) is on npm, and
   publishes the site lane from that commit under its own
   `npm-stable-site-release` lock.
4. Core Release waits for both runs, confirms every site-lane package on npm,
   runs the exact stable-site registry matrix, and publishes core.

If a step fails, fix the cause and start Core Release again from its first
job, Choose Release Commit, which decides where the release resumes. Publishing
is idempotent.

- **Re-run all jobs** on the failed run works while `main` has no newer commit
  that Core CI runs for. If it has one, the re-run skips and releases nothing.
- **A new dispatch** of Release on `main` works after `main` has moved too. It
  is refused unless Core CI has passed on the newest commit on `main` that Core
  CI runs for (version commits and changes only to docs or site packages do not
  count), even when the release resumes at an older version commit. If that
  newest commit is red, fix `main` first. If its Core CI is still running,
  wait: when it passes, it starts a Core Release run that resumes by itself.
- **"Re-run failed jobs" does not resume.** It keeps the commit chosen the
  first time, so the release job versions the exit state again. Once `main` has
  moved, if only by the version commit, its push is refused and the run fails.

What the new run does:

- The version commit was not pushed (`main` moved while versioning): it
  versions the new `main`.
- The version commit was pushed: it resumes at that commit until its
  `@rizom/brain` version is on npm, also after `main` has moved. It skips steps
  2 and 3 when the whole site lane is on npm already and repeats them, pinned
  to the same commit, otherwise.

Do not dispatch Site CI by hand to finish a graduation. A dispatch without the
pin checks the tip of `main`, and Site Release then treats that tip as a
standard release that needs the stable Brain core has not published yet.
