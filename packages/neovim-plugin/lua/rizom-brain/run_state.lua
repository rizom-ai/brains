-- Where a folder's run of `brain vault` is, and the steps between: what the
-- plugin does with the run, and what the run says of itself. A step that the
-- run's state does not allow is refused, so words of a run that has ended,
-- heard late, change nothing.

-- The run is there, and may say where it is.
local RUNS = { "starting", "syncing", "in-step", "away", "retrying" }

local M = {
  name = "vault run",
  initial = { "off" },
  states = { "off", "starting", "syncing", "in-step", "away", "retrying", "stopped", "failed" },
  steps = {
    -- From starting too: the brain command was asked its version first.
    start = { from = { "off", "starting", "stopped", "failed" }, to = "starting" },
    -- Said by the run.
    syncing = { from = RUNS, to = "syncing" },
    ["in-step"] = { from = RUNS, to = "in-step" },
    away = { from = RUNS, to = "away" },
    retrying = { from = RUNS, to = "retrying" },
    -- Said by the run, or seen when it is gone.
    stopped = { from = { "starting", "syncing", "in-step", "away", "retrying", "stopped" }, to = "stopped" },
    -- It ended with an error, or did not start.
    fail = { from = { "starting", "syncing", "in-step", "away", "retrying", "stopped" }, to = "failed" },
  },
}

--- Take a step for a vault: whether its state allowed it.
function M.take(vault, name)
  local step = M.steps[name]
  if not step or not vim.tbl_contains(step.from, vault.state) then
    return false
  end
  vault.state = step.to
  return true
end

return M
