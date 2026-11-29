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
  status = function(brain)
    local status = brain.status()
    vim.notify(status ~= "" and status or "Brain: not started", vim.log.levels.INFO, { title = "Brain" })
  end,
}

vim.api.nvim_create_user_command("Brain", function(command)
  local action = actions[command.fargs[1] or "status"]
  if not action then
    vim.notify("Brain: start, stop, sync or status", vim.log.levels.ERROR, { title = "Brain" })
    return
  end
  action(require("rizom-brain"))
end, {
  nargs = "?",
  complete = function()
    return { "start", "stop", "sync", "status" }
  end,
  desc = "Rizom Brain: start, stop, sync or status",
})
