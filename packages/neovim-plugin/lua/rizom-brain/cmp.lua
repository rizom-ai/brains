-- An nvim-cmp source for brain links: after [[ in a note of one of the
-- folders, the folder's entries by title. Registered as "rizom_brain" when
-- nvim-cmp is there; add { name = "rizom_brain" } to cmp's sources.

local brain = require("rizom-brain")
local links = require("rizom-brain.links")

local source = {}
source.__index = source

function source.new()
  return setmetatable({}, source)
end

function source:is_available()
  return brain.place(0) ~= nil
end

function source:get_trigger_characters()
  return { "[" }
end

-- What is typed after [[ counts, spaces and all, so a title can be typed.
function source:get_keyword_pattern()
  return [=[\[\[\zs[^\]]*]=]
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
  local items = vim.tbl_map(function(item)
    return {
      label = item.abbr,
      insertText = item.word,
      filterText = item.abbr .. " " .. item.menu,
      detail = item.menu,
    }
  end, links.candidates(place.folder, "", closed))
  -- The whole list: cmp filters it as more is typed.
  callback({ items = items, isIncomplete = false })
end

return source
