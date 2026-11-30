if vim.g.loaded_rizom_brain then
  return
end
vim.g.loaded_rizom_brain = true

local actions = {
  start = function(brain)
    brain.start()
  end,
  stop = function(brain)
    brain.stop()
  end,
  sync = function(brain)
    brain.sync()
  end,
  connect = function(brain)
    brain.connect()
  end,
  conflicts = function(brain)
    brain.conflicts()
  end,
  keep = function(brain, which)
    brain.keep(which)
  end,
  status = function(brain)
    -- Outside the folders, or before a start: every folder's, one line each.
    local status = brain.status()
    if status == "" then
      local all = brain.statuses()
      status = #all > 0 and table.concat(all, "\n") or "Brain: no folder is set"
    end
    vim.notify(status, vim.log.levels.INFO, { title = "Brain" })
  end,
}

vim.api.nvim_create_user_command("Brain", function(command)
  local action = actions[command.fargs[1] or "status"]
  if not action then
    vim.notify("Brain: start, stop, sync, status, connect, conflicts or keep", vim.log.levels.ERROR, { title = "Brain" })
    return
  end
  action(require("rizom-brain"), command.fargs[2])
end, {
  nargs = "*",
  complete = function(_, line)
    if line:match("^%s*Brain%s+keep%s+") then
      return { "mine", "brain" }
    end
    return { "start", "stop", "sync", "status", "connect", "conflicts", "keep" }
  end,
  desc = "Rizom Brain: start, stop, sync, status, connect, conflicts, keep mine|brain",
})
