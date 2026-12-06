-- Links between a brain's entries, as the brain writes them: [[type/id|words]],
-- or [[id]] for a link the brain could not place, such as one to another
-- brain. In the folder a note is id.md at the top, any other entry
-- type/id.md. Everything here reads the folder; nothing asks the brain.

local brain = require("rizom-brain")

local M = {}

-- Folders in a brain's folder that hold no entries.
local NOT_ENTRIES = { Conflicts = true, _obsidian = true }

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

--- The first lines of a file, enough for its title.
local function head(file)
  local lines = {}
  local handle = io.open(file)
  if not handle then
    return lines
  end
  for line in handle:lines() do
    table.insert(lines, line)
    if #lines >= 40 then
      break
    end
  end
  handle:close()
  return lines
end

--- An entry's title: its frontmatter title, its first heading, or its id.
local function title_of(file, id)
  local lines = head(file)
  if lines[1] == "---" then
    for index = 2, #lines do
      if lines[index] == "---" then
        break
      end
      local title = lines[index]:match("^title:%s*(.-)%s*$")
      if title and title ~= "" then
        return (title:gsub('^"(.*)"$', "%1"):gsub("^'(.*)'$", "%1"))
      end
    end
  end
  for _, line in ipairs(lines) do
    local heading = line:match("^#%s+(.-)%s*$")
    if heading and heading ~= "" then
      return heading
    end
  end
  return id
end

local function markdown_in(directory)
  local names = {}
  for name, kind in vim.fs.dir(directory) do
    if kind == "file" and name:sub(-3) == ".md" and name:sub(1, 1) ~= "." then
      table.insert(names, name)
    end
  end
  table.sort(names)
  return names
end

--- The entries of a brain's folder: { type, id, title, file }, notes first.
function M.entries(folder)
  local entries = {}
  for _, name in ipairs(markdown_in(folder)) do
    local id = name:sub(1, -4)
    table.insert(entries, { type = "note", id = id, title = title_of(folder .. "/" .. name, id), file = folder .. "/" .. name })
  end
  local types = {}
  for name, kind in vim.fs.dir(folder) do
    if kind == "directory" and name:sub(1, 1) ~= "." and not NOT_ENTRIES[name] then
      table.insert(types, name)
    end
  end
  table.sort(types)
  for _, entity_type in ipairs(types) do
    local directory = folder .. "/" .. entity_type
    for _, name in ipairs(markdown_in(directory)) do
      local id = name:sub(1, -4)
      local file = directory .. "/" .. name
      table.insert(entries, { type = entity_type, id = id, title = title_of(file, id), file = file })
    end
  end
  return entries
end

--- What a link names: { type?, id } from the text between [[ and ]].
local function parse(inner)
  local target = vim.trim(inner:match("^([^|]*)") or "")
  local entity_type, id = target:match("^([^/]+)/(.+)$")
  if entity_type then
    return { type = entity_type, id = id }
  end
  return { id = target }
end

--- The file a link leads to in the folder, or nil when the folder has none.
function M.target(folder, inner)
  local link = parse(inner)
  if link.id == "" then
    return nil
  end
  if link.type then
    local file = link.type == "note" and (folder .. "/" .. link.id .. ".md")
      or (folder .. "/" .. link.type .. "/" .. link.id .. ".md")
    return vim.uv.fs_stat(file) and file or nil
  end
  -- A short link: a note of that id first, then an entry of any type.
  for _, entry in ipairs(M.entries(folder)) do
    if entry.id == link.id then
      return entry.file
    end
  end
  return nil
end

--- The link under the cursor: the text between its [[ and ]], or nil.
local function link_at_cursor()
  local line = vim.api.nvim_get_current_line()
  local column = vim.api.nvim_win_get_cursor(0)[2] + 1
  local from = 1
  while true do
    local open, close = line:find("%[%[[^%]]-%]%]", from)
    if not open then
      return nil
    end
    if column >= open and column <= close then
      return line:sub(open + 2, close - 2)
    end
    from = close + 1
  end
end

--- Follow the link under the cursor to its entry's file; elsewhere, gf as
--- Neovim has it.
function M.follow()
  local inner = link_at_cursor()
  local place = brain.place(0)
  if not inner or not place then
    vim.cmd("normal! gf")
    return
  end
  local file = M.target(place.folder, inner)
  if not file then
    local link = parse(inner)
    notify(
      (link.type and (link.type .. "/") or "") .. link.id .. " is not in this folder: it may be in another brain, or not saved here yet.",
      vim.log.levels.WARN
    )
    return
  end
  vim.cmd("edit " .. vim.fn.fnameescape(file))
end

--- The places in the folder that link to an entry: quickfix items.
function M.backlinks(folder, entity_type, id)
  local wanted = { entity_type .. "/" .. id, id }
  local found = {}
  for _, entry in ipairs(M.entries(folder)) do
    if not (entry.type == entity_type and entry.id == id) then
      local handle = io.open(entry.file)
      if handle then
        local number = 0
        for line in handle:lines() do
          number = number + 1
          for inner in line:gmatch("%[%[([^%]]-)%]%]") do
            local target = vim.trim(inner:match("^([^|]*)") or "")
            if vim.tbl_contains(wanted, target) then
              table.insert(found, { filename = entry.file, lnum = number, text = vim.trim(line) })
              break
            end
          end
        end
        handle:close()
      end
    end
  end
  return found
end

--- The entry the current buffer is: { folder, type, id }, or nil.
local function entry_here()
  local place = brain.place(0)
  if not place or place.path:sub(-3) ~= ".md" then
    return nil
  end
  local entity_type, id = place.path:match("^([^/]+)/([^/]+)%.md$")
  if not entity_type then
    entity_type, id = "note", place.path:match("^([^/]+)%.md$")
  end
  if not id then
    return nil
  end
  return { folder = place.folder, type = entity_type, id = id }
end

M.entry_here = entry_here

--- List what links to the entry here in the quickfix list.
function M.backlinks_here()
  local here = entry_here()
  if not here then
    notify("Open an entry in one of the folders first.", vim.log.levels.WARN)
    return
  end
  local found = M.backlinks(here.folder, here.type, here.id)
  vim.fn.setqflist({}, " ", { title = "Links to " .. here.type .. "/" .. here.id, items = found })
  if #found == 0 then
    notify("Nothing in this folder links to " .. here.type .. "/" .. here.id .. ".")
    return
  end
  vim.cmd("copen")
  vim.cmd("wincmd p")
end

--- The entries matching what was typed after [[, as completion items:
--- { word, abbr, menu, entry }. Matches at the start of an id or a title come first.
function M.candidates(folder, typed)
  local query = typed:lower()
  local first, rest = {}, {}
  for _, entry in ipairs(M.entries(folder)) do
    local key = entry.type .. "/" .. entry.id
    local title = entry.title:lower()
    local id = entry.id:lower()
    if query == "" or id:find(query, 1, true) or title:find(query, 1, true) or key:lower():find(query, 1, true) then
      local item = { word = key .. "|" .. entry.title .. "]]", abbr = entry.title, menu = key, entry = entry }
      if id:sub(1, #query) == query or title:sub(1, #query) == query then
        table.insert(first, item)
      else
        table.insert(rest, item)
      end
    end
  end
  return vim.list_extend(first, rest)
end

--- Where the link being typed starts, after its [[, in the text before the cursor.
function M.link_start(before)
  local start
  local from = 1
  while true do
    local found = before:find("[[", from, true)
    if not found then
      break
    end
    start = found
    from = found + 2
  end
  if not start or before:sub(start):find("]]", 1, true) then
    return nil
  end
  return start + 2
end

--- Completion of links for 'omnifunc': after [[, the folder's entries.
function M.omnifunc(findstart, base)
  local before = vim.api.nvim_get_current_line():sub(1, vim.api.nvim_win_get_cursor(0)[2])
  if findstart == 1 then
    local start = M.link_start(before)
    -- -3: no completion here, quietly.
    return start and (start - 1) or -3
  end
  local place = brain.place(0)
  if not place then
    return {}
  end
  return vim.tbl_map(function(item)
    return { word = item.word, abbr = item.abbr, menu = item.menu }
  end, M.candidates(place.folder, base))
end

--- Links in a buffer of a folder: completion, and gf on a link.
function M.attach(buffer)
  vim.bo[buffer].omnifunc = "v:lua.require'rizom-brain.links'.omnifunc"
  vim.keymap.set("n", "gf", M.follow, { buffer = buffer, desc = "Follow the brain link here" })
end

return M
