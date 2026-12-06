-- A new entry of a type, made from the brain's template for it: the title
-- and date filled in, at the place the brain keeps entries of that type (a
-- note at the top of the folder, any other entry in its type's folder).

local brain = require("rizom-brain")

local M = {}

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

--- A title as an id: lowercase letters, digits and dashes.
function M.slug_of(title)
  local slug = title:lower():gsub("[^%w]+", "-"):gsub("^-+", ""):gsub("-+$", "")
  return slug
end

--- The file a new entry takes: its slug, or the next free name after it.
local function free_file(folder, entity_type, slug)
  local directory = entity_type == "note" and folder or (folder .. "/" .. entity_type)
  local function taken(name)
    return vim.uv.fs_stat(directory .. "/" .. name .. ".md") or vim.uv.fs_stat(directory .. "/" .. name .. ".yaml")
  end
  local name = slug
  local number = 1
  while taken(name) do
    number = number + 1
    name = slug .. "-" .. number
  end
  return directory, directory .. "/" .. name .. ".md"
end

--- Make the entry once the type and title are known.
local function make(vault, entity_type, title)
  local slug = M.slug_of(title)
  if slug == "" then
    notify("A new " .. entity_type .. " needs a title with letters or digits.", vim.log.levels.WARN)
    return
  end
  brain.template({ entityType = entity_type, title = title }, function(content, why)
    if not content then
      notify(why, vim.log.levels.WARN)
      return
    end
    local directory, file = free_file(vault.folder, entity_type, slug)
    vim.fn.mkdir(directory, "p")
    local handle, err = io.open(file, "w")
    if not handle then
      notify("The entry could not be made: " .. tostring(err), vim.log.levels.ERROR)
      return
    end
    handle:write(content)
    handle:close()
    local links = package.loaded["rizom-brain.links"]
    if links then
      links.invalidate(vault.folder)
    end
    brain.saved(vault.folder, file:sub(#vault.folder + 2))
    vim.cmd("edit " .. vim.fn.fnameescape(file))
    -- Where the writing goes: below the frontmatter.
    vim.cmd("normal! G")
  end, vault.folder)
end

local function ask_title(vault, entity_type)
  vim.ui.input({ prompt = "Title of the new " .. entity_type .. ": " }, function(title)
    if title and vim.trim(title) ~= "" then
      make(vault, entity_type, vim.trim(title))
    end
  end)
end

--- Make a new entry of a type in the folder here; without a type, pick one
--- of the types the brain keeps more than one of.
function M.create(entity_type)
  brain.pick(function(vault)
    if entity_type and entity_type ~= "" then
      ask_title(vault, entity_type)
      return
    end
    brain.shapes(function(types, why)
      if not types then
        notify(why, vim.log.levels.WARN)
        return
      end
      vim.ui.select(types, { prompt = "New entry of which type?" }, function(picked)
        if picked then
          ask_title(vault, picked)
        end
      end)
    end, vault.folder)
  end)
end

return M
