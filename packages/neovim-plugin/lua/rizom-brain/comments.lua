-- Comments on a passage of a note, by the people of its brain: the threads
-- of the note you are in, in a list beside it, with each open thread's
-- passage marked in the note. A thread is opened on a visual selection, and
-- answered, resolved, attached to other words or removed from the list. The
-- brain keeps a passage by its words, so it is found again after the note
-- changed, and listed as lost when its words are gone. What the brain
-- suggests as a thread, from what people said in a conversation, is listed
-- above the threads, to be added to the comments or dismissed.

local brain = require("rizom-brain")

local M = {}

local list = {
  buffer = nil,
  window = nil,
  -- The buffer of the note whose threads are listed.
  note = nil,
  -- The thread, or the suggestion, on each line of the list.
  rows = {},
  -- The mark on each thread's passage in the note, by the thread's id.
  marks = {},
  -- What the brain suggests as threads, as last read.
  proposals = {},
  -- The suggestion last gone to: its passage shows in the note.
  looked = nil,
  group = nil,
  asked = 0,
}

local namespace = vim.api.nvim_create_namespace("rizom_brain_comments")

-- How much of a passage a thread is headed with.
local QUOTE_LENGTH = 140

local KEYS = "<CR> go to the passage · r reply · x resolve or reopen · a attach to the last selection · D remove · + add a suggestion to the comments · - dismiss a suggestion · q close"

--- The highlight of a passage with an open thread: a theme can set its own.
local function set_highlight()
  vim.api.nvim_set_hl(0, "RizomBrainComment", { link = "DiffText", default = true })
end
set_highlight()
vim.api.nvim_create_autocmd("ColorScheme", {
  group = vim.api.nvim_create_augroup("RizomBrainCommentHighlight", { clear = true }),
  callback = set_highlight,
})

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

--- Whether a buffer holds a note of one of the folders.
local function is_note(buffer)
  local place = brain.place(buffer)
  return place ~= nil and place.path:match("%.md$") ~= nil
end

--- When something was said, briefly: the time today, else the day.
local function time_of(at)
  local year, month, day, hour, minute, second = (at or ""):match("^(%d+)-(%d+)-(%d+)T(%d+):(%d+):(%d+)")
  if not year then
    return ""
  end
  -- Told in the time of the world: shown in the time here.
  local now = os.time()
  local there = os.date("!*t", now)
  there.isdst = nil
  local ahead = os.difftime(now, os.time(there))
  local made = os.time({ year = year, month = month, day = day, hour = hour, min = minute, sec = second }) + ahead
  if os.date("%Y-%m-%d", made) == os.date("%Y-%m-%d", now) then
    return os.date("%H:%M", made)
  end
  local shown = tonumber(os.date("%d", made)) .. os.date(" %b", made)
  return os.date("%Y", made) == os.date("%Y", now) and shown or (shown .. os.date(" %Y", made))
end

--- A passage as one line for a thread's head.
local function quote_line(passage)
  local line = vim.trim((passage.quote:gsub("%s+", " ")))
  if vim.fn.strchars(line) > QUOTE_LENGTH then
    line = vim.trim(vim.fn.strcharpart(line, 0, QUOTE_LENGTH - 1)) .. "…"
  end
  return "> " .. line
end

local function clear_marks()
  if list.note and vim.api.nvim_buf_is_valid(list.note) then
    vim.api.nvim_buf_clear_namespace(list.note, namespace, 0, -1)
  end
  list.marks = {}
end

--- The highlight of a passage: an open thread's shows, and of what the
--- brain suggests only the one last gone to.
local function highlight_of(thread)
  local shows = not thread.resolved
  if thread.proposed then
    shows = thread.id == list.looked
  end
  return shows and "RizomBrainComment" or nil
end

--- Mark each passage found in the note, the open threads' so it shows. A
--- mark moves with what is typed around it.
local function mark(threads)
  clear_marks()
  for _, thread in ipairs(threads) do
    local at = thread.at
    if at then
      list.marks[thread.id] = vim.api.nvim_buf_set_extmark(list.note, namespace, at.line - 1, at.col, {
        end_row = at.endLine - 1,
        end_col = at.endCol,
        hl_group = highlight_of(thread),
        -- The note may have changed since it was told: never an error.
        strict = false,
      })
    end
  end
end

--- Show the passage of one suggestion in the note, and of no other.
local function look(proposal)
  list.looked = proposal.id
  for _, other in ipairs(list.proposals) do
    local id = list.marks[other.id]
    local at = id and vim.api.nvim_buf_get_extmark_by_id(list.note, namespace, id, { details = true }) or {}
    if at[1] then
      vim.api.nvim_buf_set_extmark(list.note, namespace, at[1], at[2], {
        id = id,
        end_row = at[3].end_row,
        end_col = at[3].end_col,
        hl_group = highlight_of(other),
        strict = false,
      })
    end
  end
end

local function show(lines, rows)
  list.rows = rows or {}
  if not (list.buffer and vim.api.nvim_buf_is_valid(list.buffer)) then
    return
  end
  vim.bo[list.buffer].modifiable = true
  vim.api.nvim_buf_set_lines(list.buffer, 0, -1, false, lines)
  vim.bo[list.buffer].modifiable = false
  vim.bo[list.buffer].modified = false
end

local function heading()
  return { "# Comments on " .. vim.fs.basename(vim.api.nvim_buf_get_name(list.note)), KEYS, "" }
end

--- Where a suggested thread's remarks were said, as one line.
local function source_of(proposal)
  local place = proposal.proposed.place
  return place and ("From the conversation in " .. place) or "From a conversation"
end

--- The threads as the list shows them: what the brain suggests first, under
--- a heading of its own, then the open ones as they come, the resolved ones
--- under a heading of their own.
local function lines_of(threads, proposals)
  local lines, rows = heading(), {}
  local function add(text, thread)
    table.insert(lines, text)
    rows[#lines] = thread
  end
  local function add_remarks(thread)
    for _, remark in ipairs(thread.remarks) do
      add(remark.name .. " · " .. time_of(remark.at), thread)
      for _, said in ipairs(vim.split(remark.text, "\n", { plain = true })) do
        add("  " .. said, thread)
      end
    end
  end
  if #proposals > 0 then
    add("## Suggested from conversations")
    add("")
    for _, proposal in ipairs(proposals) do
      add("_" .. source_of(proposal) .. "_", proposal)
      add(quote_line(proposal.passage), proposal)
      add_remarks(proposal)
      add("")
    end
  end
  if #threads == 0 and #proposals == 0 then
    add("No comments yet. Select words in the note and run :'<,'>Brain comment to say something about them.")
  end
  local resolved = #vim.tbl_filter(function(thread)
    return thread.resolved ~= nil
  end, threads)
  local under_resolved = false
  for _, thread in ipairs(threads) do
    if thread.resolved and not under_resolved then
      under_resolved = true
      add("## Resolved (" .. resolved .. ")")
      add("")
    end
    add(quote_line(thread.passage), thread)
    if not thread.at and not thread.resolved then
      add("_These words are no longer in the note. Select the words this is about now, then press a here._", thread)
    end
    add_remarks(thread)
    if thread.resolved then
      add("_Resolved by " .. thread.resolved.name .. " · " .. time_of(thread.resolved.at) .. "_", thread)
    end
    add("")
  end
  return lines, rows
end

--- Read the note's threads again, and show and mark them.
local function refresh()
  if not (list.note and vim.api.nvim_buf_is_valid(list.note)) then
    return
  end
  -- Only the latest answer is shown.
  list.asked = list.asked + 1
  local this = list.asked
  brain.comments(list.note, function(threads, why, proposals)
    if this ~= list.asked or not (list.note and vim.api.nvim_buf_is_valid(list.note)) then
      return
    end
    if not threads then
      clear_marks()
      list.proposals = {}
      show(vim.list_extend(heading(), { "> " .. why }))
      return
    end
    list.proposals = proposals
    mark(vim.list_extend(vim.list_extend({}, threads), proposals))
    show(lines_of(threads, proposals))
  end)
end

--- Do something with a thread of the note listed, then read the list again.
local function act(action)
  brain.comment(list.note, action, function(done, why)
    if not done then
      notify(why, vim.log.levels.WARN)
      return
    end
    refresh()
  end)
end

--- The last visual selection of a buffer, as brain vault takes it: lines
--- from 1, bytes of the line from 0, its end not included. Characters as
--- they were selected; lines, a block, or lines named that are not the
--- selection's, as whole lines. Nil when nothing was selected.
local function selection_of(buffer, line1, line2)
  local from = vim.api.nvim_buf_get_mark(buffer, "<")
  local to = vim.api.nvim_buf_get_mark(buffer, ">")
  local mode = vim.api.nvim_buf_call(buffer, vim.fn.visualmode)
  line1, line2 = line1 or from[1], line2 or to[1]
  if line1 == 0 or line2 == 0 then
    return nil
  end
  local last = vim.api.nvim_buf_get_lines(buffer, line2 - 1, line2, false)[1] or ""
  if mode ~= "v" or from[1] ~= line1 or to[1] ~= line2 then
    return { line = line1, col = 0, endLine = line2, endCol = #last }
  end
  local end_col = to[2]
  if end_col >= #last then
    end_col = #last
  elseif vim.o.selection ~= "exclusive" then
    -- The mark is on the last character selected: past all its bytes.
    end_col = end_col + 1 + vim.str_utf_end(last, end_col + 1)
  end
  return { line = line1, col = from[2], endLine = line2, endCol = end_col }
end

--- The thread, or the suggestion, on the cursor's line of the list.
local function row_here()
  return list.rows[vim.api.nvim_win_get_cursor(0)[1]]
end

--- The thread on the cursor's line of the list. A suggestion is none yet:
--- it says so.
local function thread_here()
  local thread = row_here()
  if thread and thread.proposed then
    notify("This is a suggestion: add it to the comments with + first, or dismiss it with -.", vim.log.levels.WARN)
    return nil
  end
  return thread
end

--- The suggestion on the cursor's line of the list. A thread is none: it
--- says so.
local function proposal_here()
  local proposal = row_here()
  if proposal and not proposal.proposed then
    notify("Only a suggestion is added to the comments or dismissed.", vim.log.levels.WARN)
    return nil
  end
  return proposal
end

--- A window on the note in this tab: one that shows it, else a new one.
local function note_window()
  for _, window in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
    if vim.api.nvim_win_get_buf(window) == list.note then
      return window
    end
  end
  vim.cmd("leftabove vsplit")
  vim.api.nvim_win_set_buf(0, list.note)
  return vim.api.nvim_get_current_win()
end

--- Go to the passage of the thread on the cursor's line, where it is now.
--- A suggestion's passage shows in the note from then on.
local function go_to_passage()
  local thread = row_here()
  if not thread then
    return
  end
  if thread.proposed then
    look(thread)
  end
  local id = list.marks[thread.id]
  local at = id and vim.api.nvim_buf_get_extmark_by_id(list.note, namespace, id, {}) or {}
  if not at[1] then
    notify("These words are no longer in the note.", vim.log.levels.WARN)
    return
  end
  local window = note_window()
  vim.api.nvim_set_current_win(window)
  vim.api.nvim_win_set_cursor(window, { at[1] + 1, at[2] })
end

local function reply()
  local thread = thread_here()
  if not thread then
    return
  end
  vim.ui.input({ prompt = "Reply: " }, function(text)
    if text and vim.trim(text) ~= "" then
      act({ act = "answer", threadId = thread.id, text = vim.trim(text) })
    end
  end)
end

local function resolve_or_reopen()
  local thread = thread_here()
  if thread then
    act({ act = thread.resolved and "reopen" or "resolve", threadId = thread.id })
  end
end

--- Attach a thread whose words are gone to the note's last selection.
local function attach()
  local thread = thread_here()
  if not thread then
    return
  end
  if thread.at then
    notify("Its words are still in the note: only a thread that lost them is attached again.", vim.log.levels.WARN)
    return
  end
  local selection = selection_of(list.note)
  if not selection then
    notify("Select the words this is about in the note first, then press a here.", vim.log.levels.WARN)
    return
  end
  act({ act = "attach", threadId = thread.id, selection = selection })
end

local function remove()
  local thread = thread_here()
  if thread and vim.fn.confirm("Remove this thread for everyone?", "&Remove\n&Keep", 2) == 1 then
    act({ act = "remove", threadId = thread.id })
  end
end

--- Add the suggestion on the cursor's line to the comments: a thread from
--- then on, for everyone who can read the note.
local function accept()
  local proposal = proposal_here()
  if proposal then
    act({ act = "accept", threadId = proposal.id })
  end
end

local function dismiss()
  local proposal = proposal_here()
  if proposal then
    act({ act = "dismiss", threadId = proposal.id })
  end
end

local function close()
  -- First, so closing its window here is not heard as the list being closed.
  if list.group then
    pcall(vim.api.nvim_del_augroup_by_id, list.group)
    list.group = nil
  end
  if list.window and vim.api.nvim_win_is_valid(list.window) then
    pcall(vim.api.nvim_win_close, list.window, true)
  end
  list.window = nil
  clear_marks()
  list.note = nil
  list.rows = {}
  list.proposals = {}
  list.looked = nil
end

--- The list's buffer: a scratch buffer with its keys, made again when it
--- was deleted (:bdelete leaves it valid but no longer a scratch buffer).
local function list_buffer()
  local buffer = list.buffer
  if buffer and vim.api.nvim_buf_is_valid(buffer) then
    if vim.api.nvim_buf_is_loaded(buffer) and vim.bo[buffer].buftype == "nofile" then
      return buffer
    end
    pcall(vim.api.nvim_buf_delete, buffer, { force = true })
  end
  buffer = vim.api.nvim_create_buf(false, true)
  vim.api.nvim_buf_set_name(buffer, "brain://comments")
  vim.bo[buffer].filetype = "markdown"
  vim.bo[buffer].bufhidden = "hide"
  local keys = {
    ["<CR>"] = { go_to_passage, "Go to this thread's passage" },
    r = { reply, "Reply in this thread" },
    x = { resolve_or_reopen, "Resolve or reopen this thread" },
    a = { attach, "Attach this thread to the note's last selection" },
    D = { remove, "Remove this thread" },
    ["+"] = { accept, "Add this suggestion to the comments" },
    ["-"] = { dismiss, "Dismiss this suggestion" },
    q = { close, "Close the comments" },
  }
  for key, does in pairs(keys) do
    vim.keymap.set("n", key, does[1], { buffer = buffer, nowait = true, desc = does[2] })
  end
  list.buffer = buffer
  return buffer
end

--- List a note's threads beside it, and mark their passages in it. Open
--- already, the list turns to this note and is read again.
local function open_for(note)
  local shown = list.window ~= nil
    and vim.api.nvim_win_is_valid(list.window)
    and vim.api.nvim_win_get_tabpage(list.window) == vim.api.nvim_get_current_tabpage()
  if not shown then
    close()
    local buffer = list_buffer()
    local from = vim.api.nvim_get_current_win()
    vim.cmd("botright vsplit")
    list.window = vim.api.nvim_get_current_win()
    vim.api.nvim_win_set_buf(list.window, buffer)
    vim.api.nvim_win_set_width(list.window, math.max(40, math.floor(vim.o.columns / 4)))
    vim.wo[list.window].wrap = true
    vim.wo[list.window].linebreak = true
    vim.wo[list.window].winfixwidth = true
    vim.api.nvim_set_current_win(from)
    list.group = vim.api.nvim_create_augroup("RizomBrainComments", { clear = true })
    vim.api.nvim_create_autocmd("WinClosed", {
      group = list.group,
      pattern = tostring(list.window),
      callback = function()
        vim.schedule(close)
      end,
    })
    -- The note gone, its list goes too.
    vim.api.nvim_create_autocmd({ "BufDelete", "BufWipeout" }, {
      group = list.group,
      callback = function(args)
        if args.buf == list.note then
          vim.schedule(close)
        end
      end,
    })
  end
  clear_marks()
  if note ~= list.note then
    list.proposals = {}
    list.looked = nil
  end
  list.note = note
  show(vim.list_extend(heading(), { "_Asking…_" }))
  refresh()
end

--- List the threads of the note here; in the list itself, read them again.
function M.open()
  local note = vim.api.nvim_get_current_buf()
  if note == list.buffer and list.note then
    refresh()
    return
  end
  if not is_note(note) then
    notify("Open a note in one of the folders first.", vim.log.levels.WARN)
    return
  end
  open_for(note)
end

--- Open a thread on the words selected in the note here, by the range of
--- the :Brain command given. Without a text, it is asked for.
function M.comment(text, command)
  local note = vim.api.nvim_get_current_buf()
  if not is_note(note) then
    notify("Open a note in one of the folders first.", vim.log.levels.WARN)
    return
  end
  if command.range == 0 then
    notify("Select the words to comment on first, then :'<,'>Brain comment.", vim.log.levels.WARN)
    return
  end
  local selection = selection_of(note, command.line1, command.line2)
  local function open(said)
    if not said or vim.trim(said) == "" then
      return
    end
    brain.comment(note, { act = "open", selection = selection, text = vim.trim(said) }, function(done, why)
      if not done then
        notify(why, vim.log.levels.WARN)
        return
      end
      -- The thread is shown where it was made: listed, its passage marked.
      if vim.api.nvim_buf_is_valid(note) then
        open_for(note)
      end
    end)
  end
  if text and text ~= "" then
    open(text)
    return
  end
  vim.ui.input({ prompt = "Comment on these words: " }, open)
end

--- Comments changed in a folder's brain, or may have: a list of a note of
--- that folder is read again.
function M.changed(folder)
  if not (list.note and vim.api.nvim_buf_is_valid(list.note)) then
    return
  end
  local place = brain.place(list.note)
  if place and place.folder == folder then
    refresh()
  end
end

return M
