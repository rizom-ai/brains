-- Asking the brain from Neovim: a chat pane per folder, as Markdown. A
-- question is about the note it was asked from; the brain's answer comes with
-- its sources, which open with Enter, and the changes it waits to make, which
-- :Brain approve and :Brain decline answer. A source from another brain opens
-- by its address, as a link to it does, and i inserts it as a link in the note.

local brain = require("rizom-brain")
local links = require("rizom-brain.links")

local M = {}

-- The chat of each folder, by its folder: what was said, the conversation
-- it is in, the note it is about, its buffer, and the source on each line.
local chats = {}

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

local function chat_for(folder, name)
  if not chats[folder] then
    chats[folder] = { folder = folder, name = name, entries = {}, numbered = 0, sources = {} }
  end
  return chats[folder]
end

--- The chat a buffer shows, or the chat of the folder its file is in.
local function chat_here()
  local folder = vim.b.rizom_brain_chat
  if folder and chats[folder] then
    return chats[folder]
  end
  local place = brain.place(0)
  if not place then
    return nil
  end
  local chat = chat_for(place.folder, place.name)
  chat.about = place.path
  return chat
end

--- The chat here, when it can take something new: not while the brain is
--- still answering, as Obsidian's panel waits too, so an answer always lands
--- in the conversation it belongs to.
local function ready_chat()
  local chat = chat_here()
  if not chat then
    notify("Open a note in one of the folders first.", vim.log.levels.WARN)
    return nil
  end
  if chat.waiting then
    notify("Your brain is still answering: wait for it first.", vim.log.levels.WARN)
    return nil
  end
  return chat
end

local function lines_of(text)
  return vim.split(text or "", "\n", { plain = true })
end

--- The chat as Markdown, and the source on each line.
local function render(chat)
  local lines = { "# Ask " .. chat.name, "" }
  if chat.about then
    vim.list_extend(lines, { "About " .. chat.about, "" })
  end
  local sources = {}
  for _, entry in ipairs(chat.entries) do
    if entry.kind == "you" then
      vim.list_extend(lines, { "## You", "" })
      vim.list_extend(lines, lines_of(entry.text))
      table.insert(lines, "")
    elseif entry.kind == "failed" then
      vim.list_extend(lines, { "> " .. entry.text, "" })
    else
      vim.list_extend(lines, { "## " .. chat.name, "" })
      vim.list_extend(lines, lines_of(entry.text))
      table.insert(lines, "")
      if #entry.sources > 0 then
        table.insert(lines, "Sources:")
        for _, source in ipairs(entry.sources) do
          local where = ""
          if source.file then
            where = " (" .. source.path .. ")"
          elseif source.path then
            where = " (" .. source.path .. ", not in this folder)"
          elseif source.address then
            where = " (" .. source.address .. ")"
          elseif source.url then
            where = " (" .. source.url .. ")"
          end
          table.insert(lines, "- " .. source.title .. where)
          sources[#lines] = source
        end
        table.insert(lines, "")
      end
      for _, change in ipairs(entry.confirmations) do
        local mark = change.state == "approved" and "[x]" or change.state == "declined" and "[-]" or "[ ]"
        local how = change.state and (": " .. change.state)
          or string.format(": :Brain approve %d or :Brain decline %d", change.number, change.number)
        table.insert(lines, string.format("- %s %d. %s%s", mark, change.number, change.summary, how))
        for _, line in ipairs(change.preview and lines_of(change.preview) or {}) do
          table.insert(lines, "    " .. line)
        end
      end
      if #entry.confirmations > 0 then
        table.insert(lines, "")
      end
    end
  end
  if chat.waiting then
    table.insert(lines, "_Asking…_")
  end
  chat.sources = sources
  if chat.buffer and vim.api.nvim_buf_is_valid(chat.buffer) then
    vim.bo[chat.buffer].modifiable = true
    vim.api.nvim_buf_set_lines(chat.buffer, 0, -1, false, lines)
    vim.bo[chat.buffer].modifiable = false
  end
end

--- The source on the cursor's line, or nil.
local function source_here(chat)
  return chat.sources[vim.api.nvim_win_get_cursor(0)[1]]
end

--- Open the source on the cursor's line: a file the folder holds in the
--- window before the chat's, another brain's entry as a link to it opens.
local function open_source(chat)
  local source = source_here(chat)
  if source and source.file then
    local here = vim.api.nvim_get_current_win()
    vim.cmd("wincmd p")
    if vim.api.nvim_get_current_win() == here then
      vim.cmd("leftabove vsplit")
    end
    vim.cmd("edit " .. vim.fn.fnameescape(source.file))
  elseif source and source.address then
    links.open_other(source.address, chat.folder)
  end
end

--- Insert the source on the cursor's line, another brain's entry, as a link
--- at the cursor in the window before the chat's, and go there.
local function insert_source(chat)
  local source = source_here(chat)
  if not (source and source.address) then
    notify("Only a source from another brain is inserted as a link here.", vim.log.levels.WARN)
    return
  end
  local here = vim.api.nvim_get_current_win()
  vim.cmd("wincmd p")
  if vim.api.nvim_get_current_win() == here or not vim.bo.modifiable then
    vim.api.nvim_set_current_win(here)
    notify("Open a note beside the chat to insert the link into.", vim.log.levels.WARN)
    return
  end
  vim.api.nvim_put({ links.link_to(source.address, source.title) }, "c", true, true)
end

--- The chat's buffer, made when there is none, shown in a pane of its own
--- in this tab.
local function show(chat)
  -- Deleted (:bdelete) leaves it valid but unloaded, without its keys: made again.
  if chat.buffer and vim.api.nvim_buf_is_valid(chat.buffer) and not vim.api.nvim_buf_is_loaded(chat.buffer) then
    pcall(vim.api.nvim_buf_delete, chat.buffer, { force = true })
  end
  if not (chat.buffer and vim.api.nvim_buf_is_valid(chat.buffer)) then
    chat.buffer = vim.api.nvim_create_buf(false, true)
    -- By the folder: two folders may share a name.
    vim.api.nvim_buf_set_name(chat.buffer, "brain://" .. chat.folder .. "/ask")
    vim.bo[chat.buffer].filetype = "markdown"
    vim.bo[chat.buffer].bufhidden = "hide"
    vim.b[chat.buffer].rizom_brain_chat = chat.folder
    vim.keymap.set("n", "<CR>", function()
      open_source(chat)
    end, { buffer = chat.buffer, desc = "Open this source" })
    vim.keymap.set("n", "i", function()
      insert_source(chat)
    end, { buffer = chat.buffer, desc = "Insert this source as a link in the note" })
    vim.keymap.set("n", "a", function()
      M.ask()
    end, { buffer = chat.buffer, desc = "Ask your brain" })
  end
  local tab = vim.api.nvim_get_current_tabpage()
  local here = vim.tbl_filter(function(window)
    return vim.api.nvim_win_get_tabpage(window) == tab
  end, vim.fn.win_findbuf(chat.buffer))
  if #here == 0 then
    local from = vim.api.nvim_get_current_win()
    vim.cmd("botright vsplit")
    vim.api.nvim_win_set_buf(0, chat.buffer)
    vim.api.nvim_win_set_width(0, math.max(50, math.floor(vim.o.columns / 3)))
    vim.wo.wrap = true
    vim.wo.linebreak = true
    vim.api.nvim_set_current_win(from)
  end
  render(chat)
end

--- What came back, into the chat: a turn of the conversation, or why not.
local function heard(chat, turn, why)
  chat.waiting = false
  if not turn then
    table.insert(chat.entries, { kind = "failed", text = why })
    render(chat)
    return
  end
  chat.conversation = turn.conversation
  for _, change in ipairs(turn.confirmations) do
    chat.numbered = chat.numbered + 1
    change.number = chat.numbered
  end
  table.insert(chat.entries, {
    kind = "brain",
    text = turn.text ~= "" and turn.text or (turn.error or ""),
    sources = turn.sources,
    confirmations = turn.confirmations,
  })
  render(chat)
end

--- Put a question to the brain in a chat, about the note named (or none),
--- and show the chat.
local function put(chat, question, about)
  table.insert(chat.entries, { kind = "you", text = question })
  chat.waiting = true
  show(chat)
  brain.ask({ question = question, conversation = chat.conversation, path = about }, function(turn, why)
    heard(chat, turn, why)
  end, chat.folder)
end

--- Ask the brain a question, about the note it is asked from; without one,
--- it is asked for. A passage, such as the lines selected, goes quoted
--- under the question: the brain reads it with it.
function M.ask(question, passage)
  local chat = ready_chat()
  if not chat then
    return
  end
  if not question or vim.trim(question) == "" then
    vim.ui.input({ prompt = "Ask " .. chat.name .. ": " }, function(typed)
      if typed and vim.trim(typed) ~= "" then
        M.ask(typed, passage)
      end
    end)
    return
  end
  if passage and #passage > 0 then
    local quoted = vim.tbl_map(function(line)
      return "> " .. line
    end, passage)
    question = question .. "\n\nAbout this passage:\n" .. table.concat(quoted, "\n")
  end
  put(chat, question, chat.about)
end

--- Ask the brain of a folder, wherever the cursor is: for a captured link.
function M.ask_in(folder, question)
  local name = folder
  for _, vault in ipairs(brain.vaults()) do
    if vault.folder == folder then
      name = vault.name
    end
  end
  local chat = chat_for(folder, name)
  if chat.waiting then
    notify("Not sent: your brain is still answering. Try again in a moment. " .. question, vim.log.levels.WARN)
    return
  end
  -- About no note, as Obsidian sends a link.
  chat.about = nil
  put(chat, question, nil)
end

--- Say yes or no to a change the brain waits to make: the one numbered, or
--- the first that waits.
local function decide(confirmed, number)
  local chat = ready_chat()
  if not chat then
    return
  end
  local wanted = tonumber(number)
  local change
  for _, entry in ipairs(chat.entries) do
    for _, candidate in ipairs(entry.confirmations or {}) do
      if not change and not candidate.state and (wanted == nil or candidate.number == wanted) then
        change = candidate
      end
    end
  end
  if not change then
    notify(
      wanted and ("Change " .. wanted .. " does not wait for your yes.") or "No change waits for your yes.",
      vim.log.levels.WARN
    )
    return
  end
  change.state = confirmed and "approved" or "declined"
  chat.waiting = true
  show(chat)
  brain.approve({ conversation = chat.conversation, approval = change.id, confirmed = confirmed }, function(turn, why)
    if not turn then
      change.state = nil
    end
    heard(chat, turn, why)
  end, chat.folder)
end

function M.approve(number)
  decide(true, number)
end

function M.decline(number)
  decide(false, number)
end

--- Start a new conversation in the chat here.
function M.new()
  local chat = ready_chat()
  if not chat then
    return
  end
  chat.entries = {}
  chat.conversation = nil
  chat.waiting = false
  chat.numbered = 0
  if vim.b.rizom_brain_chat then
    chat.about = nil
  end
  render(chat)
end

return M
