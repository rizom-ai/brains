#!/bin/sh
# The plugin's tests need Neovim. CI installs it and must run them; a machine
# without it says so and skips them, so a commit there is not blocked.
if ! command -v nvim >/dev/null 2>&1; then
  if [ -n "$CI" ]; then
    echo "nvim is not on the path: the Neovim plugin's tests cannot run" >&2
    exit 1
  fi
  echo "nvim is not on the path: the Neovim plugin's tests are skipped here; CI runs them"
  exit 0
fi
nvim --headless --noplugin -u NONE -l test/run.lua && bun test test/e2e.test.ts
