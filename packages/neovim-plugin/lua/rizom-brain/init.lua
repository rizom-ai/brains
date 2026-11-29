-- Rizom Brain for Neovim: keeps a folder in step with a brain by running
-- `brain vault <folder> --json` as a job, and tells it what the editor knows:
-- the files saved, and the ones with unsaved changes. Files the brain changed
-- are read again when their buffer holds no changes of its own.

local M = {}

local defaults = {
  -- The folder kept in step with the brain.
  folder = nil,
  -- How `brain` is started; the command and its first words.
  cmd = { "brain" },
  -- The brain, the first time the folder is synced.
  address = nil,
  -- Start following when a file in the folder is opened.
  autostart = true,
}

local config = vim.deepcopy(defaults)

-- The folder as set, and where it really is when that is through a link:
-- Neovim names a buffer by where its file really is.
local folders = {}

local run = {
  job = nil,
  -- Where the run is: off, starting, syncing, in-step, away, retrying, stopped, failed.
  state = "off",
  pending = "",
  -- What the brain said of the first sync, shown with its question.
  plan = nil,
  -- The conflicts waiting for a choice, as brain last told them.
  conflicts = {},
  -- The id of the ask for conflicts whose answer is shown to pick from.
  pick_id = nil,
  asked_conflicts = 0,
  timer = nil,
}

local function notify(text, level)
  vim.schedule(function()
    vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
  end)
end

local function find_folders()
  folders = { config.folder }
  local real = vim.uv.fs_realpath(config.folder)
  if real and real ~= config.folder then
    table.insert(folders, real)
  end
end

--- A path as the vault names it, or nil when it is not the vault's: outside
--- the folder, or hidden.
local function vault_path(file)
  if not config.folder or file == nil or file == "" then
    return nil
  end
  local full = vim.fs.normalize(vim.fn.fnamemodify(file, ":p"))
  local names = { full }
  local real = vim.uv.fs_realpath(full)
  if real and real ~= full then
    table.insert(names, real)
  end
  for _, name in ipairs(names) do
    for _, folder in ipairs(folders) do
      local prefix = folder .. "/"
      if name:sub(1, #prefix) == prefix then
        local path = name:sub(#prefix + 1)
        for part in path:gmatch("[^/]+") do
          if part:sub(1, 1) == "." then
            return nil
          end
        end
        return path
      end
    end
  end
  return nil
end

--- The loaded buffer of a vault path, matched by its whole name.
local function buffer_for(path)
  for _, buffer in ipairs(vim.api.nvim_list_bufs()) do
    if vim.api.nvim_buf_is_loaded(buffer) and vault_path(vim.api.nvim_buf_get_name(buffer)) == path then
      return buffer
    end
  end
  return nil
end

--- Send one command to the running job.
function M.send(command)
  if run.job then
    run.job:write(vim.json.encode(command) .. "\n")
  end
end

--- The files open with changes not saved yet, as the vault names them.
local function unsaved_paths()
  local paths = {}
  for _, buffer in ipairs(vim.api.nvim_list_bufs()) do
    if vim.api.nvim_buf_is_loaded(buffer) and vim.bo[buffer].modified then
      local path = vault_path(vim.api.nvim_buf_get_name(buffer))
      if path then
        table.insert(paths, path)
      end
    end
  end
  table.sort(paths)
  return paths
end

local last_unsaved = nil
local function tell_unsaved()
  local paths = unsaved_paths()
  local key = table.concat(paths, "\n")
  if key == last_unsaved then
    return
  end
  last_unsaved = key
  M.send({ type = "unsaved", paths = paths })
end

--- Read a buffer's file again, keeping where its windows look.
local function read_again(buffer)
  vim.api.nvim_buf_call(buffer, function()
    local view = vim.fn.winsaveview()
    -- :edit, not :checktime: also a buffer opened before its file was made.
    vim.cmd("silent! edit")
    vim.fn.winrestview(view)
  end)
end

--- A file the brain changed: read again, unless its buffer holds changes.
local function reload(path)
  local buffer = buffer_for(path)
  if not buffer then
    return
  end
  if vim.bo[buffer].modified then
    notify(path .. " changed in the brain; your unsaved changes are kept.", vim.log.levels.WARN)
    return
  end
  read_again(buffer)
end

--- A file the brain moved: its buffer goes along, unless it holds changes.
local function follow_move(move)
  local buffer = buffer_for(move.from)
  if not buffer then
    return
  end
  if vim.bo[buffer].modified then
    notify(
      move.from .. " is now " .. move.to .. " in the brain; save your changes there with :saveas.",
      vim.log.levels.WARN
    )
    return
  end
  local renamed = pcall(vim.api.nvim_buf_call, buffer, function()
    vim.cmd("keepalt file " .. vim.fn.fnameescape(config.folder .. "/" .. move.to))
  end)
  -- A buffer of that name is there already: told instead.
  if not renamed then
    notify(move.from .. " is now " .. move.to .. " in the brain.")
    return
  end
  read_again(buffer)
end

local function plan_summary(plan)
  if not plan then
    return ""
  end
  local function count(list)
    return list and #list or 0
  end
  return string.format(
    " (download %d, send up %d, replace %d)",
    count(plan.download),
    count(plan.upload),
    count(plan.replace)
  )
end

local told = {
  conflict = function(notice)
    return notice.path
      .. " changed in both places: the brain's version is in the file, yours is in "
      .. notice.copy
      .. "."
  end,
  ["conflict-changed"] = function(notice)
    return notice.path .. " changed after its conflict was shown: nothing was replaced."
  end,
  ["rename-undone"] = function(notice)
    return notice.from .. " was moved back from " .. notice.to .. ": " .. notice.reason
  end,
}

-- The tab each conflict is shown in, by its copy.
local conflict_tabs = {}

--- The windows that are not floating: closing the last of them is refused.
local function plain_windows()
  return vim.tbl_filter(function(window)
    return vim.api.nvim_win_get_config(window).relative == ""
  end, vim.api.nvim_list_wins())
end

--- Open a conflict in a tab of its own: yours, from the copy, on the left;
--- the brain's, in the file, on the right. A file that is not text is not
--- opened: where each version is is told instead.
local function show_conflict(conflict)
  run.shown = conflict
  if conflict.flavor ~= "text" then
    notify(
      conflict.path
        .. " is not text: the brain's version is in the file, yours in "
        .. conflict.copy
        .. ". Look at both outside Neovim, then :Brain keep mine or :Brain keep brain."
    )
    return
  end
  vim.cmd("tabnew")
  vim.cmd("edit " .. vim.fn.fnameescape(config.folder .. "/" .. conflict.path))
  vim.cmd("leftabove vertical diffsplit " .. vim.fn.fnameescape(config.folder .. "/" .. conflict.copy))
  conflict_tabs[conflict.copy] = vim.api.nvim_get_current_tabpage()
  notify(
    "Left: yours, from "
      .. conflict.copy
      .. ". Right: the brain's, in "
      .. conflict.path
      .. ". :Brain keep mine or :Brain keep brain."
  )
end

--- After a conflict was settled: its tab closed, the copy gone, the file read again.
local function after_settled(event)
  if run.shown and run.shown.copy == event.copy then
    run.shown = nil
  end
  local tab = conflict_tabs[event.copy]
  conflict_tabs[event.copy] = nil
  if tab and vim.api.nvim_tabpage_is_valid(tab) and #vim.api.nvim_list_tabpages() > 1 then
    vim.cmd("tabclose " .. vim.api.nvim_tabpage_get_number(tab))
  end
  local copy = buffer_for(event.copy)
  if copy then
    for _, window in ipairs(vim.fn.win_findbuf(copy)) do
      if #plain_windows() > 1 and vim.api.nvim_win_is_valid(window) then
        vim.api.nvim_win_close(window, true)
      end
    end
    pcall(vim.api.nvim_buf_delete, copy, { force = true })
  end
  local file = buffer_for(event.path)
  if file then
    for _, window in ipairs(vim.fn.win_findbuf(file)) do
      vim.api.nvim_win_call(window, function()
        vim.cmd("diffoff")
      end)
    end
    if vim.bo[file].modified then
      notify(event.path .. " holds changes not saved: it was not read again.", vim.log.levels.WARN)
    else
      read_again(file)
    end
  end
end

local not_settled = {
  changed = function(event)
    return event.path .. " changed after the conflict was shown: nothing was replaced. Look again with :Brain conflicts."
  end,
  unsaved = function(event)
    return "Save or undo your changes to " .. event.path .. " first: keeping your version replaces the file."
  end,
  gone = function()
    return "That conflict no longer waits. :Brain conflicts lists the ones that do."
  end,
}

local handlers = {
  state = function(event)
    run.state = event.state
    vim.cmd("redrawstatus")
  end,
  message = function(event)
    notify(event.text)
  end,
  plan = function(event)
    run.plan = event
  end,
  ask = function(event)
    -- The plan goes with the question it came with, the first sync's.
    local prompt = event.question .. plan_summary(run.plan)
    run.plan = nil
    local job = run.job
    vim.ui.select({ "Yes", "No" }, { prompt = prompt }, function(choice)
      -- A picker left open from a run that ended answers nothing.
      if run.job ~= job then
        return
      end
      M.send({ type = "answer", id = event.id, yes = choice == "Yes" })
    end)
  end,
  report = function(event)
    for _, move in ipairs(event.moved or {}) do
      follow_move(move)
    end
    for _, path in ipairs(event.downloaded or {}) do
      reload(path)
    end
    for _, path in ipairs(event.trashed or {}) do
      notify(path .. " was deleted in the brain; it is in .rizom-brain/trash.", vim.log.levels.WARN)
    end
    for _, notice in ipairs(event.notices or {}) do
      local tell = told[notice.kind]
      if tell then
        notify(tell(notice), vim.log.levels.WARN)
      end
    end
    for _, issue in ipairs(event.issues or {}) do
      notify(issue.path .. ": " .. issue.reason, vim.log.levels.WARN)
    end
  end,
  done = function(event)
    run.state = event.exitCode == 0 and "stopped" or "failed"
    if event.message then
      notify(event.message, event.exitCode == 0 and vim.log.levels.INFO or vim.log.levels.WARN)
    end
    vim.cmd("redrawstatus")
  end,
  conflicts = function(event)
    run.conflicts = event.conflicts or {}
    vim.cmd("redrawstatus")
    -- Only the answer to :Brain conflicts is picked from, not a list told meanwhile.
    if event.id == nil or event.id ~= run.pick_id then
      return
    end
    run.pick_id = nil
    if #run.conflicts == 0 then
      notify("No conflicts wait for a choice.")
      return
    end
    vim.ui.select(run.conflicts, {
      prompt = "Which conflict?",
      format_item = function(conflict)
        return conflict.path .. "  (yours: " .. conflict.copy .. ")"
      end,
    }, function(conflict)
      if conflict then
        show_conflict(conflict)
      end
    end)
  end,
  settled = function(event)
    if event.done then
      after_settled(event)
      notify(event.path .. ": " .. (event.keep == "mine" and "your version" or "the brain's version") .. " kept.")
      return
    end
    local why = not_settled[event.reason] or not_settled.changed
    notify(why(event), vim.log.levels.WARN)
  end,
  refused = function(event)
    notify("brain vault refused: " .. event.line, vim.log.levels.ERROR)
  end,
}

local function on_line(line)
  if line == "" then
    return
  end
  local ok, event = pcall(vim.json.decode, line)
  if not ok or type(event) ~= "table" then
    return
  end
  local handle = handlers[event.type]
  if handle then
    -- One event that fails leaves the others to be handled.
    local handled, err = pcall(handle, event)
    if not handled then
      notify("Brain: " .. event.type .. " could not be handled: " .. tostring(err), vim.log.levels.ERROR)
    end
  end
end

local function on_stdout(_, data)
  if not data then
    return
  end
  run.pending = run.pending .. data
  local lines = vim.split(run.pending, "\n", { plain = true })
  run.pending = table.remove(lines)
  vim.schedule(function()
    for _, line in ipairs(lines) do
      on_line(line)
    end
  end)
end

local function stop_timer()
  if run.timer then
    run.timer:stop()
    run.timer:close()
    run.timer = nil
  end
end

--- Start following the brain, once. With `connect`, a new app password is
--- fetched first, by confirming in the brain, in the browser.
function M.start(options)
  if run.job then
    return
  end
  if not config.folder then
    notify("Set the folder first: require('rizom-brain').setup({ folder = '~/brain' })", vim.log.levels.ERROR)
    return
  end
  find_folders()
  local cmd = vim.deepcopy(config.cmd)
  vim.list_extend(cmd, { "vault", config.folder, "--json" })
  if config.address then
    vim.list_extend(cmd, { "--address", config.address })
  end
  if options and options.connect then
    table.insert(cmd, "--connect")
  end
  run.state = "starting"
  run.pending = ""
  run.plan = nil
  run.conflicts = {}
  run.pick_id = nil
  run.shown = nil
  last_unsaved = nil
  -- This run, so an earlier one's exit, heard late, leaves it alone.
  local this = {}
  run.this = this
  local ok, job = pcall(vim.system, cmd, {
    stdin = true,
    stdout = function(err, data)
      if run.this == this then
        on_stdout(err, data)
      end
    end,
    stderr = function() end,
    text = true,
  }, function()
    vim.schedule(function()
      if run.this ~= this then
        return
      end
      run.job = nil
      stop_timer()
      if run.state ~= "failed" then
        run.state = "stopped"
      end
      vim.cmd("redrawstatus")
    end)
  end)
  if not ok then
    run.state = "failed"
    notify("brain could not be started: " .. tostring(job), vim.log.levels.ERROR)
    return
  end
  run.job = job
  tell_unsaved()
  -- Changes are not always told by an event: looked at every second too.
  run.timer = vim.uv.new_timer()
  run.timer:start(
    1000,
    1000,
    vim.schedule_wrap(function()
      if run.job then
        tell_unsaved()
      end
    end)
  )
end

--- Stop following the brain, waiting a moment for it to finish.
function M.stop()
  local job = run.job
  if not job then
    return
  end
  M.send({ type = "stop" })
  job:write(nil)
  job:wait(3000)
  -- Done here, not only when its exit is heard: a start right after must start.
  if run.job == job then
    run.job = nil
    run.this = nil
    stop_timer()
    if run.state ~= "failed" then
      run.state = "stopped"
    end
  end
end

--- Connect to the brain: confirm a new app password in the browser.
function M.connect()
  M.stop()
  M.start({ connect = true })
end

--- Compare everything now.
function M.sync()
  M.send({ type = "sync" })
end

--- Pick a conflict waiting for a choice, and open it beside the brain's version.
function M.conflicts()
  if not run.job then
    notify("Brain is not running: :Brain start first.", vim.log.levels.WARN)
    return
  end
  run.asked_conflicts = run.asked_conflicts + 1
  run.pick_id = run.asked_conflicts
  M.send({ type = "conflicts", id = run.pick_id })
end

--- The conflict meant from the current window: its copy, the one shown, or
--- the only one on its file. Several on its file: none, with why.
local function conflict_here()
  local path = vault_path(vim.api.nvim_buf_get_name(0))
  for _, conflict in ipairs(run.conflicts) do
    if conflict.copy == path then
      return conflict
    end
  end
  local shown = run.shown
  if shown and (shown.path == path or shown.flavor ~= "text") then
    for _, conflict in ipairs(run.conflicts) do
      if conflict.copy == shown.copy then
        return conflict
      end
    end
  end
  local on_file = vim.tbl_filter(function(conflict)
    return conflict.path == path
  end, run.conflicts)
  if #on_file == 1 then
    return on_file[1]
  end
  if #on_file > 1 then
    return nil, "Several conflicts wait on " .. path .. ": open the one you mean with :Brain conflicts."
  end
  return nil, "No conflict waits on this file. :Brain conflicts lists them."
end

--- Keep one version of the conflict in the current window: "brain" or "mine".
function M.keep(which)
  if which ~= "brain" and which ~= "mine" then
    notify("Keep which version: :Brain keep mine or :Brain keep brain", vim.log.levels.ERROR)
    return
  end
  local conflict, why = conflict_here()
  if not conflict then
    notify(why, vim.log.levels.WARN)
    return
  end
  if which == "mine" then
    local file = buffer_for(conflict.path)
    if file and vim.bo[file].modified then
      notify(
        "Save or undo your changes to " .. conflict.path .. " first: keeping your version replaces the file.",
        vim.log.levels.WARN
      )
      return
    end
    -- What you merged into your version counts: it is saved first. Copies
    -- in Conflicts/ are never synced.
    local copy = buffer_for(conflict.copy)
    if copy and vim.bo[copy].modified then
      vim.api.nvim_buf_call(copy, function()
        vim.cmd("silent write")
      end)
    end
  end
  M.send({ type = "settle", copy = conflict.copy, keep = which, seen = conflict.seen })
end

local shown = {
  off = "",
  starting = "Brain: starting",
  syncing = "Brain: syncing",
  ["in-step"] = "Brain: in step",
  away = "Brain: away",
  retrying = "Brain: a sync failed, retrying",
  stopped = "Brain: stopped",
  failed = "Brain: stopped, see :messages",
}

--- Where the run is, for the statusline, with the conflicts waiting.
function M.status()
  local status = shown[run.state] or ("Brain: " .. run.state)
  local waiting = #run.conflicts
  if waiting == 0 or status == "" then
    return status
  end
  return status .. (waiting == 1 and ", 1 conflict" or string.format(", %d conflicts", waiting))
end

--- Where the run is, by name.
function M.state()
  return run.state
end

function M.setup(options)
  config = vim.tbl_deep_extend("force", vim.deepcopy(defaults), options or {})
  local group = vim.api.nvim_create_augroup("RizomBrain", { clear = true })
  if not config.folder then
    return
  end
  -- normalize expands ~ without reading [ or { in the name as a pattern.
  config.folder = vim.fs.normalize(vim.fn.fnamemodify(vim.fs.normalize(config.folder), ":p")):gsub("/$", "")
  find_folders()
  -- Every buffer, its path looked at: a folder's name can hold characters an
  -- autocommand pattern reads as its own.
  if config.autostart then
    vim.api.nvim_create_autocmd({ "BufReadPost", "BufNewFile" }, {
      group = group,
      callback = function(args)
        if vault_path(args.file) then
          M.start()
        end
      end,
    })
  end
  vim.api.nvim_create_autocmd("BufWritePost", {
    group = group,
    callback = function(args)
      local path = vault_path(args.file)
      if not path then
        return
      end
      -- Not unsaved any more first, so the save is not taken for typing.
      tell_unsaved()
      M.send({ type = "saved", path = path })
    end,
  })
  vim.api.nvim_create_autocmd({ "BufModifiedSet", "TextChanged", "InsertLeave", "BufDelete" }, {
    group = group,
    callback = function()
      vim.schedule(tell_unsaved)
    end,
  })
  vim.api.nvim_create_autocmd("VimLeavePre", {
    group = group,
    callback = M.stop,
  })
end

return M
