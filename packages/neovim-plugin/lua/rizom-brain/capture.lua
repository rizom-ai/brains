-- Capture: a thought, or the lines selected, becomes a note at the top of a
-- brain's folder, titled by its first line, and goes up at once. A web
-- address alone is a link: the brain is asked to save it, as Obsidian asks.

local brain = require("rizom-brain")

local M = {}

-- The longest title a captured text gets from its first line.
local TITLE_LENGTH = 60

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

--- A line without Markdown's marks: a link is its text; headings, quotes,
--- list marks and rules at the start go, and so do emphasis and code marks.
local function plain(raw)
  local line = raw:gsub("!?%[([^%]]*)%]%([^)]*%)", "%1")
  local before
  repeat
    before = line
    line = line
      :gsub("^%s*#+%s+", "")
      :gsub("^%s*>%s*", "")
      :gsub("^%s*[-*+]%s+", "")
      :gsub("^%s*%d+[.)]%s+", "")
      :gsub("^%s*%-%-%-+%s*$", "")
  until line == before
  line = line:gsub("[*_`~]+", ""):gsub("%s+", " ")
  return vim.trim(line)
end

--- A title for a captured text: its first line that says something, cut at a
--- word when it runs long. Empty when the text says nothing.
function M.title_of(text)
  local line = ""
  for _, raw in ipairs(vim.split(text, "\n", { plain = true })) do
    line = plain(raw)
    if line ~= "" then
      break
    end
  end
  -- Counted and cut in characters, never inside one.
  if vim.fn.strchars(line) <= TITLE_LENGTH then
    return line
  end
  local cut = vim.fn.strcharpart(line, 0, TITLE_LENGTH + 1)
  local space = cut:find(" [^ ]*$")
  return vim.trim(space and space > 1 and cut:sub(1, space - 1) or vim.fn.strcharpart(cut, 0, TITLE_LENGTH))
end

--- The address a captured text is, when it is one web address and nothing else.
function M.link_of(text)
  local candidate = vim.trim(text)
  if candidate == "" or candidate:find("%s") then
    return nil
  end
  -- A scheme in any case, as an address reads it.
  if candidate:lower():match("^https?://[^/?#]+") then
    return candidate
  end
  return nil
end

--- A title as a file name: nothing a file name cannot hold, no dots at its ends.
local function file_name_of(title)
  local name = title:gsub('[\\/:%*%?"<>|#%^%[%]]', " "):gsub("%s+", " ")
  name = vim.trim(name):gsub("^%.+", ""):gsub("%.+$", "")
  return vim.trim(name)
end

--- The note a captured text becomes: { path, content } at the top of the
--- folder, under the next free name its title gives; nil when there is no
--- text or no usable name.
function M.note_of(text, title, exists)
  local name = file_name_of(title)
  if vim.trim(text) == "" or name == "" then
    return nil
  end
  local content = text:sub(-1) == "\n" and text or (text .. "\n")
  if not exists(name .. ".md") then
    return { path = name .. ".md", content = content }
  end
  for number = 2, 999 do
    local path = string.format("%s %d.md", name, number)
    if not exists(path) then
      return { path = path, content = content }
    end
  end
  return nil
end

--- Make the note in the folder, and send it up at once when Brain runs there.
local function send(vault, text)
  local link = M.link_of(text)
  if link then
    require("rizom-brain.chat").ask_in(vault.folder, "Save this link: " .. link)
    return
  end
  vim.ui.input({ prompt = "Title: ", default = M.title_of(text) }, function(title)
    if title == nil then
      return
    end
    local note = M.note_of(text, title, function(path)
      return vim.uv.fs_stat(vault.folder .. "/" .. path) ~= nil
    end)
    if not note then
      notify("Nothing was sent: it needs some text and a title.", vim.log.levels.WARN)
      return
    end
    vim.fn.mkdir(vault.folder, "p")
    local file, err = io.open(vault.folder .. "/" .. note.path, "w")
    if not file then
      notify("The note could not be made: " .. tostring(err), vim.log.levels.ERROR)
      return
    end
    file:write(note.content)
    file:close()
    if vault.running then
      brain.saved(vault.folder, note.path)
      notify("Sent to your brain as " .. note.path .. ".")
    else
      notify("Saved as " .. note.path .. ". It goes to your brain once Brain runs in " .. vault.name .. ".")
    end
  end)
end

--- Capture a text for the brain of the folder here; without a text, it is asked for.
function M.capture(text)
  brain.pick(function(vault)
    if text and vim.trim(text) ~= "" then
      send(vault, text)
      return
    end
    vim.ui.input({ prompt = "Send to " .. vault.name .. ": " }, function(typed)
      if typed and vim.trim(typed) ~= "" then
        send(vault, typed)
      end
    end)
  end)
end

return M
