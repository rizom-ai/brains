-- Neovim's side of the end-to-end test (test/e2e.test.ts): the plugin runs
-- the real `brain vault --json` against a served brain. It opens a note, says
-- yes to the first sync, waits for the brain's text, edits and saves,
-- comments on words of the note, adds what the brain suggests to the
-- comments, then quits, which stops brain. Exits 0 when all of that was seen.

local root = os.getenv("RB_ROOT")
local folder = os.getenv("RB_FOLDER")
vim.opt.runtimepath:prepend(root)
vim.cmd("runtime plugin/rizom-brain.lua")

local function fail(why)
  io.stderr:write(why .. "\n")
  os.exit(1)
end

vim.ui.select = function(items, _, on_choice)
  on_choice(vim.tbl_contains(items, "Yes") and "Yes" or items[1])
end

local brain = require("rizom-brain")
brain.setup({
  vaults = { { folder = folder, address = os.getenv("RB_ADDRESS") } },
  cmd = { "bun", os.getenv("RB_CLI") },
})

vim.cmd("edit " .. folder .. "/tea.md")
if
  not vim.wait(20000, function()
    return vim.api.nvim_buf_get_lines(0, 0, 1, false)[1] == "# Tea"
  end, 50)
then
  fail("the brain's tea.md never arrived; state " .. brain.state())
end
if not vim.wait(10000, function()
  return brain.state() == "in-step"
end, 50) then
  fail("never in step; state " .. brain.state())
end

vim.api.nvim_buf_set_lines(0, -1, -1, false, { "", "Written in Neovim." })
-- Held unsaved first, as while typing: told within a second.
vim.wait(1500)
vim.cmd("write")
-- Arrived in the brain sooner than the pause brain vault waits for typing
-- to end: only the plugin's word that the file was saved sends it up so soon.
if not vim.wait(2000, function()
  return vim.uv.fs_stat(os.getenv("RB_ARRIVED")) ~= nil
end, 20) then
  fail("the save never reached the brain within two seconds")
end

-- A comment on a word of the note: kept by the brain, then listed beside
-- the note with the word marked where brain vault found it.
vim.ui.input = function(_, on_confirm)
  on_confirm("Where else?")
end
vim.api.nvim_win_set_cursor(0, { 3, 11 })
vim.cmd("normal! ve\27")
vim.cmd("'<,'>Brain comment")
local note = vim.api.nvim_get_current_buf()
--- The passages shown in the note: a suggestion's is found, and not shown.
local function shown()
  return vim.tbl_filter(function(mark)
    return mark[4].hl_group == "RizomBrainComment"
  end, vim.api.nvim_buf_get_extmarks(note, vim.api.nvim_get_namespaces().rizom_brain_comments, 0, -1, { details = true }))
end
if
  not vim.wait(10000, function()
    local marks = shown()
    return #marks == 1 and marks[1][2] == 2 and marks[1][3] == 11 and marks[1][4].end_col == 17
  end, 50)
then
  fail("the comment on Neovim was never marked in the note")
end
local list = table.concat(vim.api.nvim_buf_get_lines(vim.fn.bufnr("brain://comments"), 0, -1, false), "\n")
if not (list:find("> Neovim", 1, true) and list:find("\n  Where else?", 1, true)) then
  fail("the comment was never listed: " .. list)
end

-- What the brain suggests from a conversation: listed above the threads, and
-- a thread like any other once it is added to the comments.
local from = list:find("## Suggested from conversations\n\n_From the conversation in Tea club_\n> Tea\nColleague", 1, true)
if not (from and from < list:find("> Neovim", 1, true)) then
  fail("the suggestion was never listed above the threads: " .. list)
end
local comments = vim.fn.bufnr("brain://comments")
vim.api.nvim_set_current_win(vim.fn.win_findbuf(comments)[1])
vim.api.nvim_win_set_cursor(0, { vim.fn.search("^> Tea$", "nw"), 0 })
vim.api.nvim_feedkeys("+", "x", false)
if
  not vim.wait(10000, function()
    local now = table.concat(vim.api.nvim_buf_get_lines(comments, 0, -1, false), "\n")
    return not now:find("Suggested from conversations", 1, true)
      and now:find("> Tea\nColleague", 1, true) ~= nil
      and #shown() == 2
  end, 50)
then
  fail("the suggestion was never added to the comments")
end

brain.stop()
if not vim.wait(5000, function()
  return brain.state() == "stopped"
end, 50) then
  fail("never stopped; state " .. brain.state())
end
os.exit(0)
