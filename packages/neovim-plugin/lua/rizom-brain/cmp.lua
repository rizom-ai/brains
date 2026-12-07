-- An nvim-cmp source for brain links: after [[ in a note of one of the
-- folders, the folder's entries by title; after [[@, the brains it may link
-- to, and then that brain's entries, asked of the brain once typing pauses.
-- Registered as "rizom_brain" when nvim-cmp is there; add
-- { name = "rizom_brain" } to cmp's sources.

local brain = require("rizom-brain")
local links = require("rizom-brain.links")

-- How long typing pauses before another brain's entries are asked for.
local PAUSE_MS = 300

local source = {}
source.__index = source

function source.new()
  return setmetatable({ asking = 0 }, source)
end

function source:is_available()
  return brain.place(0) ~= nil
end

function source:get_trigger_characters()
  return { "[", "@", "/" }
end

-- What is typed after [[ counts, spaces and all, so a title can be typed.
function source:get_keyword_pattern()
  return [=[\[\[\zs[^\]]*]=]
end

local function as_items(items)
  return vim.tbl_map(function(item)
    return {
      label = item.abbr,
      insertText = item.word,
      filterText = item.abbr .. " " .. item.menu,
      detail = item.menu,
    }
  end, items)
end

--- Another brain's brains or entries, asked once typing pauses: an answer
--- to what was typed before the pause is empty, and cmp asks again.
function source:complete_other(folder, typed, closed, callback)
  self.asking = self.asking + 1
  local mine = self.asking
  local function answer(items)
    -- What was typed after the brain is matched by the brain, not by cmp.
    local typed_items = vim.tbl_map(function(item)
      item.filterText = typed .. " " .. item.filterText
      return item
    end, as_items(items))
    callback({ items = typed_items, isIncomplete = true })
  end
  vim.defer_fn(function()
    if mine ~= self.asking then
      callback({ items = {}, isIncomplete = true })
      return
    end
    links.complete_other(folder, typed, closed, answer)
  end, PAUSE_MS)
end

function source:complete(params, callback)
  local before = params.context.cursor_before_line
  local start = links.link_start(before)
  local place = brain.place(0)
  if not start or not place then
    callback({ items = {}, isIncomplete = false })
    return
  end
  -- A ]] already after the cursor, as autopairs leaves it, is not doubled.
  local closed = (params.context.cursor_after_line or ""):sub(1, 2) == "]]"
  local typed = before:sub(start)
  if typed:sub(1, 1) == "@" then
    self:complete_other(place.folder, typed, closed, callback)
    return
  end
  -- The whole list: cmp filters it as more is typed.
  callback({ items = as_items(links.candidates(place.folder, "", closed)), isIncomplete = false })
end

return source
