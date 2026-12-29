-- Rizom Brain for Neovim: keeps folders in step with brains by running
-- `brain vault <folder> --json` as a job for each, and tells it what the
-- editor knows: the files saved, and the ones with unsaved changes. Files the
-- brain changed are read again when their buffer holds no changes of its own.

local run_state = require("rizom-brain.run_state")
local version = require("rizom-brain.version")

local M = {}

local defaults = {
  -- The folders kept in step, each with its brain:
  --   { folder = "~/brain", address = "yourname.rizom.ai", name = "brain" }
  -- The address is needed the first time only; the folder keeps it. The
  -- name, shown when there are several, is the folder's own unless set.
  vaults = {},
  -- How `brain` is started; the command and its first words.
  cmd = { "brain" },
  -- Start following a folder when a file in it is opened.
  autostart = true,
  -- Links in a note: completion after [[, gf on a link, backlinks.
  links = true,
  -- The related pane. With other_brains on, it also asks the brains yours is
  -- connected with what they hold near the note you are in: after 2 s on
  -- the note, with its title and opening only, kept until you save it.
  related = { other_brains = false },
}

local config = vim.deepcopy(defaults)

-- The folders kept in step, in the order set, each with its run.
local vaults = {}

-- Whether the nvim-cmp source for links is registered, once.
local cmp_registered = false

-- How many starts in a row may fail before a folder is no longer started on
-- its own when a file in it is opened.
local MAX_FAILED_STARTS = 3

-- How much of what brain wrote as errors is kept, and how many lines are told.
local ERRORS_KEPT = 4000
local ERROR_LINES = 8

-- How long `brain --version` is waited for.
local VERSION_WAIT_MS = 30000

local function notify(text, level, vault)
  local title = (vault and #vaults > 1) and ("Brain " .. vault.name) or "Brain"
  vim.schedule(function()
    vim.notify(text, level or vim.log.levels.INFO, { title = title })
  end)
end

--- The folder as set, and where it really is when that is through a link:
--- Neovim names a buffer by where its file really is.
local function find_names(vault)
  vault.names = { vault.folder }
  local real = vim.uv.fs_realpath(vault.folder)
  if real and real ~= vault.folder then
    table.insert(vault.names, real)
  end
end

local function new_vault(spec)
  -- normalize expands ~ without reading [ or { in the name as a pattern.
  local folder = (vim.fs.normalize(vim.fn.fnamemodify(vim.fs.normalize(spec.folder), ":p")):gsub("/$", ""))
  local vault = {
    folder = folder,
    address = spec.address,
    name = spec.name or vim.fs.basename(folder),
    names = {},
    job = nil,
    -- Where the run is; it changes by the steps of run_state only.
    state = run_state.initial[1],
    pending = "",
    -- What the brain said of the first sync, shown with its question.
    plan = nil,
    -- The conflicts waiting for a choice, as brain last told them.
    conflicts = {},
    -- The id of the ask for conflicts whose answer is shown to pick from.
    pick_id = nil,
    asked_conflicts = 0,
    -- What waits for brain vault's answer to a request, by its id.
    waiting = {},
    request_count = 0,
    -- The conflict shown last, and the tab each is shown in, by its copy.
    shown = nil,
    conflict_tabs = {},
    timer = nil,
    last_unsaved = nil,
    -- The run, so an earlier one's exit, heard late, leaves it alone.
    this = nil,
    -- While the brain command is asked its version, before the run.
    checking = false,
    -- A project in the folder can pin its own version of the command.
    checked_folder = nil,
    -- A run normally ends with a final JSON event.
    done = nil,
    -- The starts that failed, in a row.
    failed_starts = 0,
  }
  find_names(vault)
  return vault
end

--- The vault a file is in, and its path as the vault names it; nil when it
--- is in none, or hidden.
local function vault_of(file)
  if file == nil or file == "" then
    return nil
  end
  local full = vim.fs.normalize(vim.fn.fnamemodify(file, ":p"))
  local names = { full }
  local real = vim.uv.fs_realpath(full)
  if real and real ~= full then
    table.insert(names, real)
  end
  for _, name in ipairs(names) do
    for _, vault in ipairs(vaults) do
      for _, folder in ipairs(vault.names) do
        local prefix = folder .. "/"
        if name:sub(1, #prefix) == prefix then
          local path = name:sub(#prefix + 1)
          for part in path:gmatch("[^/]+") do
            if part:sub(1, 1) == "." then
              return nil
            end
          end
          return vault, path
        end
      end
    end
  end
  return nil
end

--- A file's path as this vault names it, or nil when it is not this vault's.
local function vault_path(vault, file)
  local found, path = vault_of(file)
  if found == vault then
    return path
  end
  return nil
end

--- The loaded buffer of a vault path, matched by its whole name.
local function buffer_for(vault, path)
  for _, buffer in ipairs(vim.api.nvim_list_bufs()) do
    if vim.api.nvim_buf_is_loaded(buffer) and vault_path(vault, vim.api.nvim_buf_get_name(buffer)) == path then
      return buffer
    end
  end
  return nil
end

--- Send one command to a vault's running job.
local function send(vault, command)
  if vault.job then
    vault.job:write(vim.json.encode(command) .. "\n")
  end
end

--- The files open with changes not saved yet, as the vault names them.
local function unsaved_paths(vault)
  local paths = {}
  for _, buffer in ipairs(vim.api.nvim_list_bufs()) do
    if vim.api.nvim_buf_is_loaded(buffer) and vim.bo[buffer].modified then
      local path = vault_path(vault, vim.api.nvim_buf_get_name(buffer))
      if path then
        table.insert(paths, path)
      end
    end
  end
  table.sort(paths)
  return paths
end

local function tell_unsaved(vault)
  if not vault.job then
    return
  end
  local paths = unsaved_paths(vault)
  local key = table.concat(paths, "\n")
  if key == vault.last_unsaved then
    return
  end
  vault.last_unsaved = key
  send(vault, { type = "unsaved", paths = paths })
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
local function reload(vault, path)
  local buffer = buffer_for(vault, path)
  if not buffer then
    return
  end
  if vim.bo[buffer].modified then
    notify(path .. " changed in the brain; your unsaved changes are kept.", vim.log.levels.WARN, vault)
    return
  end
  read_again(buffer)
end

--- A file the brain moved: its buffer goes along, unless it holds changes.
local function follow_move(vault, move)
  local buffer = buffer_for(vault, move.from)
  if not buffer then
    return
  end
  if vim.bo[buffer].modified then
    notify(
      move.from .. " is now " .. move.to .. " in the brain; save your changes there with :saveas.",
      vim.log.levels.WARN,
      vault
    )
    return
  end
  local renamed = pcall(vim.api.nvim_buf_call, buffer, function()
    vim.cmd("keepalt file " .. vim.fn.fnameescape(vault.folder .. "/" .. move.to))
  end)
  -- A buffer of that name is there already: told instead.
  if not renamed then
    notify(move.from .. " is now " .. move.to .. " in the brain.", nil, vault)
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

--- The windows that are not floating: closing the last of them is refused.
local function plain_windows()
  return vim.tbl_filter(function(window)
    return vim.api.nvim_win_get_config(window).relative == ""
  end, vim.api.nvim_list_wins())
end

--- Open a conflict in a tab of its own: yours, from the copy, on the left;
--- the brain's, in the file, on the right. A file that is not text is not
--- opened: where each version is is told instead.
local function show_conflict(vault, conflict)
  vault.shown = conflict
  if conflict.flavor ~= "text" then
    notify(
      conflict.path
        .. " is not text: the brain's version is in the file, yours in "
        .. conflict.copy
        .. ". Look at both outside Neovim, then :Brain keep mine or :Brain keep brain.",
      nil,
      vault
    )
    return
  end
  vim.cmd("tabnew")
  vim.cmd("edit " .. vim.fn.fnameescape(vault.folder .. "/" .. conflict.path))
  vim.cmd("leftabove vertical diffsplit " .. vim.fn.fnameescape(vault.folder .. "/" .. conflict.copy))
  vault.conflict_tabs[conflict.copy] = vim.api.nvim_get_current_tabpage()
  notify(
    "Left: yours, from "
      .. conflict.copy
      .. ". Right: the brain's, in "
      .. conflict.path
      .. ". :Brain keep mine or :Brain keep brain.",
    nil,
    vault
  )
end

--- After a conflict was settled: its tab closed, the copy gone, the file read again.
local function after_settled(vault, event)
  if vault.shown and vault.shown.copy == event.copy then
    vault.shown = nil
  end
  local tab = vault.conflict_tabs[event.copy]
  vault.conflict_tabs[event.copy] = nil
  if tab and vim.api.nvim_tabpage_is_valid(tab) and #vim.api.nvim_list_tabpages() > 1 then
    vim.cmd("tabclose " .. vim.api.nvim_tabpage_get_number(tab))
  end
  local copy = buffer_for(vault, event.copy)
  if copy then
    for _, window in ipairs(vim.fn.win_findbuf(copy)) do
      if #plain_windows() > 1 and vim.api.nvim_win_is_valid(window) then
        vim.api.nvim_win_close(window, true)
      end
    end
    pcall(vim.api.nvim_buf_delete, copy, { force = true })
  end
  local file = buffer_for(vault, event.path)
  if file then
    for _, window in ipairs(vim.fn.win_findbuf(file)) do
      vim.api.nvim_win_call(window, function()
        vim.cmd("diffoff")
      end)
    end
    if vim.bo[file].modified then
      notify(event.path .. " holds changes not saved: it was not read again.", vim.log.levels.WARN, vault)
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
  state = function(vault, event)
    run_state.take(vault, event.state)
    -- A start that worked: the ones that failed before it count no more.
    if vault.state == "in-step" then
      vault.failed_starts = 0
    end
    vim.cmd("redrawstatus!")
  end,
  message = function(vault, event)
    notify(event.text, nil, vault)
  end,
  plan = function(vault, event)
    vault.plan = event
  end,
  ask = function(vault, event)
    -- The plan goes with the question it came with, the first sync's; with
    -- several folders, the question says which asks.
    local asker = #vaults > 1 and (vault.name .. ": ") or ""
    local prompt = asker .. event.question .. plan_summary(vault.plan)
    vault.plan = nil
    local job = vault.job
    -- No first: it comes up while you write, and what a key pressed in
    -- passing picks changes nothing.
    vim.ui.select({ "No", "Yes" }, { prompt = prompt }, function(choice)
      -- A picker left open from a run that ended answers nothing.
      if vault.job ~= job then
        return
      end
      send(vault, { type = "answer", id = event.id, yes = choice == "Yes" })
    end)
  end,
  report = function(vault, event)
    -- Files came, went or moved: links read the folder again.
    local links = package.loaded["rizom-brain.links"]
    if links then
      links.invalidate(vault.folder)
    end
    for _, move in ipairs(event.moved or {}) do
      follow_move(vault, move)
    end
    for _, path in ipairs(event.downloaded or {}) do
      reload(vault, path)
    end
    for _, path in ipairs(event.trashed or {}) do
      notify(path .. " was deleted in the brain; it is in .rizom-brain/trash.", vim.log.levels.WARN, vault)
    end
    for _, notice in ipairs(event.notices or {}) do
      local tell = told[notice.kind]
      if tell then
        notify(tell(notice), vim.log.levels.WARN, vault)
      end
    end
    for _, issue in ipairs(event.issues or {}) do
      notify(issue.path .. ": " .. issue.reason, vim.log.levels.WARN, vault)
    end
  end,
  done = function(vault, event)
    -- Wait for exit so the message and any stderr make one notification.
    vault.done = event
  end,
  conflicts = function(vault, event)
    vault.conflicts = event.conflicts or {}
    vim.cmd("redrawstatus!")
    -- Only the answer to :Brain conflicts is picked from, not a list told meanwhile.
    if event.id == nil or event.id ~= vault.pick_id then
      return
    end
    vault.pick_id = nil
    if #vault.conflicts == 0 then
      notify("No conflicts wait for a choice.", nil, vault)
      return
    end
    vim.ui.select(vault.conflicts, {
      prompt = "Which conflict?",
      format_item = function(conflict)
        return conflict.path .. "  (yours: " .. conflict.copy .. ")"
      end,
    }, function(conflict)
      if conflict then
        show_conflict(vault, conflict)
      end
    end)
  end,
  settled = function(vault, event)
    if event.done then
      after_settled(vault, event)
      notify(
        event.path .. ": " .. (event.keep == "mine" and "your version" or "the brain's version") .. " kept.",
        nil,
        vault
      )
      return
    end
    local why = not_settled[event.reason] or not_settled.changed
    notify(why(event), vim.log.levels.WARN, vault)
  end,
  refused = function(vault, event)
    -- A request refused by a brain vault from before it could take it:
    -- answered with that, not told as a refusal.
    local ok, refused = pcall(vim.json.decode, event.line)
    local requests = { related = true, question = true, approval = true, publish = true, shapes = true, template = true, search = true, brains = true, resolve = true, comments = true, comment = true }
    if ok and type(refused) == "table" and requests[refused.type] and vault.waiting[refused.id] then
      local answer = vault.waiting[refused.id]
      vault.waiting[refused.id] = nil
      answer({ status = "old-cli" })
      return
    end
    notify("brain vault refused: " .. event.line, vim.log.levels.ERROR, vault)
  end,
}

--- The answer to a request, by its id: what the brain relates, or its reply
--- to a question or an approval.
local function answered(vault, event)
  local answer = vault.waiting[event.id]
  vault.waiting[event.id] = nil
  if answer then
    answer(event)
  end
end
handlers.related = answered
handlers.reply = answered
handlers.published = answered
handlers.shapes = answered
handlers.template = answered
handlers.found = answered
handlers.brains = answered
handlers.resolved = answered
handlers.comments = answered
handlers.commented = answered
-- Comments changed in the brain: a list that shows them reads them again.
handlers["comments-changed"] = function(vault)
  local comments = package.loaded["rizom-brain.comments"]
  if comments then
    comments.changed(vault.folder)
  end
end

--- Send a request answered by its id; `on_answer` gets the answer, or
--- { status = "stopped" } when the run ends first.
local function request(vault, command, on_answer)
  vault.request_count = vault.request_count + 1
  local id = vault.request_count
  vault.waiting[id] = on_answer
  send(vault, vim.tbl_extend("force", command, { id = id }))
end

--- Whatever still waits for an answer hears that the run ended.
local function drop_waiting(vault)
  local waiting = vault.waiting
  vault.waiting = {}
  for _, answer in pairs(waiting) do
    answer({ status = "stopped" })
  end
end

local function on_line(vault, line)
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
    local handled, err = pcall(handle, vault, event)
    if not handled then
      notify(event.type .. " could not be handled: " .. tostring(err), vim.log.levels.ERROR, vault)
    end
  end
end

local function on_stdout(vault, this, data)
  if not data then
    return
  end
  vault.pending = vault.pending .. data
  local lines = vim.split(vault.pending, "\n", { plain = true })
  vault.pending = table.remove(lines)
  vim.schedule(function()
    -- Handled later than heard: a run ended meanwhile says nothing to the next.
    if vault.this ~= this then
      return
    end
    for _, line in ipairs(lines) do
      on_line(vault, line)
    end
  end)
end

local function stop_timer(vault)
  if vault.timer then
    vault.timer:stop()
    vault.timer:close()
    vault.timer = nil
  end
end

--- Where a vault's brain command runs: from the folder, not from where
--- Neovim was started, where inside a project with an @rizom/brain of its
--- own `brain` would run that project's copy.
local function run_folder(vault)
  return vim.fn.isdirectory(vault.folder) == 1 and vault.folder or vim.uv.os_homedir()
end

--- Bound the output retained from each pipe, including during the version check.
local function capture()
  local tail = ""
  local function receive(_, data)
    if data then
      tail = (tail .. data):sub(-ERRORS_KEPT)
    end
  end
  return receive, function()
    return tail
  end
end

--- The last lines of what a command wrote as errors.
local function last_lines(written)
  local lines = vim.tbl_filter(function(line)
    return line:match("%S") ~= nil
  end, vim.split(written or "", "\n", { plain = true }))
  return table.concat(vim.list_slice(lines, math.max(1, #lines - ERROR_LINES + 1)), "\n")
end

--- After repeated failures, or one that needs an update (`final`),
--- only an explicit start tries again.
local function failed_start(vault, why, final)
  run_state.take(vault, "fail")
  local gave_up = vault.failed_starts >= MAX_FAILED_STARTS
  vault.failed_starts = final and MAX_FAILED_STARTS or vault.failed_starts + 1
  local lines = { why }
  if config.autostart and not gave_up and vault.failed_starts >= MAX_FAILED_STARTS then
    table.insert(lines, "It is not started again on its own when a file is opened: :Brain start tries again.")
  end
  notify(table.concat(lines, "\n"), vim.log.levels.ERROR, vault)
  vim.cmd("redrawstatus!")
end

local function ended(result, errors, done)
  local code = result.code ~= 0 and result.code or (done and done.exitCode or 0)
  local how = result.signal ~= 0 and ("was ended by signal " .. result.signal)
    or ("ended with exit code " .. code)
  local lines = { "brain vault " .. how .. ". Saves do not reach the brain until it runs." }
  local said = last_lines(errors)
  if done and done.message and done.message ~= said then
    table.insert(lines, done.message)
  end
  if said ~= "" then
    table.insert(lines, said)
  end
  return table.concat(lines, "\n")
end

--- Ask the brain command its version: `tell` gets nil when it can do what
--- the plugin needs, or why it cannot.
local function check_cli(folder, tell)
  local named = table.concat(config.cmd, " ")
  local install = "Install or update it with: bun add -g @rizom/brain"
  local cmd = vim.deepcopy(config.cmd)
  table.insert(cmd, "--version")
  local stdout, output = capture()
  local stderr, errors = capture()
  local ok, err = pcall(
    vim.system,
    cmd,
    { cwd = folder, text = true, timeout = VERSION_WAIT_MS, stdout = stdout, stderr = stderr },
    function(result)
      vim.schedule(function()
        if result.code ~= 0 or result.signal ~= 0 then
          local said = last_lines(errors())
          tell(
            "`"
              .. named
              .. " --version` ended with exit code "
              .. result.code
              .. ", so brain vault was not started."
              .. (said ~= "" and (" It said:\n" .. said) or "")
              .. "\n"
              .. install
          )
          return
        end
        local found = version.of(output())
        if not found then
          tell("Could not read `" .. named .. " --version`. This plugin needs @rizom/brain "
            .. version.min_brain_cli .. " or later.\n" .. install)
          return
        end
        if vim.version.lt(found, version.min_brain_cli) then
          tell(
            "The brain command is @rizom/brain "
              .. found
              .. "; this plugin needs "
              .. version.min_brain_cli
              .. " or later, so brain vault was not started.\n"
              .. install
          )
          return
        end
        tell(nil)
      end)
    end
  )
  if not ok then
    tell("The brain command could not be run (" .. named .. "): " .. tostring(err) .. "\n" .. install)
  end
end

--- Run a vault's brain vault. With `connect`, a new app password is fetched
--- first, by confirming in the brain, in the browser.
local function run(vault, options)
  find_names(vault)
  local cmd = vim.deepcopy(config.cmd)
  vim.list_extend(cmd, { "vault", vault.folder, "--json" })
  if vault.address then
    vim.list_extend(cmd, { "--address", vault.address })
  end
  if options and options.connect then
    table.insert(cmd, "--connect")
  end
  run_state.take(vault, "start")
  vault.pending = ""
  vault.plan = nil
  vault.conflicts = {}
  vault.pick_id = nil
  vault.shown = nil
  vault.last_unsaved = nil
  vault.done = nil
  local stderr, errors = capture()
  local this = {}
  vault.this = this
  local ok, job = pcall(vim.system, cmd, {
    cwd = run_folder(vault),
    stdin = true,
    stdout = function(_, data)
      if vault.this == this then
        on_stdout(vault, this, data)
      end
    end,
    stderr = stderr,
    text = true,
  }, function(result)
    vim.schedule(function()
      if vault.this ~= this then
        return
      end
      vault.job = nil
      drop_waiting(vault)
      stop_timer(vault)
      local done = vault.done
      if not done or done.exitCode ~= 0 or result.code ~= 0 or result.signal ~= 0 then
        failed_start(vault, ended(result, errors(), done))
        return
      end
      run_state.take(vault, "stopped")
      if done.message then
        notify(done.message, vim.log.levels.INFO, vault)
      end
      vim.cmd("redrawstatus!")
    end)
  end)
  if not ok then
    failed_start(vault, "brain could not be started: " .. tostring(job))
    return
  end
  vault.job = job
  tell_unsaved(vault)
  -- Changes are not always told by an event: looked at every second too.
  vault.timer = vim.uv.new_timer()
  vault.timer:start(
    1000,
    1000,
    vim.schedule_wrap(function()
      tell_unsaved(vault)
    end)
  )
end

--- Start following a vault's brain, once. The brain command is asked its
--- version first, until one was found new enough: one too old, or none, is
--- told and not started.
local function start(vault, options)
  if vault.job or vault.checking then
    return
  end
  local folder = run_folder(vault)
  if vault.checked_folder == folder then
    run(vault, options)
    return
  end
  run_state.take(vault, "start")
  vault.checking = true
  local this = {}
  vault.this = this
  check_cli(folder, function(problem)
    if vault.this ~= this then
      return
    end
    vault.checking = false
    if problem then
      failed_start(vault, problem, true)
      return
    end
    vault.checked_folder = folder
    run(vault, options)
  end)
end

--- Start it because the person said so: the starts that failed count no more.
local function start_by_hand(vault, options)
  vault.failed_starts = 0
  start(vault, options)
end

--- Ask a vault's job to stop; its job, to wait for, or nil when none ran.
local function ask_to_stop(vault)
  -- Still asking the brain command its version: nothing runs yet.
  if vault.checking then
    vault.checking = false
    vault.this = nil
    run_state.take(vault, "stopped")
  end
  local job = vault.job
  if job then
    send(vault, { type = "stop" })
    job:write(nil)
  end
  return job
end

-- How long jobs asked to stop are waited for, together, before they are ended.
local STOP_WAIT_MS = 3000

--- Wait for a job asked to stop until the deadline, then count it stopped.
local function finish_stop(vault, job, deadline)
  job:wait(math.max(0, math.floor((deadline - vim.uv.hrtime()) / 1e6)))
  -- Done here, not only when its exit is heard: a start right after must start.
  if vault.job == job then
    vault.job = nil
    drop_waiting(vault)
    vault.this = nil
    stop_timer(vault)
    run_state.take(vault, "stopped")
  end
end

local function stop(vault)
  local job = ask_to_stop(vault)
  if job then
    finish_stop(vault, job, vim.uv.hrtime() + STOP_WAIT_MS * 1e6)
  end
end

--- Stop every vault: all asked first, then waited for within one wait.
local function stop_all()
  local asked = {}
  for _, vault in ipairs(vaults) do
    local job = ask_to_stop(vault)
    if job then
      table.insert(asked, { vault, job })
    end
  end
  local deadline = vim.uv.hrtime() + STOP_WAIT_MS * 1e6
  for _, pair in ipairs(asked) do
    finish_stop(pair[1], pair[2], deadline)
  end
end

--- The vault meant here: the current buffer's, or the only one there is.
local function vault_here()
  local here = vault_of(vim.api.nvim_buf_get_name(0))
  if here then
    return here
  end
  if #vaults == 1 then
    return vaults[1]
  end
  return nil
end

--- Act on the vault meant here; with several and none here, the one picked.
local function with_vault(act)
  local here = vault_here()
  if here then
    act(here)
    return
  end
  if #vaults == 0 then
    notify(
      "Set a folder first: require('rizom-brain').setup({ vaults = { { folder = '~/brain' } } })",
      vim.log.levels.ERROR
    )
    return
  end
  vim.ui.select(vaults, {
    prompt = "Which folder?",
    format_item = function(vault)
      return vault.name .. "  (" .. vault.folder .. ")"
    end,
  }, function(vault)
    if vault then
      act(vault)
    end
  end)
end

--- Start following the brain of the folder meant here.
function M.start()
  with_vault(start_by_hand)
end

--- Stop following the brain of the folder meant here, waiting a moment for it to finish.
function M.stop()
  with_vault(stop)
end

--- Connect the folder meant here to its brain: confirm a new app password in the browser.
function M.connect()
  with_vault(function(vault)
    stop(vault)
    start_by_hand(vault, { connect = true })
  end)
end

--- Compare everything now.
function M.sync()
  with_vault(function(vault)
    send(vault, { type = "sync" })
  end)
end

--- Ask a vault's brain vault for its conflicts, to pick one from.
local function ask_conflicts(vault)
  if not vault.job then
    notify("Brain is not running: :Brain start first.", vim.log.levels.WARN, vault)
    return
  end
  vault.asked_conflicts = vault.asked_conflicts + 1
  vault.pick_id = vault.asked_conflicts
  send(vault, { type = "conflicts", id = vault.pick_id })
end

--- Pick a conflict waiting for a choice, and open it beside the brain's version.
function M.conflicts()
  with_vault(ask_conflicts)
end

local acts = {
  start = start_by_hand,
  stop = stop,
  sync = function(vault)
    send(vault, { type = "sync" })
  end,
  connect = function(vault)
    stop(vault)
    start_by_hand(vault, { connect = true })
  end,
  conflicts = ask_conflicts,
}

--- Act on the folder named, wherever the cursor is: start, stop, sync,
--- connect or conflicts. For pickers that choose a folder.
function M.act(folder, action)
  local act = acts[action]
  if not act then
    notify("Act how: start, stop, sync, connect or conflicts", vim.log.levels.ERROR)
    return
  end
  local named = (vim.fs.normalize(vim.fn.fnamemodify(vim.fs.normalize(folder), ":p")):gsub("/$", ""))
  for _, vault in ipairs(vaults) do
    if vault.folder == named then
      act(vault)
      return
    end
  end
  notify(folder .. " is not one of the folders set.", vim.log.levels.ERROR)
end

-- How many entries are asked for, nearest first.
local RELATED_LIMIT = 20

-- Why the brain relates nothing, by what it answered.
local related_why = {
  ["not-in-brain"] = "Your brain does not hold this note yet: ask again once it has gone up.",
  ["old-brain"] = "Your brain is from before it could tell what relates to a note.",
  ["no-index"] = "Your brain keeps no index of meaning, so it has nothing to tell by.",
  offline = "Your brain is away.",
  unavailable = "Your brain could not be asked just now.",
  ["signed-out"] = "Your brain did not take the app password: :Brain connect.",
  stopped = "Brain stopped before it answered.",
  ["old-cli"] = "Your brain command is too old to ask this: update it with bun add -g @rizom/brain.",
}

--- Ask the brain what it relates to the note here, nearest first. The
--- callback gets { vault = { name, folder }, entries = { { title,
--- entityType, path, distance, file } } }, `file` set when the folder holds
--- the entry; or nil and why not. With `opts.brains` (`all`, or a comma list
--- of domains), the brain also asks the brains it is connected with, with
--- the note's title and opening, and the answer holds `others` ({ { brain,
--- address, title, url } }), `not_answering` and `busy`; `others` is nil
--- from a brain from before it could ask them.
function M.related(callback, opts)
  local vault, path = vault_of(vim.api.nvim_buf_get_name(0))
  if not vault then
    callback(nil, "Open a note in one of the folders first.")
    return
  end
  if not vault.job then
    callback(nil, "Brain is not running here: :Brain start first.")
    return
  end
  local brains = opts and opts.brains
  request(vault, { type = "related", path = path, limit = RELATED_LIMIT, brains = brains }, function(event)
    if event.status ~= "ok" and not (brains and event.status == "no-index") then
      callback(nil, related_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
      return
    end
    local entries = vim.tbl_map(function(entry)
      return {
        title = entry.title,
        entityType = entry.entityType,
        path = entry.path,
        distance = entry.distance,
        file = entry.inVault and (vault.folder .. "/" .. entry.path) or nil,
      }
    end, event.entries or {})
    local others = event.others
      and vim
        .iter(event.others)
        :map(function(other)
          return vim.tbl_map(function(entry)
            return { brain = other.brain, address = entry.address, title = entry.title, url = entry.url }
          end, other.results or {})
        end)
        :flatten()
        :totable()
    callback({
      vault = { name = vault.name, folder = vault.folder },
      entries = entries,
      others = others,
      not_answering = event.notAnswering or {},
      busy = event.busy or {},
    })
  end)
end

--- Whether the related pane asks the brains yours is connected with too.
function M.related_asks_other_brains()
  return type(config.related) == "table" and config.related.other_brains == true
end

-- Why the brain could not be asked, by what came back.
local ask_why = {
  ["old-brain"] = "Your brain is from before it could be asked.",
  offline = "Your brain is away.",
  unavailable = "Your brain could not be asked just now.",
  ["signed-out"] = "Your brain did not take the app password: :Brain connect.",
  stopped = "Brain stopped before it answered.",
  ["old-cli"] = "Your brain command is too old to ask this: update it with bun add -g @rizom/brain.",
}

--- The folder named, or the one the current buffer is in.
local function vault_named(folder)
  if folder then
    for _, vault in ipairs(vaults) do
      if vault.folder == folder then
        return vault
      end
    end
    return nil
  end
  return (vault_of(vim.api.nvim_buf_get_name(0)))
end

--- A request to the brain that answers with a turn of the conversation.
local function ask_request(command, callback, folder)
  local vault = vault_named(folder)
  if not vault then
    callback(nil, "Open a note in one of the folders first.")
    return
  end
  if not vault.job then
    callback(nil, "Brain is not running here: :Brain start first.")
    return
  end
  request(vault, command, function(event)
    if event.status == "refused" then
      callback(nil, event.reason)
      return
    end
    if event.status ~= "ok" or not event.turn then
      callback(nil, ask_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
      return
    end
    local turn = event.turn
    turn.sources = vim.tbl_map(function(source)
      local file = source.path and (vault.folder .. "/" .. source.path) or nil
      source.file = (file and vim.uv.fs_stat(file)) and file or nil
      return source
    end, turn.sources or {})
    turn.confirmations = turn.confirmations or {}
    callback(turn)
  end)
end

--- Ask the brain of a folder a question: { question, conversation?, path? }.
--- The callback gets the turn { conversation, text, sources = { { title,
--- path, url, address, excerpt, file } }, confirmations = { { id, summary,
--- preview } } }, `file` set when the folder holds the source and `address`
--- when it is another brain's entry; or nil and why not. The
--- folder is the current buffer's unless named.
function M.ask(input, callback, folder)
  ask_request({
    type = "question",
    question = input.question,
    conversation = input.conversation,
    path = input.path,
  }, callback, folder)
end

--- Say yes or no to a change the brain waits to make: { conversation,
--- approval, confirmed }. Answered with a turn, as M.ask is.
function M.approve(input, callback, folder)
  ask_request({
    type = "approval",
    conversation = input.conversation,
    approval = input.approval,
    confirmed = input.confirmed,
  }, callback, folder)
end

--- The folder a buffer's file is in, and its path there: { name, folder,
--- path }, or nil.
function M.place(buffer)
  local vault, path = vault_of(vim.api.nvim_buf_get_name(buffer or 0))
  if not vault then
    return nil
  end
  return { name = vault.name, folder = vault.folder, path = path }
end

--- The folder meant here, as commands find it: the current buffer's, the
--- only one, or the one picked. `act` gets { name, folder, running }.
function M.pick(act)
  with_vault(function(vault)
    act({ name = vault.name, folder = vault.folder, running = vault.job ~= nil })
  end)
end


-- What came of publishing, other than published, refused or unsent, by name.
local publish_said = {
  ["not-in-brain"] = function(name)
    return name .. " is not in your brain yet, so it cannot be published."
  end,
  conflict = function(name)
    return name .. " was also changed in your brain, so nothing was published. Settle the conflict first (:Brain conflicts), then publish."
  end,
  ["old-brain"] = function()
    return "Your brain is from before it could publish from here. Update it to use this."
  end,
  offline = function()
    return "Your brain cannot be reached. Nothing was published."
  end,
  unavailable = function()
    return "Your brain cannot publish right now. Nothing was published."
  end,
  ["signed-out"] = function()
    return "Your brain did not take the app password: :Brain connect. Nothing was published."
  end,
  stopped = function()
    return "Brain stopped before your brain answered: it may or may not have been published. Look in your brain."
  end,
  ["old-cli"] = function()
    return "Your brain command is too old to publish: update it with bun add -g @rizom/brain."
  end,
}

--- Publish the entry the file here is, after a yes: a post, a deck, a
--- project, in its type's folder. What the file holds is what is published,
--- so a buffer with unsaved changes is saved first; the brain decides
--- whether it may be published, and its reason is told when it says no.
function M.publish()
  local vault, path = vault_of(vim.api.nvim_buf_get_name(0))
  if not vault then
    notify("Open an entry in one of the folders first.", vim.log.levels.WARN)
    return
  end
  local name = vim.fn.fnamemodify(path, ":t:r")
  if not path:find("/", 1, true) or not path:match("%.md$") then
    notify("Only an entry in a type's folder, such as a post, a deck or a project, is published.", vim.log.levels.WARN, vault)
    return
  end
  if vim.bo.modified then
    notify("Save " .. name .. " first: what is published is what the file holds.", vim.log.levels.WARN, vault)
    return
  end
  if not vault.job then
    notify("Brain is not running here: :Brain start first.", vim.log.levels.WARN, vault)
    return
  end
  vim.ui.select({ "Yes", "No" }, {
    prompt = "Publish " .. name .. "? Your brain publishes it now, where entries of its kind are published.",
  }, function(choice)
    if choice ~= "Yes" then
      return
    end
    notify("Publishing " .. name .. "…", nil, vault)
    request(vault, { type = "publish", path = path }, function(event)
      -- Not published: a publish that lost to the brain's version put that
      -- version into the file, which the buffer then shows.
      if event.status ~= "published" then
        local buffer = buffer_for(vault, path)
        if buffer and not vim.bo[buffer].modified then
          read_again(buffer)
        end
      end
      if event.status == "published" then
        notify("Published " .. name .. "." .. (event.url and (" It is at " .. event.url .. ".") or ""), nil, vault)
      elseif event.status == "refused" then
        notify("Your brain did not publish " .. name .. ": " .. tostring(event.reason), vim.log.levels.WARN, vault)
      elseif event.status == "unsent" then
        notify(
          "Nothing was published: what you changed in " .. name .. " could not be sent first. " .. tostring(event.reason),
          vim.log.levels.WARN,
          vault
        )
      else
        local said = publish_said[event.status]
        notify(said and said(name) or ("Your brain answered " .. tostring(event.status) .. "."), vim.log.levels.WARN, vault)
      end
    end)
  end)
end

-- Why the brain's types or a template could not be had.
local shapes_why = {
  ["old-brain"] = "Your brain is from before it could tell its types.",
  offline = "Your brain is away.",
  unavailable = "Your brain could not be asked just now.",
  ["signed-out"] = "Your brain did not take the app password: :Brain connect.",
  stopped = "Brain stopped before your brain answered.",
  ["old-cli"] = "Your brain command is too old to ask this: update it with bun add -g @rizom/brain.",
}

--- A request to a folder's brain vault, which must be running there.
local function running_request(folder, command, callback, on_answer)
  local vault = vault_named(folder)
  if not vault or not vault.job then
    callback(nil, "Brain is not running here: :Brain start first.")
    return
  end
  request(vault, command, on_answer)
end

--- The types a new entry can be made of in a folder: callback(types) or
--- callback(nil, why).
function M.shapes(callback, folder)
  running_request(folder, { type = "shapes" }, callback, function(event)
    if event.status == "ok" then
      callback(event.types or {})
    else
      callback(nil, shapes_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
    end
  end)
end

-- How many entries a search asks for.
local SEARCH_LIMIT = 20

-- Why a search could not be asked: as for shapes, but an old brain is too old to search.
local search_why = vim.tbl_extend("force", shapes_why, { ["old-brain"] = "Your brain is from before it could be searched." })

--- Search a folder's brain, by meaning where it keeps an index, else by
--- words: callback({ entries = { { title, entityType, path, score, excerpt,
--- file } } }) with `file` set when the folder holds the entry; or
--- callback(nil, why). With `opts.across`, the brains it is connected with
--- too: the answer also holds `others` ({ { brain, address, title, excerpt,
--- url, score } }, each brain's in its order), and `not_answering` and `busy`,
--- the brains that did not answer in time and those past their limits.
--- `opts.brains` names the brains to search instead, by a comma list of
--- domains.
function M.search(query, callback, folder, opts)
  local across = opts and opts.across
  local command = { type = "search", query = query, limit = SEARCH_LIMIT, brains = opts and opts.brains or (across and "all" or nil) }
  running_request(folder, command, callback, function(event)
    if event.status ~= "ok" then
      callback(nil, search_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
      return
    end
    local vault = vault_named(folder)
    callback({
      entries = vim.tbl_map(function(entry)
        return {
          title = entry.title,
          entityType = entry.entityType,
          path = entry.path,
          score = entry.score,
          excerpt = entry.excerpt,
          file = entry.inVault and vault and (vault.folder .. "/" .. entry.path) or nil,
        }
      end, event.entries or {}),
      others = vim.iter(event.others or {})
        :map(function(other)
          return vim.tbl_map(function(entry)
            return {
              brain = other.brain,
              address = entry.address,
              title = entry.title,
              excerpt = entry.excerpt,
              url = entry.url,
              score = entry.score,
            }
          end, other.results or {})
        end)
        :flatten()
        :totable(),
      not_answering = event.notAnswering or {},
      busy = event.busy or {},
    })
  end)
end

-- Why the brains a note may link to could not be read: as for shapes, but an
-- old brain is too old to link to others.
local link_why = vim.tbl_extend("force", shapes_why, {
  ["old-brain"] = "Your brain is from before it could link to other brains.",
})

--- The brains a note in a folder may link to, the ones its brain is
--- connected with: callback({ { domain, name } }) or callback(nil, why).
function M.brains(callback, folder)
  running_request(folder, { type = "brains" }, callback, function(event)
    if event.status == "ok" then
      callback(event.brains or {})
    else
      callback(nil, link_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
    end
  end)
end

--- Where the entry another brain's address (@brain/type/id) names is:
--- callback({ title, url, stale }) with `stale` when that brain did not
--- answer and the page is the one it last gave; callback({ title, path })
--- for a copy the brain holds, its file in the folder; callback({ title,
--- text }) for an entry that brain shares with this one, its text to read;
--- or callback(nil, why).
function M.resolve(address, callback, folder)
  local other = address:match("^@([^/]+)") or address
  -- This editor shows a copy held there and a shared entry's text.
  running_request(folder, { type = "resolve", address = address, readable = true }, callback, function(event)
    if event.status == "found" then
      callback({ title = event.title, url = event.url, stale = event.stale == true })
    elseif event.status == "copy" then
      callback({ title = event.title, path = event.path })
    elseif event.status == "shared" then
      callback({ title = event.title, text = event.text })
    elseif event.status == "not-found" then
      callback(nil, "@" .. other .. " shows no such entry as " .. address .. ", or not to you.")
    elseif event.status == "not-answering" then
      callback(nil, "@" .. other .. " does not answer: " .. address .. " cannot be opened now.")
    else
      callback(nil, link_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
    end
  end)
end

--- A new entry's text from its type's template and the id the brain makes
--- of its title: callback({ content, id }) or callback(nil, why). The date
--- is the day as this computer sees it.
function M.template(input, callback, folder)
  local command = { type = "template", entityType = input.entityType, title = input.title, date = os.date("%Y-%m-%d") }
  running_request(folder, command, callback, function(event)
    if event.status == "ok" then
      callback({ content = event.content, id = event.entryId })
    elseif event.status == "unknown-type" then
      callback(nil, "Your brain has no type " .. input.entityType .. ".")
    elseif event.status == "singleton" then
      callback(nil, "Your brain keeps one " .. input.entityType .. "; edit it rather than make another.")
    else
      callback(nil, shapes_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
    end
  end)
end

-- Why comments could not be read or written: as for shapes, but for a note
-- the brain does not hold, and a brain too old to keep them.
local comments_why = vim.tbl_extend("force", shapes_why, {
  ["not-in-brain"] = "Your brain does not hold this note yet: comment on it once it has gone up.",
  ["old-brain"] = "Your brain is from before it kept comments.",
})

--- A request about the comments on the note a buffer holds: `on_ok` gets
--- the answer when it worked, `callback` nil and why when it did not.
local function comments_request(buffer, command, callback, on_ok)
  local vault, path = vault_of(vim.api.nvim_buf_get_name(buffer))
  if not vault or not path:match("%.md$") then
    callback(nil, "Open a note in one of the folders first.")
    return
  end
  if not vault.job then
    callback(nil, "Brain is not running here: :Brain start first.")
    return
  end
  request(vault, vim.tbl_extend("force", command, { path = path }), function(event)
    if event.status == "ok" then
      on_ok(event)
    elseif event.status == "refused" then
      callback(nil, event.reason)
    elseif event.status == "no-passage" then
      callback(nil, event.reason .. ".")
    else
      callback(nil, comments_why[event.status] or ("Your brain answered " .. tostring(event.status) .. "."))
    end
  end)
end

--- What a buffer holds, saved or not, as brain vault finds passages in it.
local function buffer_text(buffer)
  return table.concat(vim.api.nvim_buf_get_lines(buffer, 0, -1, false), "\n") .. "\n"
end

--- The threads of comments on the note a buffer holds: callback({ { id,
--- passage = { quote }, created, resolved = { name, at }, remarks = { {
--- name, at, text } }, at = { line, col, endLine, endCol } } }), or
--- callback(nil, why). The open threads come in the order of their passages,
--- those whose passage is gone after them, then the resolved ones. `at` is
--- where the passage is in the buffer now, when it is there: lines from 1,
--- bytes of the line from 0, its end not included. What the brain suggests
--- as threads comes as a third argument, each as a thread is, with
--- `proposed = { place }`: where it was said, when that has a name.
function M.comments(buffer, callback)
  comments_request(buffer, { type = "comments", buffer = buffer_text(buffer) }, callback, function(event)
    -- A brain command from before suggestions tells of none.
    callback(event.threads or {}, nil, event.proposals or {})
  end)
end

--- Do something with the comments on the note a buffer holds: { act =
--- "open", selection, text }, { act = "answer", threadId, text }, { act =
--- "resolve" | "reopen" | "remove", threadId }, { act = "attach", threadId,
--- selection }, a selection counted as `at` is, or, for what the brain
--- suggests, { act = "accept" | "dismiss", threadId }. callback(true), or
--- callback(nil, why).
function M.comment(buffer, action, callback)
  if action.selection then
    action = vim.tbl_extend("force", action, { buffer = buffer_text(buffer) })
  end
  comments_request(buffer, { type = "comment", action = action }, callback, function()
    callback(true)
  end)
end

--- A file made in a folder outside the editor's buffers: sent up now, not
--- after the pause for typing.
function M.saved(folder, path)
  local vault = vault_named(folder)
  if vault then
    send(vault, { type = "saved", path = path })
  end
end

--- The conflict meant from the current window: its copy, the one shown, or
--- the only one on its file. Several on its file: none, with why.
local function conflict_here(vault)
  local path = vault_path(vault, vim.api.nvim_buf_get_name(0))
  for _, conflict in ipairs(vault.conflicts) do
    if conflict.copy == path then
      return conflict
    end
  end
  local shown = vault.shown
  if shown and (shown.path == path or shown.flavor ~= "text") then
    for _, conflict in ipairs(vault.conflicts) do
      if conflict.copy == shown.copy then
        return conflict
      end
    end
  end
  local on_file = vim.tbl_filter(function(conflict)
    return conflict.path == path
  end, vault.conflicts)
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
  with_vault(function(vault)
    local conflict, why = conflict_here(vault)
    if not conflict then
      notify(why, vim.log.levels.WARN, vault)
      return
    end
    if which == "mine" then
      local file = buffer_for(vault, conflict.path)
      if file and vim.bo[file].modified then
        notify(
          "Save or undo your changes to " .. conflict.path .. " first: keeping your version replaces the file.",
          vim.log.levels.WARN,
          vault
        )
        return
      end
      -- What you merged into your version counts: it is saved first. Copies
      -- in Conflicts/ are never synced.
      local copy = buffer_for(vault, conflict.copy)
      if copy and vim.bo[copy].modified then
        vim.api.nvim_buf_call(copy, function()
          vim.cmd("silent write")
        end)
      end
    end
    send(vault, { type = "settle", copy = conflict.copy, keep = which, seen = conflict.seen })
  end)
end

local shown = {
  starting = "starting",
  syncing = "syncing",
  ["in-step"] = "in step",
  away = "away",
  retrying = "a sync failed, retrying",
  stopped = "stopped",
  failed = "stopped, see :messages",
}

--- A vault's run, as told: "Brain: in step", or with several folders, with its name.
local function status_of(vault)
  local label = #vaults > 1 and ("Brain " .. vault.name) or "Brain"
  local word = vault.state == "off" and "not started" or shown[vault.state]
  local status = label .. ": " .. word
  local waiting = #vault.conflicts
  if waiting == 0 then
    return status
  end
  return status .. (waiting == 1 and ", 1 conflict" or string.format(", %d conflicts", waiting))
end

--- Where the run of the folder here is, for the statusline, with the
--- conflicts waiting; nothing before it started. With one folder it shows
--- everywhere; with several, nothing outside them.
function M.status()
  local vault = vault_here()
  if not vault or vault.state == "off" then
    return ""
  end
  return status_of(vault)
end

--- Where every folder's run is, one line each.
function M.statuses()
  return vim.tbl_map(status_of, vaults)
end

--- Every folder set, with its brain and where its run is: for pickers.
function M.vaults()
  return vim.tbl_map(function(vault)
    return {
      name = vault.name,
      folder = vault.folder,
      address = vault.address,
      state = vault.state,
      status = status_of(vault),
      conflicts = #vault.conflicts,
    }
  end, vaults)
end

--- Where the run of the folder here is, by name.
function M.state()
  local vault = vault_here()
  return vault and vault.state or "off"
end

--- Whether one folder is the other, or inside it.
local function within(folder, other)
  return folder == other or folder:sub(1, #other + 1) == other .. "/"
end

function M.setup(options)
  options = options or {}
  -- Set up again: what ran is stopped, and starts afresh.
  stop_all()
  config = vim.tbl_deep_extend("force", vim.deepcopy(defaults), options)
  vaults = {}
  local group = vim.api.nvim_create_augroup("RizomBrain", { clear = true })
  if options.folder then
    notify(
      "Set the folders as vaults: require('rizom-brain').setup({ vaults = { { folder = '"
        .. options.folder
        .. "', address = 'yourname.rizom.ai' } } })",
      vim.log.levels.ERROR
    )
  end
  for _, spec in ipairs(config.vaults) do
    if type(spec) ~= "table" or type(spec.folder) ~= "string" then
      notify("Each vault needs its folder: { folder = '~/brain' }", vim.log.levels.ERROR)
    else
      local vault = new_vault(spec)
      local refused = nil
      -- Where each folder really is counts too: through a link, two can be one.
      for _, other in ipairs(vaults) do
        for _, name in ipairs(vault.names) do
          for _, other_name in ipairs(other.names) do
            if refused then
              break
            elseif name == other_name then
              refused = "it is the same folder as " .. other.folder
            elseif within(name, other_name) then
              refused = "it is inside " .. other.folder
            elseif within(other_name, name) then
              refused = "it holds " .. other.folder
            end
          end
        end
      end
      if refused then
        notify(vault.folder .. " is not kept in step: " .. refused .. ".", vim.log.levels.ERROR)
      else
        table.insert(vaults, vault)
      end
    end
  end
  if #vaults == 0 then
    return
  end
  -- Every buffer, its path looked at: a folder's name can hold characters an
  -- autocommand pattern reads as its own.
  if config.autostart then
    vim.api.nvim_create_autocmd({ "BufReadPost", "BufNewFile" }, {
      group = group,
      callback = function(args)
        local vault = vault_of(args.file)
        -- One whose starts keep failing is started by hand, with :Brain start.
        if vault and vault.failed_starts < MAX_FAILED_STARTS then
          start(vault)
        end
      end,
    })
  end
  vim.api.nvim_create_autocmd("BufWritePost", {
    group = group,
    callback = function(args)
      local vault, path = vault_of(args.file)
      if not vault then
        return
      end
      -- A note made or retitled here: links read the folder again.
      local links = package.loaded["rizom-brain.links"]
      if links then
        links.invalidate(vault.folder)
      end
      -- Not unsaved any more first, so the save is not taken for typing.
      tell_unsaved(vault)
      send(vault, { type = "saved", path = path })
    end,
  })
  vim.api.nvim_create_autocmd({ "BufModifiedSet", "TextChanged", "InsertLeave", "BufDelete" }, {
    group = group,
    callback = function()
      vim.schedule(function()
        for _, vault in ipairs(vaults) do
          tell_unsaved(vault)
        end
      end)
    end,
  })
  if config.links then
    -- Links in a note: completion after [[, gf on a link.
    vim.api.nvim_create_autocmd({ "BufEnter", "BufReadPost", "BufNewFile" }, {
      group = group,
      callback = function(args)
        if args.file:sub(-3) == ".md" and vault_of(args.file) then
          require("rizom-brain.links").attach(args.buf)
        end
      end,
    })
    local has_cmp, cmp = pcall(require, "cmp")
    if has_cmp and not cmp_registered then
      cmp.register_source("rizom_brain", require("rizom-brain.cmp").new())
      cmp_registered = true
    end
  end
  -- Another brain's entries, at their addresses: read as their owners wrote
  -- them, never edited here, since the next sync puts them back.
  vim.api.nvim_create_autocmd({ "BufReadPost", "BufEnter" }, {
    group = group,
    callback = function(args)
      local vault, path = vault_of(args.file)
      if vault and path and path:sub(1, 1) == "@" then
        vim.bo[args.buf].readonly = true
        vim.bo[args.buf].modifiable = false
      end
    end,
  })
  vim.api.nvim_create_autocmd("VimLeavePre", {
    group = group,
    callback = stop_all,
  })
end

return M
