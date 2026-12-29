-- Links between a brain's entries, read as the brain reads them
-- (shared/utils/src/wiki-link.ts): [[type/id#heading|words]], or [[id]] for
-- one the brain could not place. In the folder an entry is placed as the
-- brain places it (shared/entity-placement): a note at the top, any other
-- entry in its type's folder, a nested path an id of segments joined by
-- colons, a contained type in its container's folder. Only a link to
-- another brain's entry, [[@yeehaa.io/post/x|words]], asks the brain: for
-- the brains and their entries as it is typed, and for its page when followed.

local brain = require("rizom-brain")

local M = {}

-- Folders in a brain's folder that hold no entries.
local NOT_ENTRIES = { Conflicts = true, _obsidian = true }
-- The files that are entries' text.
local EXTENSIONS = { ".md", ".yaml" }
-- How long the entries of a folder are taken as read, at most.
local FRESH_FOR_NS = 10 * 1e9

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

local function extension_of(name)
  for _, extension in ipairs(EXTENSIONS) do
    if name:sub(-#extension) == extension then
      return extension
    end
  end
  return nil
end

--- A YAML scalar as written: quotes taken off, their escapes read.
local function unquote(value)
  local single = value:match("^'(.*)'$")
  if single then
    return (single:gsub("''", "'"))
  end
  local double = value:match('^"(.*)"$')
  if double then
    return (double:gsub('\\(.)', "%1"))
  end
  return value
end

--- An entry's title: its frontmatter (or YAML) title, its first heading, or its id.
local function title_of(file, id)
  local handle = io.open(file)
  if not handle then
    return id
  end
  local lines = {}
  for line in handle:lines() do
    table.insert(lines, line)
    if #lines >= 40 then
      break
    end
  end
  handle:close()
  local yaml = file:sub(-5) == ".yaml"
  if yaml or lines[1] == "---" then
    for index = yaml and 1 or 2, #lines do
      if not yaml and lines[index] == "---" then
        break
      end
      local title = lines[index]:match("^title:%s*(.-)%s*$")
      if title and title ~= "" then
        return unquote(title)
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

--- The entry files below a folder, as paths relative to it.
local function entry_files(folder, relative, found)
  local directory = relative == "" and folder or (folder .. "/" .. relative)
  local names = {}
  for name, kind in vim.fs.dir(directory) do
    table.insert(names, { name = name, kind = kind })
  end
  table.sort(names, function(a, b)
    return a.name < b.name
  end)
  local present = {}
  for _, item in ipairs(names) do
    present[item.name] = true
  end
  for _, item in ipairs(names) do
    local name = item.name
    local path = relative == "" and name or (relative .. "/" .. name)
    if name:sub(1, 1) ~= "." then
      if item.kind == "directory" and not (relative == "" and NOT_ENTRIES[name]) then
        entry_files(folder, path, found)
      elseif item.kind == "file" then
        local extension = extension_of(name)
        local base = extension and name:sub(1, -#extension - 1)
        -- x.fr.md beside x.md is a language version of x, not an entry.
        local version = base and base:match("^(.+)%.[a-z][a-z][a-z]?%-?[%w%-]*$")
        if extension and not (version and present[version .. extension]) then
          table.insert(found, { path = path, base = base })
        end
      end
    end
  end
  return found
end

-- The entries read per folder, and when.
local cache = {}

--- Read the folder again next time: something in it changed.
function M.invalidate(folder)
  if folder then
    cache[folder] = nil
  else
    cache = {}
  end
end

--- The entries of a brain's folder: { type, id, title, file }, notes first.
--- The type of an entry in a container's folder is the container's; a
--- link names the contained type, which only the brain knows, and is found
--- by its id.
function M.entries(folder)
  local kept = cache[folder]
  if kept and vim.uv.hrtime() - kept.at < FRESH_FOR_NS then
    return kept.entries
  end
  local entries = {}
  for _, file in ipairs(entry_files(folder, "", {})) do
    local segments = vim.split(file.path, "/", { plain = true })
    segments[#segments] = file.base
    local entity_type = #segments == 1 and "note" or table.remove(segments, 1)
    local id = table.concat(segments, ":")
    local full = folder .. "/" .. file.path
    table.insert(entries, { type = entity_type, id = id, title = title_of(full, id), file = full })
  end
  table.sort(entries, function(a, b)
    if (a.type == "note") ~= (b.type == "note") then
      return a.type == "note"
    end
    return a.file < b.file
  end)
  cache[folder] = { at = vim.uv.hrtime(), entries = entries }
  return entries
end

--- What a link names, as the brain parses it: { type?, id, heading? }.
function M.parse(target)
  local path, heading = target:match("^([^#]*)#?(.*)$")
  path = vim.trim(path):gsub("%.[mM][dD]$", "")
  local slash = path:match("^.*()/")
  local parsed = slash and slash > 1 and { type = path:sub(1, slash - 1), id = path:sub(slash + 1) } or { id = path }
  if vim.trim(heading) ~= "" then
    parsed.heading = vim.trim(heading)
  end
  return parsed
end

--- The file a link's target leads to in the folder, or nil and why not.
function M.target(folder, target)
  local link = M.parse((target:match("^([^|]*)") or target))
  if link.id == "" then
    return nil, "names nothing"
  end
  local same_id = vim.tbl_filter(function(entry)
    return entry.id == link.id
  end, M.entries(folder))
  if link.type then
    for _, entry in ipairs(same_id) do
      if entry.type == link.type then
        return entry.file
      end
    end
    -- A contained type, in its container's folder: the one entry with that id.
    if #same_id == 1 and same_id[1].type ~= "note" then
      return same_id[1].file
    end
    return nil, "is not in this folder"
  end
  if #same_id == 1 then
    return same_id[1].file
  end
  if #same_id > 1 then
    return nil, "names entries of several types"
  end
  return nil, "is not in this folder"
end

--- The links on a line, as the brain finds them: [[target]] or
--- [[target|words]], not an ![[embed]], and nothing in inline code.
--- Each is { from, to, target, words } with 1-based columns.
function M.links_on(line)
  -- Inline code blanked out, keeping every column where it is.
  local plain = line:gsub("(`+)(.-)%1", function(ticks, inner)
    return string.rep(" ", #ticks * 2 + #inner)
  end)
  local found = {}
  local from = 1
  while true do
    local open = plain:find("[[", from, true)
    if not open then
      break
    end
    local target, words, close
    local t_from, t_to = plain:find("^[^%]|%[\n]+", open + 2)
    if t_from then
      target = plain:sub(t_from, t_to)
      if plain:sub(t_to + 1, t_to + 2) == "]]" then
        close = t_to + 2
      elseif plain:sub(t_to + 1, t_to + 1) == "|" then
        local w_from, w_to = plain:find("^[^%]%[\n]+", t_to + 2)
        if w_from and plain:sub(w_to + 1, w_to + 2) == "]]" then
          words = plain:sub(w_from, w_to)
          close = w_to + 2
        end
      end
    end
    if close and plain:sub(open - 1, open - 1) ~= "!" then
      table.insert(found, { from = open, to = close, target = vim.trim(target), words = words and vim.trim(words) })
      from = close + 1
    else
      from = open + 2
    end
  end
  return found
end

--- The link under the cursor, or nil.
local function link_at_cursor()
  local column = vim.api.nvim_win_get_cursor(0)[2] + 1
  for _, link in ipairs(M.links_on(vim.api.nvim_get_current_line())) do
    if column >= link.from and column <= link.to then
      return link
    end
  end
  return nil
end

--- The places in the folder whose links lead to a file: quickfix items.
--- A link counts when it resolves to that file, as gf would follow it.
function M.backlinks(folder, file)
  local found = {}
  local resolved = {}
  local function leads_here(target)
    local key = target:match("^([^#|]*)") or target
    if resolved[key] == nil then
      resolved[key] = M.target(folder, key) or false
    end
    return resolved[key] == file
  end
  for _, entry in ipairs(M.entries(folder)) do
    if entry.file ~= file and entry.file:sub(-3) == ".md" then
      local handle = io.open(entry.file)
      if handle then
        local number = 0
        local fence
        for line in handle:lines() do
          number = number + 1
          local marker = line:match("^(```+)") or line:match("^(~~~+)")
          if fence then
            if marker and marker:sub(1, 1) == fence:sub(1, 1) and #marker >= #fence then
              fence = nil
            end
          elseif marker then
            fence = marker
          else
            for _, link in ipairs(M.links_on(line)) do
              if leads_here(link.target) then
                table.insert(found, { filename = entry.file, lnum = number, col = link.from, text = vim.trim(line) })
                break
              end
            end
          end
        end
        handle:close()
      end
    end
  end
  return found
end

--- The entry the current buffer is: { folder, type, id, file }, or nil.
function M.entry_here()
  local place = brain.place(0)
  if not place then
    return nil
  end
  local file = place.folder .. "/" .. place.path
  for _, entry in ipairs(M.entries(place.folder)) do
    if entry.file == file then
      return { folder = place.folder, type = entry.type, id = entry.id, file = file }
    end
  end
  return nil
end

--- List what links to the entry here in the quickfix list.
function M.backlinks_here()
  local here = M.entry_here()
  if not here then
    notify("Open an entry in one of the folders first.", vim.log.levels.WARN)
    return
  end
  local found = M.backlinks(here.folder, here.file)
  vim.fn.setqflist({}, " ", { title = "Links to " .. here.type .. "/" .. here.id, items = found })
  if #found == 0 then
    notify("Nothing in this folder links to " .. here.type .. "/" .. here.id .. ".")
    return
  end
  vim.cmd("copen")
  vim.cmd("wincmd p")
end

--- A title as a link's words, as the brain writes them.
local function words_of(title)
  return vim.trim((title:gsub("|", " "):gsub("%]%]", " "):gsub("%[%[", " "):gsub("%s+", " ")))
end

--- A link to another brain's entry, named by its title:
--- [[@yeehaa.io/post/x|Title]].
function M.link_to(address, title)
  return "[[" .. address .. "|" .. words_of(title) .. "]]"
end

--- The entries matching what was typed after [[, as completion items:
--- { word, abbr, menu }. The closing ]] is added unless one follows already.
--- Matches at the start of an id or a title come first.
function M.candidates(folder, typed, closed)
  local query = typed:lower()
  local first, rest = {}, {}
  for _, entry in ipairs(M.entries(folder)) do
    local key = entry.type .. "/" .. entry.id
    local title = entry.title:lower()
    local id = entry.id:lower()
    if query == "" or id:find(query, 1, true) or title:find(query, 1, true) or key:lower():find(query, 1, true) then
      local item = {
        word = key .. "|" .. words_of(entry.title) .. (closed and "" or "]]"),
        abbr = entry.title,
        menu = key,
      }
      if id:sub(1, #query) == query or title:sub(1, #query) == query then
        table.insert(first, item)
      else
        table.insert(rest, item)
      end
    end
  end
  return vim.list_extend(first, rest)
end

-- Links to another brain's entry, [[@yeehaa.io/post/x|words]]: the brains
-- and their entries are asked of the brain, and such a link opens the
-- entry's page.

-- How many characters of a title are typed before another brain is searched.
local MIN_QUERY = 2
-- How long the brains a folder may link to are taken as read, at most.
local BRAINS_FRESH_NS = 60 * 1e9
-- How long omnifunc waits for the brain, at most: a brain asked is given 5 s.
local OMNI_WAIT_MS = 6000

--- What is typed after [[ when it names another brain: { brain } while the
--- brain is typed, { brain, query } after its slash; nil for any other link.
function M.other_typing(typed)
  local rest = typed:match("^@(.*)$")
  if not rest then
    return nil
  end
  local slash = rest:find("/", 1, true)
  if not slash then
    return { brain = rest:lower() }
  end
  return { brain = rest:sub(1, slash - 1):lower(), query = vim.trim(rest:sub(slash + 1)) }
end

--- The brains whose domain or name holds what was typed, as completion
--- items: { word = "@domain/", abbr = name, menu = "@domain" }.
function M.brain_candidates(brains, typed)
  local query = typed:lower()
  local items = {}
  for _, other in ipairs(brains) do
    if query == "" or other.domain:lower():find(query, 1, true) or other.name:lower():find(query, 1, true) then
      table.insert(items, { word = "@" .. other.domain .. "/", abbr = other.name, menu = "@" .. other.domain })
    end
  end
  return items
end

--- One brain's entries a search found, as completion items: { word =
--- "@domain/type/id|Title]]", abbr = title, menu = address }.
function M.entry_candidates(found, domain, closed)
  local items = {}
  for _, entry in ipairs(found) do
    if entry.brain == domain and entry.address then
      table.insert(items, {
        word = entry.address .. "|" .. words_of(entry.title) .. (closed and "" or "]]"),
        abbr = entry.title,
        menu = entry.address,
      })
    end
  end
  return items
end

-- The brains each folder may link to, and when they were read.
local brains_read = {}

--- Complete a link to another brain's entry from what was typed after [[:
--- callback(items), or callback({}, why) when the brain could not be asked.
--- The brains while the brain is typed; that brain's entries, searched for
--- what follows its slash, from two characters on.
function M.complete_other(folder, typed, closed, callback)
  local other = M.other_typing(typed)
  if not other then
    callback({})
    return
  end
  if not other.query then
    local kept = brains_read[folder]
    if kept and vim.uv.hrtime() - kept.at < BRAINS_FRESH_NS then
      callback(M.brain_candidates(kept.brains, other.brain))
      return
    end
    brain.brains(function(brains, why)
      if not brains then
        callback({}, why)
        return
      end
      brains_read[folder] = { at = vim.uv.hrtime(), brains = brains }
      callback(M.brain_candidates(brains, other.brain))
    end, folder)
    return
  end
  if #other.query < MIN_QUERY then
    callback({})
    return
  end
  brain.search(other.query, function(answer, why)
    if not answer then
      callback({}, why)
      return
    end
    callback(M.entry_candidates(answer.others or {}, other.brain, closed))
  end, folder, { brains = other.brain })
end

--- Another brain's entry as its text, in a buffer named by its address:
--- read, never edited, and never kept in the folder.
function M.show_text(address, text)
  local name = "brain://" .. address
  local buffer = vim.fn.bufnr(name)
  if buffer == -1 then
    buffer = vim.api.nvim_create_buf(true, true)
    vim.api.nvim_buf_set_name(buffer, name)
    vim.bo[buffer].bufhidden = "wipe"
  end
  vim.bo[buffer].readonly = false
  vim.bo[buffer].modifiable = true
  vim.api.nvim_buf_set_lines(buffer, 0, -1, false, vim.split(text:gsub("\n$", ""), "\n", { plain = true }))
  vim.bo[buffer].modifiable = false
  vim.bo[buffer].readonly = true
  vim.bo[buffer].filetype = "markdown"
  vim.api.nvim_set_current_buf(buffer)
end

--- Open another brain's entry, by its address: the copy the brain holds,
--- its page in the browser, or the text that brain shares with this one;
--- or say why it cannot be opened.
function M.open_other(address, folder)
  brain.resolve(address, function(found, why)
    if not found then
      notify(why, vim.log.levels.WARN)
      return
    end
    if found.text then
      M.show_text(address, found.text)
      return
    end
    if found.path then
      local copy = folder .. "/" .. found.path
      if vim.fn.filereadable(copy) == 1 then
        vim.cmd("edit " .. vim.fn.fnameescape(copy))
      else
        notify(found.title .. " is kept in your brain at " .. found.path .. ": it opens here once the folder is in step.")
      end
      return
    end
    if found.stale then
      notify(found.title .. ": its brain does not answer now; this is the page it last gave.")
    end
    vim.ui.open(found.url)
  end, folder)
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

--- Completion of links for 'omnifunc': after [[, the folder's entries;
--- after [[@, the brains it may link to, and then that brain's entries.
function M.omnifunc(findstart, base)
  local line = vim.api.nvim_get_current_line()
  local column = vim.api.nvim_win_get_cursor(0)[2]
  local before = line:sub(1, column)
  if findstart == 1 then
    local start = M.link_start(before)
    -- -3: no completion here, quietly.
    return start and (start - 1) or -3
  end
  local place = brain.place(0)
  if not place then
    return {}
  end
  local closed = line:sub(column + 1, column + 2) == "]]"
  -- Another brain's: asked of the brain, waited for.
  if base:sub(1, 1) == "@" then
    local got, why
    M.complete_other(place.folder, base, closed, function(items, reason)
      got, why = items, reason
    end)
    vim.wait(OMNI_WAIT_MS, function()
      return got ~= nil
    end, 20)
    if why then
      notify(why, vim.log.levels.WARN)
    end
    return got or {}
  end
  return M.candidates(place.folder, base, closed)
end

--- Follow the link under the cursor to its entry's file. Off a link, gf is
--- what it was in this buffer: its own mapping, or Neovim's.
local function follow(own)
  local link = link_at_cursor()
  local place = brain.place(0)
  if link and place then
    -- Another brain's entry: its copy here, when this brain took one, else
    -- its page, as that brain gives it.
    if link.target:sub(1, 1) == "@" then
      local address = vim.trim(link.target:match("^([^#]*)"))
      local copy = place.folder .. "/" .. address .. ".md"
      if vim.fn.filereadable(copy) == 1 then
        vim.cmd("edit " .. vim.fn.fnameescape(copy))
        return
      end
      M.open_other(vim.trim(link.target:match("^([^#]*)")), place.folder)
      return
    end
    local file, why = M.target(place.folder, link.target)
    if file then
      vim.cmd("edit " .. vim.fn.fnameescape(file))
    else
      notify(link.target .. " " .. why .. ": it may be in another brain, or not saved here yet.", vim.log.levels.WARN)
    end
    return
  end
  if own and own.callback then
    own.callback()
    return
  end
  if own and own.rhs and own.rhs ~= "" then
    vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes(own.rhs, true, false, true), own.noremap == 1 and "n" or "m", false)
    return
  end
  local ok, err = pcall(vim.cmd, "normal! gf")
  if not ok then
    notify(tostring(err):gsub("^.-(E%d+:)", "%1"), vim.log.levels.WARN)
  end
end

--- Links in a buffer of a folder, once: completion where the buffer has no
--- omnifunc of its own, and gf on a link, keeping the buffer's own gf.
function M.attach(buffer)
  if vim.b[buffer].rizom_brain_links then
    return
  end
  vim.b[buffer].rizom_brain_links = true
  if vim.bo[buffer].omnifunc == "" then
    vim.bo[buffer].omnifunc = "v:lua.require'rizom-brain.links'.omnifunc"
  end
  local own = vim.api.nvim_buf_call(buffer, function()
    local mapping = vim.fn.maparg("gf", "n", false, true)
    return (mapping.buffer == 1) and mapping or nil
  end)
  vim.keymap.set("n", "gf", function()
    follow(own)
  end, { buffer = buffer, desc = "Follow the brain link here" })
end

return M
