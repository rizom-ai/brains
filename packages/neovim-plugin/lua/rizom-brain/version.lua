-- release.json is not shipped with the plugin. The public-repo test keeps
-- this minimum in sync with minBrainCli there.
local M = {}
M.min_brain_cli = "0.2.0-alpha.819"

--- The version reported by `brain --version`, not a version in a warning.
function M.of(text)
  local value = vim.trim(text or ""):gsub("^brain%s+", ""):gsub("^v", "")
  if value:match("^%d+%.%d+%.%d+%S*$") and vim.version.parse(value, { strict = true }) then
    return value
  end
end

return M
