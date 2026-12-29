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
  ask = function(_, _, rest, command)
    -- With a range, as from a visual selection: those lines, asked about.
    local passage = command.range > 0
        and vim.api.nvim_buf_get_lines(0, command.line1 - 1, command.line2, false)
      or nil
    require("rizom-brain.chat").ask(rest, passage)
  end,
  approve = function(_, number)
    require("rizom-brain.chat").approve(number)
  end,
  decline = function(_, number)
    require("rizom-brain.chat").decline(number)
  end,
  backlinks = function()
    require("rizom-brain.links").backlinks_here()
  end,
  create = function(_, entity_type)
    require("rizom-brain.create").create(entity_type)
  end,
  related = function()
    require("rizom-brain.related").toggle()
  end,
  search = function(_, _, rest)
    require("rizom-brain.search").quickfix(rest)
  end,
  -- The brains this one is connected with too.
  ["search!"] = function(_, _, rest)
    require("rizom-brain.search").quickfix(rest, true)
  end,
  publish = function(brain)
    brain.publish()
  end,
  capture = function(_, _, rest, command)
    -- With a range, as from a visual selection: those lines.
    if command.range > 0 then
      rest = table.concat(vim.api.nvim_buf_get_lines(0, command.line1 - 1, command.line2, false), "\n")
    end
    require("rizom-brain.capture").capture(rest)
  end,
  new = function()
    require("rizom-brain.chat").new()
  end,
  comments = function()
    require("rizom-brain.comments").open()
  end,
  -- On a range, as from a visual selection: a thread on those words.
  comment = function(_, _, rest, command)
    require("rizom-brain.comments").comment(rest, command)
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
    vim.notify("Brain: start, stop, sync, status, connect, conflicts, keep, ask, approve, decline, new, capture, publish, backlinks, create, related, search, search!, comments or comment", vim.log.levels.ERROR, { title = "Brain" })
    return
  end
  -- What follows the action, as typed: a question keeps its own spacing.
  local rest = command.args:match("^%s*%S+%s*(.-)%s*$") or ""
  action(require("rizom-brain"), command.fargs[2], rest, command)
end, {
  nargs = "*",
  range = true,
  complete = function(_, line)
    if line:match("^%s*Brain%s+keep%s+") then
      return { "mine", "brain" }
    end
    return { "start", "stop", "sync", "status", "connect", "conflicts", "keep", "ask", "approve", "decline", "new", "capture", "publish", "backlinks", "create", "related", "search", "search!", "comments", "comment" }
  end,
  desc = "Rizom Brain: start, stop, sync, status, connect, conflicts, keep mine|brain, ask, approve, decline, new, capture, publish, backlinks, create, related, search, search!, comments, comment",
})
