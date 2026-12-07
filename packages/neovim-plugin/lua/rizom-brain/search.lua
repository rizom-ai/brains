-- Searching the brain from Neovim: by meaning where it keeps an index, else
-- by words. The entries the folder holds go to the quickfix list with where
-- they matched; the rest are counted.

local brain = require("rizom-brain")

local M = {}

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

--- Search the brain of the folder here; without a query, it is asked for.
--- `show` gets the entries found and the folder's name.
function M.search(query, show)
  brain.pick(function(vault)
    local function run(typed)
      brain.search(typed, function(answer, why)
        if not answer then
          notify(why, vim.log.levels.WARN)
          return
        end
        show(answer.entries, vault, typed)
      end, vault.folder)
    end
    if query and vim.trim(query) ~= "" then
      run(vim.trim(query))
      return
    end
    vim.ui.input({ prompt = "Search " .. vault.name .. ": " }, function(typed)
      if typed and vim.trim(typed) ~= "" then
        run(vim.trim(typed))
      end
    end)
  end)
end

--- Search, into the quickfix list.
function M.quickfix(query)
  M.search(query, function(entries, _, typed)
    local items, elsewhere = {}, 0
    for _, entry in ipairs(entries) do
      if entry.file then
        local excerpt = (entry.excerpt or ""):gsub("%s+", " ")
        table.insert(items, { filename = entry.file, lnum = 1, text = entry.title .. ": " .. vim.trim(excerpt) })
      else
        elsewhere = elsewhere + 1
      end
    end
    vim.fn.setqflist({}, " ", { title = "Brain search: " .. typed, items = items })
    if #items == 0 and elsewhere == 0 then
      notify("Your brain found nothing for " .. typed .. ".")
      return
    end
    if elsewhere > 0 then
      notify(elsewhere .. " more found " .. (elsewhere == 1 and "is" or "are") .. " not in this folder.")
    end
    if #items > 0 then
      vim.cmd("copen")
    end
  end)
end

return M
