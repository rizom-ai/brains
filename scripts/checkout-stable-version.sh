#!/usr/bin/env bash
# Both release workflows start at the trusted CI/dispatch SHA on main. Only a
# dispatch may select the generated stable version commit from that history.
set -euo pipefail
if [ -z "$STABLE_VERSION_SHA" ]; then exit 0; fi

version_commit="$(git log --first-parent --diff-filter=D -1 --format=%H HEAD -- .changeset/pre.json)"
if [ "$GITHUB_EVENT_NAME" != workflow_dispatch ] || [ -e .changeset/pre.json ] ||
   [ "$STABLE_VERSION_SHA" != "$version_commit" ]; then
  echo 'Recovery requires the full SHA of the global stable version commit on main.' >&2
  exit 1
fi
# The release-mode check also proves that its parent was in exit mode.
git checkout --detach "$version_commit"
