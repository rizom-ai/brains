-- Rizom Brain's pickers for telescope.nvim, after
-- require("telescope").load_extension("rizom_brain"):
--   :Telescope rizom_brain brains   every brain; Enter opens its notes
--   :Telescope rizom_brain notes    the notes of every folder, by name
--   :Telescope rizom_brain grep     the notes of every folder, by what they say
--   :Telescope rizom_brain related  what your brain relates to the note here
--   :Telescope rizom_brain search   what your brain finds; across=true for
--                                   the brains it is connected with too

local telescope = require("telescope")
local pickers = require("telescope.pickers")
local finders = require("telescope.finders")
local conf = require("telescope.config").values
local actions = require("telescope.actions")
local action_state = require("telescope.actions.state")
local previewers = require("telescope.previewers")
local builtin = require("telescope.builtin")
local brain = require("rizom-brain")

local function folders()
  return vim.tbl_map(function(vault)
    return vault.folder
  end, brain.vaults())
end

--- A file's path as its folder's name and its path there: "team: tea.md".
local function shown_path(_, path)
  for _, vault in ipairs(brain.vaults()) do
    local prefix = vault.folder .. "/"
    if path:sub(1, #prefix) == prefix then
      return vault.name .. ": " .. path:sub(#prefix + 1)
    end
  end
  return path
end

local function none_set()
  if #brain.vaults() > 0 then
    return false
  end
  vim.notify("No folder is set: require('rizom-brain').setup({ vaults = { ... } })", vim.log.levels.WARN, { title = "Brain" })
  return true
end

--- The notes of every folder, picked by name.
local function notes(opts)
  if none_set() then
    return
  end
  builtin.find_files(vim.tbl_extend("force", {
    prompt_title = "Notes in your brains",
    search_dirs = folders(),
    path_display = shown_path,
  }, opts or {}))
end

--- The notes of every folder, picked by what they say.
local function grep(opts)
  if none_set() then
    return
  end
  builtin.live_grep(vim.tbl_extend("force", {
    prompt_title = "Search your brains",
    search_dirs = folders(),
    path_display = shown_path,
  }, opts or {}))
end

-- The keys of the brains picker, in insert and normal mode, and what each does
-- to the brain picked.
local brain_keys = {
  ["<C-g>"] = "start",
  ["<C-x>"] = "stop",
  ["<C-y>"] = "sync",
  ["<C-o>"] = "connect",
  ["<C-e>"] = "conflicts",
}

--- Every brain: Enter opens its notes; the keys above act on it.
local function brains(opts)
  opts = opts or {}
  if none_set() then
    return
  end
  pickers
    .new(opts, {
      prompt_title = "Brains (Enter: notes, C-g start, C-x stop, C-y sync, C-o connect, C-e conflicts)",
      finder = finders.new_table({
        results = brain.vaults(),
        entry_maker = function(vault)
          local status = vault.status:gsub("^Brain[^:]*: ", "")
          local display = string.format("%-16s %-28s %s", vault.name, vault.address or "", status)
          return {
            value = vault,
            display = display,
            ordinal = table.concat({ vault.name, vault.address or "", vault.folder }, " "),
          }
        end,
      }),
      sorter = conf.generic_sorter(opts),
      attach_mappings = function(prompt_bufnr, map)
        actions.select_default:replace(function()
          local picked = action_state.get_selected_entry()
          actions.close(prompt_bufnr)
          if picked then
            builtin.find_files({
              prompt_title = "Notes in " .. picked.value.name,
              cwd = picked.value.folder,
            })
          end
        end)
        for key, action in pairs(brain_keys) do
          local function act()
            local picked = action_state.get_selected_entry()
            actions.close(prompt_bufnr)
            if picked then
              brain.act(picked.value.folder, action)
            end
          end
          map("i", key, act)
          map("n", key, act)
        end
        return true
      end,
    })
    :find()
end

--- What your brain relates to the note here, nearest first: Enter opens an
--- entry the folder holds.
local function related(opts)
  opts = opts or {}
  brain.related(function(answer, why)
    if not answer then
      vim.notify(why, vim.log.levels.WARN, { title = "Brain" })
      return
    end
    if #answer.entries == 0 then
      vim.notify("Your brain relates nothing to this note yet.", vim.log.levels.INFO, { title = "Brain" })
      return
    end
    pickers
      .new(opts, {
        prompt_title = "Related in " .. answer.vault.name,
        finder = finders.new_table({
          results = answer.entries,
          entry_maker = function(entry)
            local where = entry.file and "" or "  (not in this folder)"
            return {
              value = entry,
              display = entry.title .. "  · " .. entry.entityType .. where,
              ordinal = entry.title .. " " .. entry.entityType,
              path = entry.file,
            }
          end,
        }),
        sorter = conf.generic_sorter(opts),
        -- The file when the folder holds it; otherwise where the entry is,
        -- since there is no file to show.
        previewer = previewers.new_buffer_previewer({
          title = "Note",
          define_preview = function(self, entry)
            local related_entry = entry.value
            if related_entry.file then
              conf.buffer_previewer_maker(related_entry.file, self.state.bufnr, { bufname = self.state.bufname })
              return
            end
            vim.api.nvim_buf_set_lines(self.state.bufnr, 0, -1, false, {
              related_entry.title,
              "",
              "A " .. related_entry.entityType .. " in your brain, not in this folder.",
            })
          end,
        }),
        attach_mappings = function(prompt_bufnr)
          actions.select_default:replace(function()
            local picked = action_state.get_selected_entry()
            actions.close(prompt_bufnr)
            if not picked then
              return
            end
            if not picked.value.file then
              vim.notify(
                picked.value.title .. " is in your brain, not in this folder.",
                vim.log.levels.INFO,
                { title = "Brain" }
              )
              return
            end
            vim.cmd("edit " .. vim.fn.fnameescape(picked.value.file))
          end)
          return true
        end,
      })
      :find()
  end)
end

--- What links to the note here: Enter opens the linking line.
local function backlinks(opts)
  opts = opts or {}
  local links = require("rizom-brain.links")
  local here = links.entry_here()
  if not here then
    vim.notify("Open an entry in one of the folders first.", vim.log.levels.WARN, { title = "Brain" })
    return
  end
  local found = links.backlinks(here.folder, here.file)
  if #found == 0 then
    vim.notify("Nothing in this folder links to " .. here.type .. "/" .. here.id .. ".", vim.log.levels.INFO, { title = "Brain" })
    return
  end
  pickers
    .new(opts, {
      prompt_title = "Links to " .. here.type .. "/" .. here.id,
      finder = finders.new_table({
        results = found,
        entry_maker = function(item)
          local shown = item.filename:sub(#here.folder + 2) .. ":" .. item.lnum
          return {
            value = item,
            display = shown .. "  " .. item.text,
            ordinal = shown .. " " .. item.text,
            filename = item.filename,
            lnum = item.lnum,
          }
        end,
      }),
      sorter = conf.generic_sorter(opts),
      previewer = conf.grep_previewer(opts),
    })
    :find()
end

--- Search the brain, by meaning where it keeps an index; pick from what it
--- finds. Enter opens an entry the folder holds. With `across`, the brains it
--- is connected with too: their entries follow, marked with their brain, and
--- Enter opens one's page in the browser.
local function search(opts)
  opts = opts or {}
  -- From the command line the option arrives as text.
  local across = opts.across == true or opts.across == "true"
  local searching = require("rizom-brain.search")
  searching.search(opts.query, function(answer, vault, typed)
    local entries = vim.list_extend(vim.list_extend({}, answer.entries), answer.others or {})
    if #entries == 0 then
      local who = across and "Your brains" or "Your brain"
      vim.notify(who .. " found nothing for " .. typed .. ".", vim.log.levels.INFO, { title = "Brain" })
      return
    end
    pickers
      .new(opts, {
        prompt_title = (across and "Found across brains from " or "Found in ") .. vault.name .. ": " .. typed,
        finder = finders.new_table({
          results = entries,
          entry_maker = function(entry)
            if entry.brain then
              return {
                value = entry,
                display = searching.other_label(entry) .. (entry.url and "" or "  (no page)"),
                ordinal = entry.brain .. " " .. entry.title .. " " .. (entry.excerpt or ""),
              }
            end
            local where = entry.file and "" or "  (not in this folder)"
            return {
              value = entry,
              display = entry.title .. "  · " .. entry.entityType .. where,
              ordinal = entry.title .. " " .. (entry.excerpt or ""),
              path = entry.file,
            }
          end,
        }),
        sorter = conf.generic_sorter(opts),
        previewer = previewers.new_buffer_previewer({
          title = "Found",
          define_preview = function(self, entry)
            if entry.value.file then
              conf.buffer_previewer_maker(entry.value.file, self.state.bufnr, { bufname = self.state.bufname })
              return
            end
            if entry.value.brain then
              vim.api.nvim_buf_set_lines(self.state.bufnr, 0, -1, false, {
                entry.value.title,
                "",
                "From @" .. entry.value.brain .. ": " .. entry.value.address,
                entry.value.url or "It has no page to open.",
                "",
                entry.value.excerpt or "",
              })
              return
            end
            vim.api.nvim_buf_set_lines(self.state.bufnr, 0, -1, false, {
              entry.value.title,
              "",
              "A " .. entry.value.entityType .. " in your brain, not in this folder.",
              "",
              entry.value.excerpt or "",
            })
          end,
        }),
        attach_mappings = function(prompt_bufnr)
          actions.select_default:replace(function()
            local picked = action_state.get_selected_entry()
            actions.close(prompt_bufnr)
            if picked and picked.value.brain then
              searching.open_other(picked.value)
            elseif picked and picked.value.file then
              vim.cmd("edit " .. vim.fn.fnameescape(picked.value.file))
            elseif picked then
              vim.notify(picked.value.title .. " is in your brain, not in this folder.", vim.log.levels.INFO, { title = "Brain" })
            end
          end)
          return true
        end,
      })
      :find()
  end, { across = across })
end

return telescope.register_extension({
  exports = {
    search = search,
    backlinks = backlinks,
    brains = brains,
    notes = notes,
    grep = grep,
    related = related,
    -- :Telescope rizom_brain, on its own, lists the brains.
    rizom_brain = brains,
  },
})
