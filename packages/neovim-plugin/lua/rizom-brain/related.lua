-- What the brain relates to the note you are in, in a pane beside it that
-- follows you from note to note and refreshes when you save, as Obsidian's
-- side panel does. Enter on an entry the folder holds opens it.

local brain = require("rizom-brain")

local M = {}

local pane = { buffer = nil, window = nil, files = {}, group = nil, asked = 0 }

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

local function is_open()
  return pane.window ~= nil and vim.api.nvim_win_is_valid(pane.window)
end

local function render(lines, files)
  if not (pane.buffer and vim.api.nvim_buf_is_valid(pane.buffer)) then
    return
  end
  pane.files = files or {}
  vim.bo[pane.buffer].modifiable = true
  vim.api.nvim_buf_set_lines(pane.buffer, 0, -1, false, lines)
  vim.bo[pane.buffer].modifiable = false
end

--- Ask for what the brain relates to a buffer's note, and show it.
local function refresh(buffer)
  if not is_open() or not vim.api.nvim_buf_is_valid(buffer) then
    return
  end
  local place = vim.api.nvim_buf_call(buffer, function()
    return brain.place(0)
  end)
  if not place then
    return
  end
  -- Only the latest ask is shown: notes change faster than brains answer.
  pane.asked = pane.asked + 1
  local this = pane.asked
  local name = vim.fs.basename(place.path)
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

--- Open the entry on the cursor's line, in the window beside the pane.
local function open_entry()
  local file = pane.files[vim.api.nvim_win_get_cursor(0)[1]]
  if not file then
    return
  end
  vim.cmd("wincmd p")
  if vim.api.nvim_get_current_win() == pane.window then
    vim.cmd("leftabove vsplit")
  end
  vim.cmd("edit " .. vim.fn.fnameescape(file))
end

local function close()
  if is_open() then
    vim.api.nvim_win_close(pane.window, true)
  end
  pane.window = nil
  if pane.group then
    vim.api.nvim_del_augroup_by_id(pane.group)
    pane.group = nil
  end
end

--- Open the pane for the note here, or close it when it is open.
function M.toggle()
  if is_open() then
    close()
    return
  end
  local note = vim.api.nvim_get_current_buf()
  if not brain.place(note) then
    notify("Open a note in one of the folders first.", vim.log.levels.WARN)
    return
  end
  if not (pane.buffer and vim.api.nvim_buf_is_valid(pane.buffer)) then
    pane.buffer = vim.api.nvim_create_buf(false, true)
    vim.api.nvim_buf_set_name(pane.buffer, "brain://related")
    vim.bo[pane.buffer].filetype = "markdown"
    vim.bo[pane.buffer].bufhidden = "hide"
    vim.keymap.set("n", "<CR>", open_entry, { buffer = pane.buffer, desc = "Open this entry" })
  end
  local from = vim.api.nvim_get_current_win()
  vim.cmd("botright vsplit")
  pane.window = vim.api.nvim_get_current_win()
  vim.api.nvim_win_set_buf(pane.window, pane.buffer)
  vim.api.nvim_win_set_width(pane.window, math.max(40, math.floor(vim.o.columns / 4)))
  vim.wo[pane.window].wrap = true
  vim.wo[pane.window].linebreak = true
  vim.wo[pane.window].winfixwidth = true
  vim.api.nvim_set_current_win(from)
  -- It follows the note you are in, and what you save.
  pane.group = vim.api.nvim_create_augroup("RizomBrainRelated", { clear = true })
  vim.api.nvim_create_autocmd({ "BufEnter", "BufWritePost" }, {
    group = pane.group,
    callback = function(args)
      if args.buf ~= pane.buffer and brain.place(args.buf) then
        refresh(args.buf)
      end
    end,
  })
  vim.api.nvim_create_autocmd("WinClosed", {
    group = pane.group,
    pattern = tostring(pane.window),
    callback = function()
      vim.schedule(close)
    end,
  })
  refresh(note)
end

return M
