-- What the brain relates to the note you are in, in a pane beside it that
-- follows you from note to note and refreshes when you save, as Obsidian's
-- side panel does. Enter on an entry the folder holds opens it.

local brain = require("rizom-brain")

local M = {}

local pane = { buffer = nil, window = nil, files = {}, group = nil, asked = 0, note = nil, timer = nil }

-- How long a run of note changes settles before the brain is asked.
local SETTLE_MS = 150

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

--- Whether the pane shows in this tab.
local function is_open_here()
  return pane.window ~= nil
    and vim.api.nvim_win_is_valid(pane.window)
    and vim.api.nvim_win_get_tabpage(pane.window) == vim.api.nvim_get_current_tabpage()
end

--- The note a buffer holds: { folder, path, key }, or nil for anything else.
local function note_of(buffer)
  local place = brain.place(buffer)
  if not place or not place.path:match("%.md$") then
    return nil
  end
  return { folder = place.folder, path = place.path, key = place.folder .. "/" .. place.path }
end

local function render(lines, files)
  if not (pane.buffer and vim.api.nvim_buf_is_valid(pane.buffer)) then
    return
  end
  pane.files = files or {}
  vim.bo[pane.buffer].modifiable = true
  vim.api.nvim_buf_set_lines(pane.buffer, 0, -1, false, lines)
  vim.bo[pane.buffer].modifiable = false
  vim.bo[pane.buffer].modified = false
end

--- Ask what the brain relates to a buffer's note, and show it. A note
--- asked about already is asked again only when told to (on save).
local function refresh(buffer, again)
  if not is_open_here() or not vim.api.nvim_buf_is_valid(buffer) then
    return
  end
  local note = note_of(buffer)
  if not note or (note.key == pane.note and not again) then
    return
  end
  pane.note = note.key
  -- Only the latest ask is shown: notes change faster than brains answer.
  pane.asked = pane.asked + 1
  local this = pane.asked
  local name = vim.fs.basename(note.path)
  render({ "# Related to " .. name, "", "_Asking…_" })
  vim.api.nvim_buf_call(buffer, function()
    brain.related(function(answer, why)
      if this ~= pane.asked then
        return
      end
      if not answer then
        render({ "# Related to " .. name, "", "> " .. why })
        return
      end
      if #answer.entries == 0 then
        render({ "# Related to " .. name, "", "Your brain relates nothing to this note yet." })
        return
      end
      local lines = { "# Related to " .. name, "" }
      local files = {}
      for _, entry in ipairs(answer.entries) do
        local where = entry.file and "" or ", not in this folder"
        table.insert(lines, "- " .. entry.title .. " (" .. entry.entityType .. where .. ")")
        files[#lines] = entry.file
      end
      render(lines, files)
    end)
  end)
end

--- A window to open a file in: the one before the pane when it holds a
--- file, else the first such window in this tab, else a new split.
local function editing_window()
  local function holds_files(window)
    return window ~= pane.window
      and vim.api.nvim_win_is_valid(window)
      and vim.bo[vim.api.nvim_win_get_buf(window)].buftype == ""
  end
  local before = vim.fn.win_getid(vim.fn.winnr("#"))
  if before ~= 0 and holds_files(before) then
    return before
  end
  for _, window in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
    if holds_files(window) then
      return window
    end
  end
  vim.cmd("leftabove vsplit")
  return vim.api.nvim_get_current_win()
end

--- Open the entry on the cursor's line, in the window beside the pane.
local function open_entry()
  local file = pane.files[vim.api.nvim_win_get_cursor(0)[1]]
  if not file then
    return
  end
  vim.api.nvim_set_current_win(editing_window())
  vim.cmd("edit " .. vim.fn.fnameescape(file))
end

--- The pane's buffer: a scratch buffer with its keys, made again when it
--- was deleted (:bdelete leaves it valid but no longer a scratch buffer).
local function pane_buffer()
  local buffer = pane.buffer
  if buffer and vim.api.nvim_buf_is_valid(buffer) then
    if vim.api.nvim_buf_is_loaded(buffer) and vim.bo[buffer].buftype == "nofile" then
      return buffer
    end
    pcall(vim.api.nvim_buf_delete, buffer, { force = true })
  end
  buffer = vim.api.nvim_create_buf(false, true)
  vim.api.nvim_buf_set_name(buffer, "brain://related")
  vim.bo[buffer].filetype = "markdown"
  vim.bo[buffer].bufhidden = "hide"
  vim.keymap.set("n", "<CR>", open_entry, { buffer = buffer, desc = "Open this entry" })
  pane.buffer = buffer
  return buffer
end

local function stop_timer()
  if pane.timer then
    pane.timer:stop()
    pane.timer:close()
    pane.timer = nil
  end
end

local function close()
  if pane.window and vim.api.nvim_win_is_valid(pane.window) then
    pcall(vim.api.nvim_win_close, pane.window, true)
  end
  pane.window = nil
  pane.note = nil
  stop_timer()
  if pane.group then
    pcall(vim.api.nvim_del_augroup_by_id, pane.group)
    pane.group = nil
  end
end

--- Ask about a buffer's note once the moving about settles.
local function settle_then_refresh(buffer)
  stop_timer()
  pane.timer = vim.uv.new_timer()
  pane.timer:start(
    SETTLE_MS,
    0,
    vim.schedule_wrap(function()
      stop_timer()
      refresh(buffer, false)
    end)
  )
end

--- Open the pane for the note here, or close it when it is open in this
--- tab. Open in another tab, it moves here.
function M.toggle()
  if is_open_here() then
    close()
    return
  end
  close()
  local note = vim.api.nvim_get_current_buf()
  if not note_of(note) then
    notify("Open a note in one of the folders first.", vim.log.levels.WARN)
    return
  end
  local buffer = pane_buffer()
  local from = vim.api.nvim_get_current_win()
  vim.cmd("botright vsplit")
  pane.window = vim.api.nvim_get_current_win()
  vim.api.nvim_win_set_buf(pane.window, buffer)
  vim.api.nvim_win_set_width(pane.window, math.max(40, math.floor(vim.o.columns / 4)))
  vim.wo[pane.window].wrap = true
  vim.wo[pane.window].linebreak = true
  vim.wo[pane.window].winfixwidth = true
  vim.api.nvim_set_current_win(from)
  -- It follows the note you are in, and asks again on save.
  pane.group = vim.api.nvim_create_augroup("RizomBrainRelated", { clear = true })
  vim.api.nvim_create_autocmd("BufEnter", {
    group = pane.group,
    callback = function(args)
      if args.buf ~= pane.buffer then
        settle_then_refresh(args.buf)
      end
    end,
  })
  vim.api.nvim_create_autocmd("BufWritePost", {
    group = pane.group,
    callback = function(args)
      refresh(args.buf, true)
    end,
  })
  vim.api.nvim_create_autocmd("WinClosed", {
    group = pane.group,
    pattern = tostring(pane.window),
    callback = function()
      vim.schedule(close)
    end,
  })
  refresh(note, true)
end

return M
