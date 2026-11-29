-- The plugin's tests, run with:
--   nvim --headless --noplugin -u NONE -l test/run.lua
-- against a stand-in for `brain vault --json` (test/fake-brain.lua).

local here = vim.fs.dirname(vim.fs.normalize(vim.fn.fnamemodify(arg[0], ":p")))
local root = vim.fs.dirname(here)
vim.opt.runtimepath:prepend(root)
vim.cmd("runtime plugin/rizom-brain.lua")

local failures = 0
local function test(name, body)
  local ok, err = pcall(body)
  if ok then
    print("ok   " .. name)
  else
    failures = failures + 1
    print("FAIL " .. name .. "\n     " .. tostring(err))
  end
end

local function wait_for(what, condition)
  if not vim.wait(5000, condition, 20) then
    error("waited in vain for " .. what, 2)
  end
end

local function received(folder)
  local file = io.open(folder .. "/.rizom-brain/received")
  if not file then
    return {}
  end
  local lines = {}
  for line in file:lines() do
    table.insert(lines, vim.json.decode(line))
  end
  file:close()
  return lines
end

local function has(lines, wanted)
  for _, line in ipairs(lines) do
    if vim.deep_equal(line, wanted) then
      return true
    end
  end
  return false
end

local folder = vim.fn.tempname()
vim.fn.mkdir(folder, "p")
local file = assert(io.open(folder .. "/tea.md", "w"))
file:write("# Tea\n")
file:close()

-- Questions are answered yes, and kept to be looked at.
local asked = {}
vim.ui.select = function(items, options, on_choice)
  table.insert(asked, options.prompt)
  on_choice(items[1])
end

local brain = require("rizom-brain")
brain.setup({
  folder = folder,
  cmd = { vim.v.progpath, "--headless", "--noplugin", "-u", "NONE", "-l", here .. "/fake-brain.lua" },
})

test("is not started before a file in the folder is opened", function()
  assert(brain.state() == "off", "state was " .. brain.state())
  assert(brain.status() == "", "status was " .. brain.status())
end)

test("starts when a file in the folder is opened, and asks the first sync with its plan", function()
  vim.cmd("edit " .. folder .. "/tea.md")
  wait_for("the question", function()
    return #asked > 0
  end)
  assert(asked[1]:find("Make the first sync?", 1, true), asked[1])
  assert(asked[1]:find("download 1", 1, true), asked[1])
  wait_for("the answer to reach brain", function()
    return has(received(folder), { type = "answer", id = 1, yes = true })
  end)
end)

test("reloads a file the brain changed, and shows it is in step", function()
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  wait_for("the reload", function()
    return vim.api.nvim_buf_get_lines(0, 0, -1, false)[3] == "From the brain."
  end)
  assert(brain.status() == "Brain: in step", brain.status())
end)

test("tells brain of unsaved changes, and of a save", function()
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "", "Three minutes." })
  wait_for("the unsaved file", function()
    return has(received(folder), { type = "unsaved", paths = { "tea.md" } })
  end)
  vim.cmd("write")
  wait_for("the save", function()
    return has(received(folder), { type = "saved", path = "tea.md" })
  end)
  wait_for("nothing unsaved", function()
    return has(received(folder), { type = "unsaved", paths = {} })
  end)
end)

test("does not tell of files outside the folder", function()
  local outside = vim.fn.tempname() .. ".md"
  vim.cmd("edit " .. outside)
  vim.cmd("write")
  vim.wait(200)
  for _, line in ipairs(received(folder)) do
    assert(line.path ~= outside, "told of " .. outside)
  end
end)

-- Notices kept to be looked at.
local notices = {}
local notify = vim.notify
vim.notify = function(text, level, options)
  table.insert(notices, text)
  return notify(text, level, options)
end

--- Have the stand-in play this at its next sync.
local function next_sync(plan)
  local out = assert(io.open(folder .. "/.rizom-brain/next.json", "w"))
  out:write(vim.json.encode(plan))
  out:close()
  brain.sync()
end

local function told(text)
  for _, notice in ipairs(notices) do
    if notice:find(text, 1, true) then
      return true
    end
  end
  return false
end

test("tells of a conflict the sync made", function()
  next_sync({
    report = { notices = { { kind = "conflict", path = "tea.md", copy = "Conflicts/tea 1.md", inInbox = true } } },
  })
  wait_for("the conflict told", function()
    return told("tea.md changed in both places")
  end)
end)

test("takes a buffer along when the brain moves its file", function()
  vim.cmd("edit " .. folder .. "/tea.md")
  next_sync({
    renames = { { from = "tea.md", to = "green-tea.md" } },
    report = { moved = { { from = "tea.md", to = "green-tea.md" } } },
  })
  wait_for("the buffer renamed", function()
    return vim.api.nvim_buf_get_name(0):sub(-12) == "green-tea.md"
  end)
  assert(vim.api.nvim_buf_get_lines(0, 0, 1, false)[1] == "# Tea", "the buffer lost its text")
end)

test("reads again only the buffer of the very file the brain changed", function()
  local bak = assert(io.open(folder .. "/coffee.md.bak", "w"))
  bak:write("old\n")
  bak:close()
  vim.cmd("edit " .. folder .. "/coffee.md.bak")
  vim.api.nvim_buf_set_lines(0, 0, -1, false, { "edited here" })
  next_sync({ writes = { ["coffee.md"] = "# Coffee\n" }, report = { downloaded = { "coffee.md" } } })
  vim.wait(500)
  assert(vim.api.nvim_buf_get_lines(0, 0, 1, false)[1] == "edited here", "the .bak buffer was touched")
  assert(not told("coffee.md changed in the brain"), "told of the wrong buffer")
  vim.cmd("set nomodified")
end)

test("tells of a move to a name a buffer has already, and handles the rest of the report", function()
  for _, name in ipairs({ "pot.md", "kettle.md", "cup.md" }) do
    local made = assert(io.open(folder .. "/" .. name, "w"))
    made:write("# " .. name .. "\n")
    made:close()
  end
  -- Left open in a hidden buffer: a buffer of the move's name is there.
  vim.cmd("edit " .. folder .. "/kettle.md")
  vim.cmd("edit " .. folder .. "/cup.md")
  vim.cmd("edit " .. folder .. "/pot.md")
  next_sync({
    writes = { ["cup.md"] = "# Cup, from the brain\n" },
    report = { moved = { { from = "pot.md", to = "kettle.md" } }, downloaded = { "cup.md" } },
  })
  wait_for("the move told", function()
    return told("pot.md is now kettle.md in the brain.")
  end)
  wait_for("cup.md read again", function()
    return vim.fn.getbufline(folder .. "/cup.md", 1)[1] == "# Cup, from the brain"
  end)
end)

test("counts the conflicts waiting, and opens one beside the brain's version", function()
  vim.fn.mkdir(folder .. "/Conflicts", "p")
  local brains = assert(io.open(folder .. "/mug.md", "w"))
  brains:write("# Mug, the brain's\n")
  brains:close()
  local mine = assert(io.open(folder .. "/Conflicts/mug 2026.md", "w"))
  mine:write("# Mug, mine\n")
  mine:close()
  local listed = assert(io.open(folder .. "/.rizom-brain/conflicts.json", "w"))
  listed:write(vim.json.encode({ { path = "mug.md", copy = "Conflicts/mug 2026.md", flavor = "text" } }))
  listed:close()
  vim.cmd("only")

  vim.cmd("Brain conflicts")
  wait_for("the diff", function()
    return #vim.api.nvim_list_wins() == 2 and vim.wo.diff
  end)
  assert(brain.status():find("1 conflict", 1, true), brain.status())
  local names = {}
  for _, window in ipairs(vim.api.nvim_list_wins()) do
    table.insert(names, vim.fn.fnamemodify(vim.api.nvim_buf_get_name(vim.api.nvim_win_get_buf(window)), ":t"))
  end
  table.sort(names)
  assert(vim.deep_equal(names, { "mug 2026.md", "mug.md" }), vim.inspect(names))
end)

test("keeps your version of a conflict, and closes its copy", function()
  vim.cmd("Brain keep mine")
  wait_for("the copy closed", function()
    return #vim.api.nvim_list_wins() == 1
  end)
  wait_for("the file read again", function()
    return vim.fn.getbufline(folder .. "/mug.md", 1)[1] == "# Mug, mine"
  end)
  assert(not vim.wo.diff, "the diff is still on")
  wait_for("no conflict counted", function()
    return not brain.status():find("conflict", 1, true)
  end)
end)

test("stops when asked, and says so", function()
  brain.stop()
  wait_for("stopped", function()
    return brain.state() == "stopped"
  end)
  assert(brain.status() == "Brain: stopped", brain.status())
  assert(has(received(folder), { type = "stop" }), "no stop was sent")
end)

local function restart(setup_folder)
  brain.stop()
  vim.cmd("silent! %bwipeout!")
  asked = {}
  brain.setup({
    folder = setup_folder,
    cmd = { vim.v.progpath, "--headless", "--noplugin", "-u", "NONE", "-l", here .. "/fake-brain.lua" },
  })
end

test("tells of unsaved changes in a folder reached through a link", function()
  local real = vim.fn.tempname()
  vim.fn.mkdir(real, "p")
  local note = assert(io.open(real .. "/linked.md", "w"))
  note:write("# Linked\n")
  note:close()
  local link = vim.fn.tempname()
  assert(vim.uv.fs_symlink(real, link))
  restart(link)
  vim.cmd("edit " .. link .. "/linked.md")
  wait_for("the question", function()
    return #asked > 0
  end)
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "more" })
  wait_for("the unsaved file", function()
    return has(received(real), { type = "unsaved", paths = { "linked.md" } })
  end)
  vim.cmd("set nomodified")
  brain.stop()
end)

test("starts on its own in a folder whose name holds , [ and {", function()
  local odd = vim.fn.tempname() .. "/notes, [drafts] {x}"
  vim.fn.mkdir(odd, "p")
  restart(odd)
  vim.cmd("edit " .. vim.fn.fnameescape(odd .. "/a.md"))
  wait_for("the question", function()
    return #asked > 0
  end)
  brain.stop()
end)

vim.fn.delete(folder, "rf")
if failures > 0 then
  print(failures .. " failed")
  os.exit(1)
end
print("all passed")
os.exit(0)
