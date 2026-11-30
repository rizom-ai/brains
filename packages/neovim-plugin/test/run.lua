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

local fake = { vim.v.progpath, "--headless", "--noplugin", "-u", "NONE", "-l", here .. "/fake-brain.lua" }
local brain = require("rizom-brain")
brain.setup({ vaults = { { folder = folder } }, cmd = fake })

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
  -- With one folder, its status shows outside it too.
  assert(brain.status() == "Brain: in step", brain.status())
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

--- Set up conflicts for the stand-in: each its file (the brain's) and copy (yours).
local function conflicts_waiting(list)
  vim.fn.mkdir(folder .. "/Conflicts", "p")
  for _, conflict in ipairs(list) do
    for _, side in ipairs({ { conflict.path, conflict.brains }, { conflict.copy, conflict.mine } }) do
      local out = assert(io.open(folder .. "/" .. side[1], "w"))
      out:write(side[2])
      out:close()
    end
    conflict.brains, conflict.mine = nil, nil
  end
  local listed = assert(io.open(folder .. "/.rizom-brain/conflicts.json", "w"))
  listed:write(vim.json.encode(list))
  listed:close()
end

local function tab_names()
  local names = {}
  for _, window in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
    table.insert(names, vim.fn.fnamemodify(vim.api.nvim_buf_get_name(vim.api.nvim_win_get_buf(window)), ":t"))
  end
  return names
end

local function settles(copy)
  local found = {}
  for _, line in ipairs(received(folder)) do
    if line.type == "settle" and line.copy == copy then
      table.insert(found, line)
    end
  end
  return found
end

test("counts the conflicts waiting, and opens one in a tab of its own, yours on the left", function()
  conflicts_waiting({
    { path = "mug.md", copy = "Conflicts/mug 1.md", flavor = "text", seen = "abc", brains = "# Mug, the brain's\n", mine = "# Mug, mine\n" },
  })
  vim.o.splitright = true
  local tabs = #vim.api.nvim_list_tabpages()
  vim.cmd("Brain conflicts")
  wait_for("the diff", function()
    return #vim.api.nvim_list_tabpages() == tabs + 1 and vim.wo.diff
  end)
  assert(brain.status():find("1 conflict", 1, true), brain.status())
  -- Even with 'splitright': yours on the left, as the message says.
  assert(vim.deep_equal(tab_names(), { "mug 1.md", "mug.md" }), vim.inspect(tab_names()))
  vim.o.splitright = false
end)

test("keeps your version as you merged it, and closes the conflict's tab", function()
  local tabs = #vim.api.nvim_list_tabpages()
  -- In your version's window, a change merged in and not saved yet.
  vim.cmd("wincmd t")
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "Merged." })
  vim.cmd("Brain keep mine")
  wait_for("the tab closed", function()
    return #vim.api.nvim_list_tabpages() == tabs - 1
  end)
  wait_for("the file read again", function()
    return vim.fn.getbufline(folder .. "/mug.md", 2)[1] == "Merged."
  end)
  assert(settles("Conflicts/mug 1.md")[1].seen == "abc", "seen was not handed back")
  wait_for("no conflict counted", function()
    return not brain.status():find("conflict", 1, true)
  end)
end)

test("does not keep your version while the file holds unsaved changes", function()
  conflicts_waiting({
    { path = "jug.md", copy = "Conflicts/jug 1.md", flavor = "text", brains = "# Jug\n", mine = "# Jug, mine\n" },
  })
  brain.conflicts()
  wait_for("the diff", function()
    return vim.tbl_contains(tab_names(), "jug 1.md")
  end)
  vim.cmd("wincmd l")
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "Pushed over, not saved." })
  vim.cmd("Brain keep mine")
  vim.wait(300)
  assert(#settles("Conflicts/jug 1.md") == 0, "a settle was sent")
  assert(told("Save or undo your changes to jug.md first"), "not told why")
  vim.cmd("set nomodified")
  vim.cmd("Brain keep brain")
  wait_for("settled", function()
    return #settles("Conflicts/jug 1.md") == 1
  end)
end)

test("settles the conflict shown when two wait on one file", function()
  conflicts_waiting({
    { path = "pot.md", copy = "Conflicts/pot 1.md", flavor = "text", brains = "# Pot\n", mine = "# Pot, first\n" },
    { path = "pot.md", copy = "Conflicts/pot 2.md", flavor = "text", brains = "# Pot\n", mine = "# Pot, second\n" },
  })
  local picked = vim.ui.select
  vim.ui.select = function(items, options, on_choice)
    table.insert(asked, options.prompt)
    local labels = vim.tbl_map(options.format_item or tostring, items)
    assert(labels[1] ~= labels[2], "the two look the same: " .. vim.inspect(labels))
    on_choice(items[2])
  end
  brain.conflicts()
  wait_for("the diff", function()
    return vim.tbl_contains(tab_names(), "pot 2.md")
  end)
  vim.ui.select = picked
  -- From the file's window, not the copy's.
  vim.cmd("wincmd l")
  vim.cmd("Brain keep brain")
  wait_for("settled", function()
    return #settles("Conflicts/pot 2.md") == 1
  end)
  assert(#settles("Conflicts/pot 1.md") == 0, "settled the other one")
  wait_for("one conflict left", function()
    return brain.status():find("1 conflict", 1, true) ~= nil
  end)
  vim.cmd("only")
  vim.cmd("edit " .. folder .. "/pot.md")
  vim.cmd("Brain keep brain")
  wait_for("settled", function()
    return #settles("Conflicts/pot 1.md") == 1
  end)
end)

test("does not open a conflict that is not text, and keeps a version of it", function()
  vim.fn.mkdir(folder .. "/image", "p")
  conflicts_waiting({
    { path = "image/cup.png", copy = "Conflicts/image - cup 1.png", flavor = "file", brains = "PNG brain", mine = "PNG mine" },
  })
  local tabs = #vim.api.nvim_list_tabpages()
  brain.conflicts()
  wait_for("told where it is", function()
    return told("image/cup.png is not text")
  end)
  assert(#vim.api.nvim_list_tabpages() == tabs, "it was opened")
  vim.cmd("Brain keep mine")
  wait_for("settled", function()
    return #settles("Conflicts/image - cup 1.png") == 1
  end)
end)

test("stops when asked, and says so", function()
  brain.stop()
  wait_for("stopped", function()
    return brain.state() == "stopped"
  end)
  assert(brain.status():find("^Brain: stopped") ~= nil, brain.status())
  assert(has(received(folder), { type = "stop" }), "no stop was sent")
end)

test("connects by confirming in the browser, with :Brain connect", function()
  vim.cmd("Brain connect")
  wait_for("told where to confirm", function()
    return told("Confirm in your brain, in the browser")
  end)
  brain.stop()
end)

--- Set up again with these vaults, or folders: what ran before is stopped.
local function restart(setup)
  brain.setup({})
  vim.cmd("silent! %bwipeout!")
  asked = {}
  notices = {}
  if type(setup) == "string" then
    setup = { { folder = setup } }
  end
  brain.setup({ vaults = setup, cmd = fake })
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

local function made_folder(name)
  local made = vim.fn.tempname() .. "/" .. name
  vim.fn.mkdir(made, "p")
  return made
end

local function sent(to, wanted)
  return has(received(to), wanted)
end

test("keeps two folders in step, each with a brain vault of its own", function()
  local home = made_folder("home")
  local work = made_folder("work")
  restart({ { folder = home }, { folder = work, name = "office" } })
  assert(brain.status() == "", "status was " .. brain.status())

  vim.cmd("edit " .. home .. "/a.md")
  wait_for("home's first sync answered", function()
    return sent(home, { type = "answer", id = 1, yes = true })
  end)
  vim.cmd("edit " .. work .. "/b.md")
  wait_for("work's first sync answered", function()
    return sent(work, { type = "answer", id = 1, yes = true })
  end)
  -- Each question says which folder asks.
  assert(asked[1]:find("^home: Make the first sync%?"), asked[1])
  assert(asked[2]:find("^office: Make the first sync%?"), asked[2])
  wait_for("work in step, by its name", function()
    return brain.status() == "Brain office: in step"
  end)

  -- A save goes to the brain vault of its folder only.
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "At work." })
  vim.cmd("write")
  wait_for("the save sent to work", function()
    return sent(work, { type = "saved", path = "b.md" })
  end)
  assert(not sent(home, { type = "saved", path = "b.md" }), "home was told of work's save")

  -- Commands act on the folder of the buffer they are given in.
  vim.cmd("Brain stop")
  wait_for("work stopped", function()
    return brain.state() == "stopped"
  end)
  vim.cmd("edit " .. home .. "/a.md")
  assert(brain.status() == "Brain home: in step", brain.status())
  assert(
    vim.deep_equal(brain.statuses(), { "Brain home: in step", "Brain office: stopped" }),
    vim.inspect(brain.statuses())
  )

  -- Outside both: no status, and a command asks which folder.
  vim.cmd("edit " .. vim.fn.tempname() .. ".md")
  assert(brain.status() == "", "status was " .. brain.status())
  local before = #asked
  vim.cmd("Brain sync")
  assert(asked[before + 1] == "Which folder?", tostring(asked[before + 1]))
  wait_for("the sync sent to the folder picked, home", function()
    return sent(home, { type = "sync" })
  end)
  assert(not sent(work, { type = "sync" }), "work was asked to sync")
end)

test("refuses a folder set twice, or inside another, also through a link", function()
  local outer = made_folder("outer")
  vim.fn.mkdir(outer .. "/inner", "p")
  local to_inner = vim.fn.tempname()
  assert(vim.uv.fs_symlink(outer .. "/inner", to_inner))
  local to_outer = vim.fn.tempname()
  assert(vim.uv.fs_symlink(outer, to_outer))
  restart({
    { folder = outer },
    { folder = outer .. "/inner" },
    { folder = outer .. "/" },
    { folder = to_inner },
    { folder = to_outer },
  })
  wait_for("every refusal told", function()
    return told(outer .. "/inner is not kept in step: it is inside " .. outer)
      and told(outer .. " is not kept in step: it is the same folder as " .. outer)
      and told(to_inner .. " is not kept in step: it is inside " .. outer)
      and told(to_outer .. " is not kept in step: it is the same folder as " .. outer)
  end)
  assert(#brain.statuses() == 1, vim.inspect(brain.statuses()))
end)

test("stops several folders within one wait, not one wait each", function()
  local one = made_folder("stubborn")
  local two = made_folder("stubborn")
  restart({ { folder = one }, { folder = two, name = "two" } })
  vim.cmd("edit " .. one .. "/a.md")
  vim.cmd("edit " .. two .. "/b.md")
  wait_for("both asked", function()
    return #asked == 2
  end)
  local began = vim.uv.hrtime()
  brain.setup({})
  local seconds = (vim.uv.hrtime() - began) / 1e9
  assert(seconds < 4.5, string.format("stopping took %.1fs", seconds))
end)

test("keeps the new run's state when connecting, not the old run's last words", function()
  local fresh = made_folder("fresh")
  restart(fresh)
  vim.cmd("edit " .. fresh .. "/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  brain.connect()
  -- The new run says nothing while it waits for the browser.
  vim.wait(1000)
  assert(brain.state() == "starting", "state was " .. brain.state())
  assert(not told("Brain: stopped"), "the old run's end was told")
  brain.stop()
end)

test("says how to set the folders when given a folder the way 0.1 took it", function()
  brain.setup({})
  notices = {}
  brain.setup({ folder = "~/brain", cmd = fake })
  wait_for("told the new way", function()
    return told("vaults = { { folder = ")
  end)
end)

vim.fn.delete(folder, "rf")
if failures > 0 then
  print(failures .. " failed")
  os.exit(1)
end
print("all passed")
os.exit(0)
