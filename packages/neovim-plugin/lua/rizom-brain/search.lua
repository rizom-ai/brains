-- Searching the brain from Neovim: by meaning where it keeps an index, else
-- by words. The entries the folder holds go to the quickfix list with where
-- they matched; the rest are counted. Across brains, what the brains it is
-- connected with found follows, each marked with its brain, and opens its
-- page in the browser.

local brain = require("rizom-brain")

local M = {}

local function notify(text, level)
  vim.notify(text, level or vim.log.levels.INFO, { title = "Brain" })
end

--- How another brain's entry is shown: "@yeehaa.io  Tea Ceremonies".
function M.other_label(entry)
  return "@" .. entry.brain .. "  " .. entry.title
end

--- Open another brain's entry: its page in the browser, or say it has none.
function M.open_other(entry)
  if entry.url then
    vim.ui.open(entry.url)
    return
  end
  notify(entry.title .. " on @" .. entry.brain .. " has no page to open.")
end

--- Name the brains that did not answer in time and those past their limits.
local function tell_unanswered(answer)
  local said = {}
  if #answer.not_answering > 0 then
    table.insert(said, "Not answering: " .. table.concat(answer.not_answering, ", ") .. ".")
  end
  if #answer.busy > 0 then
    table.insert(said, "Busy, ask again later: " .. table.concat(answer.busy, ", ") .. ".")
  end
  if #said > 0 then
    notify(table.concat(said, " "), vim.log.levels.WARN)
  end
end

--- Search the brain of the folder here; without a query, it is asked for.
--- `show` gets the answer (entries, and across brains others, not_answering
--- and busy), the folder's name and what was typed. With `opts.across`, the
--- brains it is connected with are searched too.
function M.search(query, show, opts)
  local across = opts and opts.across
  brain.pick(function(vault)
    local function run(typed)
      brain.search(typed, function(answer, why)
        if not answer then
          notify(why, vim.log.levels.WARN)
          return
        end
        if across then
          tell_unanswered(answer)
        end
        show(answer, vault, typed)
      end, vault.folder, { across = across })
    end
    if query and vim.trim(query) ~= "" then
      run(vim.trim(query))
      return
    end
    local prompt = across and ("Search " .. vault.name .. " and connected brains: ") or ("Search " .. vault.name .. ": ")
    vim.ui.input({ prompt = prompt }, function(typed)
      if typed and vim.trim(typed) ~= "" then
        run(vim.trim(typed))
      end
    end)
  end)
end

local function one_line(text)
  return vim.trim((text or ""):gsub("%s+", " "))
end

--- Enter in the quickfix list: another brain's entry opens its page; any
--- other entry is jumped to, as ever.
local function enter_quickfix()
  local index = vim.fn.line(".")
  local item = vim.fn.getqflist({ idx = index, items = 0 }).items[1]
  local other = item and item.user_data
  if type(other) == "table" and other.brain then
    M.open_other(other)
    return
  end
  vim.cmd(index .. "cc")
end

--- Search, into the quickfix list; with `across`, the brains this one is
--- connected with too, their entries after this brain's.
function M.quickfix(query, across)
  M.search(query, function(answer, _, typed)
    local items, elsewhere = {}, 0
    for _, entry in ipairs(answer.entries) do
      if entry.file then
        table.insert(items, { filename = entry.file, lnum = 1, text = entry.title .. ": " .. one_line(entry.excerpt) })
      else
        elsewhere = elsewhere + 1
      end
    end
    for _, entry in ipairs(answer.others or {}) do
      local excerpt = one_line(entry.excerpt)
      table.insert(items, {
        text = M.other_label(entry) .. (excerpt ~= "" and (": " .. excerpt) or ""),
        valid = 0,
        user_data = entry,
      })
    end
    local title = (across and "Brain search across brains: " or "Brain search: ") .. typed
    vim.fn.setqflist({}, " ", { title = title, items = items })
    if #items == 0 and elsewhere == 0 then
      notify((across and "Your brains found nothing for " or "Your brain found nothing for ") .. typed .. ".")
      return
    end
    if elsewhere > 0 then
      notify(elsewhere .. " more found " .. (elsewhere == 1 and "is" or "are") .. " not in this folder.")
    end
    if #items > 0 then
      vim.cmd("copen")
      if #(answer.others or {}) > 0 then
        vim.keymap.set("n", "<CR>", enter_quickfix, { buffer = true, desc = "Open the entry, or another brain's page" })
      end
    end
  end, { across = across })
end

return M
