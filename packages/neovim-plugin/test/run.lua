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
  on_choice(vim.tbl_contains(items, "Yes") and "Yes" or items[1])
end

local fake = { vim.v.progpath, "--headless", "--noplugin", "-u", "NONE", "-l", here .. "/fake-brain.lua" }
local brain = require("rizom-brain")
brain.setup({ vaults = { { folder = folder } }, cmd = fake })

test("goes only by declared steps, which reach every state of a run", function()
  local run_state = require("rizom-brain.run_state")
  local reached = {}
  for _, state in ipairs(run_state.initial) do
    reached[state] = true
  end
  for name, step in pairs(run_state.steps) do
    reached[step.to] = true
    for _, from in ipairs(step.from) do
      assert(vim.tbl_contains(run_state.states, from), name .. " is taken from " .. from)
    end
  end
  assert(vim.tbl_count(reached) == #run_state.states, vim.inspect(reached))
  for _, state in ipairs(run_state.states) do
    assert(reached[state], state .. " is not reached")
  end

  local vault = { state = "off" }
  assert(not run_state.take(vault, "in-step") and vault.state == "off")
  assert(run_state.take(vault, "start") and vault.state == "starting")
  assert(run_state.take(vault, "in-step") and vault.state == "in-step")
  assert(not run_state.take(vault, "dancing") and vault.state == "in-step")
  assert(run_state.take(vault, "fail") and vault.state == "failed")
  -- The run's own words, heard after it ended.
  assert(not run_state.take(vault, "in-step") and vault.state == "failed")
  assert(not run_state.take(vault, "stopped") and vault.state == "failed")
end)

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
local levels = {}
local notify = vim.notify
vim.notify = function(text, level, options)
  levels[text] = level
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
  -- Settled, not only heard: the stand-in rewrites its list of conflicts
  -- after it hears, and a list set up meanwhile would be lost.
  wait_for("no conflict counted", function()
    return not brain.status():find("conflict", 1, true)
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
  -- Settled, not only heard: the stand-in rewrites its list of conflicts
  -- after it hears, and a list set up meanwhile would be lost.
  wait_for("no conflict counted", function()
    return not brain.status():find("conflict", 1, true)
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

-- What the brains picker and the related picker are built on.
local tea_home, tea_work

test("lists every folder with its brain and where its run is", function()
  tea_home = made_folder("home")
  tea_work = made_folder("work")
  restart({ { folder = tea_home, address = "home.example" }, { folder = tea_work, name = "office" } })
  vim.cmd("edit " .. tea_home .. "/tea.md")
  wait_for("home in step", function()
    return brain.state() == "in-step"
  end)
  local listed = brain.vaults()
  assert(#listed == 2, vim.inspect(listed))
  assert(listed[1].name == "home" and listed[1].folder == tea_home and listed[1].address == "home.example", vim.inspect(listed[1]))
  assert(listed[1].state == "in-step" and listed[1].status == "Brain home: in step", vim.inspect(listed[1]))
  assert(listed[2].name == "office" and listed[2].state == "off" and listed[2].status == "Brain office: not started", vim.inspect(listed[2]))
end)

test("acts on a folder named, wherever the cursor is", function()
  vim.cmd("edit " .. tea_home .. "/tea.md")
  brain.act(tea_work, "start")
  wait_for("work asked its first sync", function()
    return sent(tea_work, { type = "answer", id = 1, yes = true })
  end)
  brain.act(tea_work, "sync")
  wait_for("work told to sync", function()
    return sent(tea_work, { type = "sync" })
  end)
  assert(not sent(tea_home, { type = "sync" }), "home was told to sync")
  brain.act(vim.fn.tempname(), "sync")
  wait_for("told the folder is not set", function()
    return told("is not one of the folders set")
  end)
end)

test("asks the brain what it relates to the note here", function()
  vim.cmd("edit " .. tea_home .. "/tea.md")
  local answer
  brain.related(function(result, why)
    answer = { result = result, why = why }
  end)
  wait_for("the answer", function()
    return answer ~= nil
  end)
  assert(answer.result, tostring(answer.why))
  assert(answer.result.vault.name == "home", vim.inspect(answer.result.vault))
  local coffee, brewing = answer.result.entries[1], answer.result.entries[2]
  assert(coffee.title == "Coffee" and coffee.file == tea_home .. "/coffee.md", vim.inspect(coffee))
  -- An entry the folder does not hold has no file to open.
  assert(brewing.title == "On brewing" and brewing.file == nil, vim.inspect(brewing))
  assert(has(received(tea_home), { type = "related", id = 1, path = "tea.md", limit = 20 }), "not asked")
end)

test("says why the brain cannot relate anything here", function()
  local function why_for(file)
    vim.cmd("edit " .. file)
    local answer
    brain.related(function(result, why)
      answer = { result = result, why = why }
    end)
    wait_for("the answer for " .. file, function()
      return answer ~= nil
    end)
    assert(answer.result == nil, vim.inspect(answer.result))
    return answer.why
  end
  assert(why_for(tea_home .. "/new.md"):find("does not hold this note yet", 1, true))
  assert(why_for(vim.fn.tempname() .. ".md"):find("Open a note in one of the folders", 1, true))
  -- Stopped with its note open: opening one would start it again.
  vim.cmd("edit " .. tea_work .. "/b.md")
  brain.act(tea_work, "stop")
  wait_for("work stopped", function()
    return brain.vaults()[2].state == "stopped"
  end)
  local why
  brain.related(function(_, reason)
    why = reason
  end)
  assert(why and why:find(":Brain start", 1, true), tostring(why))
end)

test("says the brain command is too old when it refuses to be asked", function()
  local old = made_folder("old")
  restart(old)
  vim.cmd("edit " .. old .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local answer
  brain.related(function(result, why)
    answer = { result = result, why = why }
  end)
  wait_for("the answer", function()
    return answer ~= nil
  end)
  assert(answer.result == nil and answer.why:find("bun add -g @rizom/brain", 1, true), vim.inspect(answer))
  assert(not told("brain vault refused"), "the refusal was told as well")
  restart({ { folder = tea_home, address = "home.example" }, { folder = tea_work, name = "office" } })
end)

--- Telescope as far as the extension uses it: what it was handed is kept.
local shown_picker, found_files, grepped, previewed_file
local function stand_in_telescope()
  local modules = {
    telescope = {
      register_extension = function(extension)
        return extension
      end,
    },
    ["telescope.pickers"] = {
      new = function(_, spec)
        return {
          find = function()
            shown_picker = spec
          end,
        }
      end,
    },
    ["telescope.finders"] = {
      new_table = function(table_spec)
        return table_spec
      end,
    },
    ["telescope.config"] = {
      values = {
        generic_sorter = function()
          return "sorter"
        end,
        grep_previewer = function()
          return "grep previewer"
        end,
        buffer_previewer_maker = function(path, bufnr)
          previewed_file = { path = path, bufnr = bufnr }
        end,
      },
    },
    ["telescope.previewers"] = {
      new_buffer_previewer = function(spec)
        return spec
      end,
    },
    ["telescope.actions"] = {
      close = function() end,
      select_default = {
        replace = function() end,
      },
    },
    ["telescope.actions.state"] = {
      get_selected_entry = function() end,
    },
    ["telescope.builtin"] = {
      find_files = function(options)
        found_files = options
      end,
      live_grep = function(options)
        grepped = options
      end,
    },
  }
  for name, module in pairs(modules) do
    package.loaded[name] = nil
    package.preload[name] = function()
      return module
    end
  end
  package.loaded["telescope._extensions.rizom_brain"] = nil
  return require("telescope._extensions.rizom_brain").exports
end

test("offers Telescope pickers of brains, notes and what a note relates to", function()
  local pickers = stand_in_telescope()
  vim.cmd("edit " .. tea_home .. "/tea.md")
  wait_for("home in step", function()
    return brain.state() == "in-step"
  end)

  pickers.brains()
  local rows = vim.tbl_map(function(vault)
    return shown_picker.finder.entry_maker(vault)
  end, shown_picker.finder.results)
  assert(#rows == 2, vim.inspect(rows))
  assert(rows[1].display:find("home", 1, true) and rows[1].display:find("in step", 1, true), rows[1].display)
  assert(rows[2].display:find("office", 1, true), rows[2].display)

  pickers.notes()
  assert(vim.deep_equal(found_files.search_dirs, { tea_home, tea_work }), vim.inspect(found_files.search_dirs))
  assert(found_files.path_display({}, tea_work .. "/b.md") == "office: b.md", found_files.path_display({}, tea_work .. "/b.md"))

  pickers.grep()
  assert(vim.deep_equal(grepped.search_dirs, { tea_home, tea_work }), vim.inspect(grepped.search_dirs))

  shown_picker = nil
  pickers.related()
  wait_for("the related picker", function()
    return shown_picker ~= nil
  end)
  local related = vim.tbl_map(function(entry)
    return shown_picker.finder.entry_maker(entry)
  end, shown_picker.finder.results)
  assert(related[1].display:find("Coffee", 1, true) and related[1].path == tea_home .. "/coffee.md", vim.inspect(related[1]))
  assert(related[2].display:find("On brewing", 1, true) and related[2].path == nil, vim.inspect(related[2]))

  -- The preview: the file when the folder holds it, a line saying where it is when not.
  local preview = vim.api.nvim_create_buf(false, true)
  shown_picker.previewer.define_preview({ state = { bufnr = preview } }, related[1])
  assert(previewed_file and previewed_file.path == tea_home .. "/coffee.md", vim.inspect(previewed_file))
  shown_picker.previewer.define_preview({ state = { bufnr = preview } }, related[2])
  local lines = table.concat(vim.api.nvim_buf_get_lines(preview, 0, -1, false), "\n")
  assert(lines:find("not in this folder", 1, true), lines)
  brain.setup({})
end)

-- Asking the brain, in a chat of its own.
local asking

--- The lines of the chat window's buffer, as one text.
local function chat_text()
  for _, window in ipairs(vim.api.nvim_list_wins()) do
    local buffer = vim.api.nvim_win_get_buf(window)
    if vim.api.nvim_buf_get_name(buffer):find("brain://", 1, true) then
      return table.concat(vim.api.nvim_buf_get_lines(buffer, 0, -1, false), "\n"), window
    end
  end
  return ""
end

local function sent_of(type_name)
  return vim.tbl_filter(function(line)
    return line.type == type_name
  end, received(asking))
end

test("asks the brain about the open note, and shows its answer in a chat", function()
  asking = made_folder("asking")
  local tea = assert(io.open(asking .. "/tea.md", "w"))
  tea:write("# Tea\n")
  tea:close()
  restart(asking)
  vim.cmd("edit " .. asking .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.cmd("Brain ask What about tea?")
  wait_for("the answer in the chat", function()
    return chat_text():find("Three minutes.", 1, true) ~= nil
  end)
  local text = chat_text()
  assert(text:find("What about tea?", 1, true), text)
  assert(text:find("Tea", 1, true) and text:find("On brewing", 1, true), text)
  assert(text:find("Create a link to Tea?", 1, true), text)
  assert(vim.deep_equal(sent_of("question")[1], { type = "question", id = 1, question = "What about tea?", path = "tea.md" }), vim.inspect(sent_of("question")))
end)

test("goes on in the same conversation, about the same note, from the chat", function()
  local _, window = chat_text()
  vim.api.nvim_set_current_win(window)
  vim.cmd("Brain ask And for green tea?")
  wait_for("the second question sent", function()
    return #sent_of("question") == 2
  end)
  local second = sent_of("question")[2]
  assert(second.conversation == "ask-1" and second.path == "tea.md", vim.inspect(second))
  wait_for("its answer", function()
    return not chat_text():find("Asking", 1, true)
  end)
end)

test("opens a source the folder holds from the chat", function()
  local _, window = chat_text()
  vim.api.nvim_set_current_win(window)
  local lines = vim.api.nvim_buf_get_lines(0, 0, -1, false)
  for number, line in ipairs(lines) do
    if line:find("Tea", 1, true) and line:find("tea.md", 1, true) then
      vim.api.nvim_win_set_cursor(0, { number, 0 })
      break
    end
  end
  vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes("<CR>", true, false, true), "x", false)
  wait_for("tea.md opened", function()
    return vim.api.nvim_buf_get_name(0) == asking .. "/tea.md"
  end)
end)

test("approves a change the brain waits to make, and shows what came of it", function()
  vim.cmd("Brain approve")
  wait_for("the approval sent", function()
    return #sent_of("approval") == 1
  end)
  assert(
    vim.deep_equal(sent_of("approval")[1], { type = "approval", id = 3, conversation = "ask-1", approval = "a1", confirmed = true }),
    vim.inspect(sent_of("approval"))
  )
  wait_for("the outcome in the chat", function()
    return chat_text():find("Done: linked.", 1, true) ~= nil
  end)
  assert(chat_text():find("approved", 1, true), chat_text())
end)

test("declines by number, and says when nothing waits", function()
  -- Two answers so far each brought a change to approve; the first was approved.
  vim.cmd("Brain decline 2")
  wait_for("the decline sent", function()
    return #sent_of("approval") == 2
  end)
  assert(sent_of("approval")[2].confirmed == false, vim.inspect(sent_of("approval")[2]))
  wait_for("its answer", function()
    return not chat_text():find("Asking", 1, true)
  end)
  notices = {}
  vim.cmd("Brain approve")
  wait_for("told nothing waits", function()
    return told("No change waits for your yes")
  end)
end)

--- The window showing a file, in this tab.
local function window_of(path)
  for _, window in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
    if vim.api.nvim_buf_get_name(vim.api.nvim_win_get_buf(window)) == path then
      return window
    end
  end
  return nil
end

--- From the note to the chat, the cursor on the line that holds text.
local function chat_on(text)
  vim.api.nvim_set_current_win(assert(window_of(asking .. "/tea.md")))
  local _, window = chat_text()
  vim.api.nvim_set_current_win(window)
  for number, line in ipairs(vim.api.nvim_buf_get_lines(0, 0, -1, false)) do
    if line:find(text, 1, true) then
      vim.api.nvim_win_set_cursor(0, { number, 0 })
      return
    end
  end
  error("no line with " .. text)
end

test("shows another brain's source by its address, and opens it as gf opens a link to it", function()
  assert(chat_text():find("- Tea Ceremonies (@yeehaa.io/post/tea)", 1, true), chat_text())
  local open = vim.ui.open
  local opened = {}
  vim.ui.open = function(url)
    table.insert(opened, url)
  end
  chat_on("@yeehaa.io/post/tea")
  vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes("<CR>", true, false, true), "x", false)
  wait_for("the page opened", function()
    return #opened == 1
  end)
  vim.ui.open = open
  assert(opened[1] == "https://yeehaa.io/essays/tea", vim.inspect(opened))
  assert(#sent_of("resolve") == 1 and sent_of("resolve")[1].address == "@yeehaa.io/post/tea", vim.inspect(sent_of("resolve")))
end)

test("inserts another brain's source as a link in the note, with i", function()
  local tea = vim.fn.bufnr(asking .. "/tea.md")
  vim.api.nvim_buf_set_lines(tea, 0, -1, false, { "# Tea", "" })
  vim.api.nvim_win_set_cursor(assert(window_of(asking .. "/tea.md")), { 2, 0 })
  chat_on("@yeehaa.io/post/tea")
  vim.api.nvim_feedkeys("i", "x", false)
  assert(vim.api.nvim_buf_get_lines(tea, 1, 2, false)[1] == "[[@yeehaa.io/post/tea|Tea Ceremonies]]", vim.inspect(vim.api.nvim_buf_get_lines(tea, 0, -1, false)))
  assert(vim.api.nvim_get_current_buf() == tea, "the note is where the cursor went")
  -- A source of this brain's is not another brain's entry: nothing inserted.
  notices = {}
  chat_on("(tea.md)")
  vim.api.nvim_feedkeys("i", "x", false)
  assert(told("Only a source from another brain is inserted as a link"), vim.inspect(notices))
  vim.api.nvim_buf_set_lines(tea, 0, -1, false, { "# Tea" })
  vim.api.nvim_buf_call(tea, function()
    vim.cmd("set nomodified")
  end)
end)

test("starts a new conversation", function()
  vim.cmd("Brain new")
  assert(not chat_text():find("What about tea?", 1, true), chat_text())
  vim.cmd("edit " .. asking .. "/tea.md")
  vim.cmd("Brain ask Fresh start?")
  wait_for("the question sent", function()
    return #sent_of("question") == 3
  end)
  assert(sent_of("question")[3].conversation == nil, vim.inspect(sent_of("question")[3]))
  wait_for("its answer", function()
    return not chat_text():find("Asking", 1, true)
  end)
end)

test("waits for an answer before the next question, a decision, or a new conversation", function()
  vim.cmd("edit " .. asking .. "/tea.md")
  local before = #sent_of("question")
  notices = {}
  vim.cmd("Brain ask A slow one?")
  vim.cmd("Brain ask Another?")
  vim.cmd("Brain approve")
  vim.cmd("Brain new")
  wait_for("told to wait", function()
    return told("still answering")
  end)
  wait_for("the slow answer", function()
    return not chat_text():find("Asking", 1, true) and chat_text():find("Three minutes.", 1, true) ~= nil
  end)
  assert(#sent_of("question") == before + 1, vim.inspect(sent_of("question")))
  assert(chat_text():find("A slow one?", 1, true), chat_text())
  assert(not chat_text():find("Another?", 1, true), chat_text())
end)

test("shows the chat again after its buffer was deleted, with its keys", function()
  local _, window = chat_text()
  vim.api.nvim_set_current_win(window)
  vim.cmd("bdelete")
  vim.cmd("edit " .. asking .. "/tea.md")
  vim.cmd("Brain ask Still there?")
  wait_for("the answer", function()
    return chat_text():find("Still there?", 1, true) ~= nil and not chat_text():find("Asking", 1, true)
  end)
  local _, again = chat_text()
  local buffer = vim.api.nvim_win_get_buf(again)
  local maps = vim.api.nvim_buf_get_keymap(buffer, "n")
  local keys = vim.tbl_map(function(map)
    return map.lhs
  end, maps)
  assert(vim.tbl_contains(keys, "<CR>") and vim.tbl_contains(keys, "a"), vim.inspect(keys))
end)

test("shows the chat in this tab when it is open in another", function()
  vim.cmd("tabnew")
  vim.cmd("edit " .. asking .. "/tea.md")
  vim.cmd("Brain ask In this tab?")
  wait_for("a chat window in this tab", function()
    for _, window in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
      if vim.api.nvim_buf_get_name(vim.api.nvim_win_get_buf(window)):find("brain://", 1, true) then
        return true
      end
    end
    return false
  end)
  vim.cmd("tabonly")
end)

test("keeps a chat for each of two folders with the same name", function()
  local one = vim.fn.tempname() .. "/notes"
  local two = vim.fn.tempname() .. "/notes"
  vim.fn.mkdir(one, "p")
  vim.fn.mkdir(two, "p")
  restart({ { folder = one }, { folder = two } })
  for _, place in ipairs({ one, two }) do
    vim.cmd("edit " .. place .. "/a.md")
    wait_for("started", function()
      return brain.state() == "in-step"
    end)
    vim.cmd("Brain ask Here?")
  end
  wait_for("two chats answered", function()
    local answered = 0
    for _, buffer in ipairs(vim.api.nvim_list_bufs()) do
      if vim.api.nvim_buf_get_name(buffer):find("brain://", 1, true) then
        local text = table.concat(vim.api.nvim_buf_get_lines(buffer, 0, -1, false), "\n")
        if text:find("Three minutes.", 1, true) then
          answered = answered + 1
        end
      end
    end
    return answered == 2
  end)
end)

test("says why the brain cannot be asked", function()
  local old = made_folder("old")
  restart(old)
  vim.cmd("edit " .. old .. "/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.cmd("Brain ask Anyone?")
  wait_for("the reason in the chat", function()
    return chat_text():find("bun add -g @rizom/brain", 1, true) ~= nil
  end)
  brain.setup({})
end)

test("runs brain vault from the folder, not from where Neovim was started", function()
  -- Started elsewhere, as inside a project with its own @rizom/brain: the
  -- brain command there would be that project's, not the one installed.
  local elsewhere = vim.fn.tempname()
  vim.fn.mkdir(elsewhere, "p")
  local synced = made_folder("synced")
  vim.cmd("cd " .. elsewhere)
  restart(synced)
  vim.cmd("edit " .. synced .. "/a.md")
  wait_for("started", function()
    for _, line in ipairs(received(synced)) do
      if line.type == "started" then
        return true
      end
    end
    return false
  end)
  local started = vim.tbl_filter(function(line)
    return line.type == "started"
  end, received(synced))[1]
  assert(vim.uv.fs_realpath(started.cwd) == vim.uv.fs_realpath(synced), vim.inspect(started))
  brain.setup({})
end)

-- Capture: a thought or a selection becomes a note at the top of the folder.
local capture = require("rizom-brain.capture")

test("titles a captured text by its first line that says something", function()
  assert(capture.title_of("\n\n## A *thought* about [tea](https://t.example)\nmore") == "A thought about tea", capture.title_of("\n\n## A *thought* about [tea](https://t.example)\nmore"))
  assert(capture.title_of("- 1. > quoted list") == "quoted list", capture.title_of("- 1. > quoted list"))
  local long = string.rep("word ", 20)
  local title = capture.title_of(long)
  assert(#title <= 60 and title:sub(-4) == "word", title)
  assert(capture.title_of("   \n  ") == "", "a blank text has a title")
end)

test("knows a lone web address, and nothing else, as a link", function()
  assert(capture.link_of("  https://example.com/a?b=1 ") == "https://example.com/a?b=1")
  assert(capture.link_of("http://x.example") == "http://x.example")
  assert(capture.link_of("see https://example.com") == nil)
  assert(capture.link_of("ftp://example.com") == nil)
  assert(capture.link_of("example.com") == nil)
end)

test("names a captured note after its title, the next free name, safe for any drive", function()
  local taken = { ["Tea time.md"] = true, ["Tea time 2.md"] = true }
  local note = capture.note_of("text", "Tea time", function(path)
    return taken[path] == true
  end)
  assert(note.path == "Tea time 3.md", vim.inspect(note))
  assert(note.content == "text\n", vim.inspect(note))
  assert(capture.note_of("text", "a/b: c?", function()
    return false
  end).path == "a b c.md")
  assert(capture.note_of("  ", "Title", function()
    return false
  end) == nil)
  assert(capture.note_of("text", "...", function()
    return false
  end) == nil)
end)

test("cuts a title by characters, never inside one", function()
  local tea = "a" .. string.rep("茶", 70)
  local title = capture.title_of(tea)
  assert(vim.fn.strchars(title) == 60 and vim.fn.strcharpart(title, 59, 1) == "茶", title)
  local accented = "Één " .. string.rep("é", 40) .. " x"
  assert(capture.title_of(accented) == accented, capture.title_of(accented))
end)

test("knows a web address whatever the case of its scheme", function()
  assert(capture.link_of("HTTPS://Example.com/Tea") == "HTTPS://Example.com/Tea")
end)

local capturing

test("sends a thought to the brain as a note at the top of the folder", function()
  capturing = made_folder("capturing")
  restart(capturing)
  vim.cmd("edit " .. capturing .. "/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local input = vim.ui.input
  vim.ui.input = function(options, on_confirm)
    on_confirm(options.default)
  end
  notices = {}
  vim.cmd("Brain capture A thought about tea")
  vim.ui.input = input
  local file = capturing .. "/A thought about tea.md"
  wait_for("the note made", function()
    return vim.uv.fs_stat(file) ~= nil
  end)
  assert(table.concat(vim.fn.readfile(file), "\n") == "A thought about tea", table.concat(vim.fn.readfile(file), "\n"))
  wait_for("sent up at once", function()
    return has(received(capturing), { type = "saved", path = "A thought about tea.md" })
  end)
  wait_for("told", function()
    return told("Sent to your brain as A thought about tea.md")
  end)
end)

test("sends the selected lines, titled by their first", function()
  vim.cmd("edit " .. capturing .. "/a.md")
  vim.api.nvim_buf_set_lines(0, 0, -1, false, { "intro", "# Steeping", "Three minutes.", "outro" })
  local input = vim.ui.input
  vim.ui.input = function(options, on_confirm)
    on_confirm(options.default)
  end
  vim.cmd("2,3Brain capture")
  vim.ui.input = input
  local file = capturing .. "/Steeping.md"
  wait_for("the note made", function()
    return vim.uv.fs_stat(file) ~= nil
  end)
  assert(table.concat(vim.fn.readfile(file), "\n") == "# Steeping\nThree minutes.", table.concat(vim.fn.readfile(file), "\n"))
  vim.cmd("set nomodified")
end)

test("asks the brain to save a lone web address as a link", function()
  -- A question asked from a note first: the link is not about that note.
  vim.cmd("edit " .. capturing .. "/a.md")
  vim.cmd("Brain ask About a?")
  wait_for("its answer", function()
    return #vim.tbl_filter(function(line)
      return line.type == "reply" or line.type == "question"
    end, received(capturing)) > 0 and not chat_text():find("Asking", 1, true)
  end)
  vim.cmd("edit " .. capturing .. "/a.md")
  vim.cmd("Brain capture https://example.com/tea")
  wait_for("asked to save the link", function()
    for _, line in ipairs(received(capturing)) do
      if line.type == "question" and line.question == "Save this link: https://example.com/tea" then
        assert(line.path == nil, "the link was asked about " .. tostring(line.path))
        return true
      end
    end
    return false
  end)
  assert(vim.uv.fs_stat(capturing .. "/https example.com tea.md") == nil, "a note was made of it")
  brain.setup({})
end)

-- Publishing the entry a file is.
local publishing

local function sent_publish()
  return vim.tbl_filter(function(line)
    return line.type == "publish"
  end, received(publishing))
end

--- Answer the confirmation with this, and keep what it asked.
local function answering(choice)
  local asked_now = {}
  vim.ui.select = function(items, options, on_choice)
    table.insert(asked_now, options.prompt)
    on_choice(choice)
  end
  return asked_now
end

test("publishes the entry a file is, after a yes, and says where", function()
  publishing = made_folder("publishing")
  vim.fn.mkdir(publishing .. "/post", "p")
  for _, name in ipairs({ "post/brewing.md", "post/draft.md", "tea.md" }) do
    local file = assert(io.open(publishing .. "/" .. name, "w"))
    file:write("# " .. name .. "\n")
    file:close()
  end
  restart(publishing)
  local asked_now = answering("Yes")
  vim.cmd("edit " .. publishing .. "/post/brewing.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.cmd("Brain publish")
  wait_for("the publish sent", function()
    return #sent_publish() == 1
  end)
  assert(sent_publish()[1].path == "post/brewing.md", vim.inspect(sent_publish()))
  assert(vim.tbl_contains(asked_now, "Publish brewing? Your brain publishes it now, where entries of its kind are published."), vim.inspect(asked_now))
  wait_for("told where", function()
    return told("Published brewing. It is at https://brain.example/post/brewing.md")
  end)
end)

test("passes on the brain's reason for not publishing", function()
  answering("Yes")
  vim.cmd("edit " .. publishing .. "/post/draft.md")
  vim.cmd("Brain publish")
  wait_for("told why not", function()
    return told("Your brain did not publish draft: It has no cover image yet.")
  end)
end)

test("shows the brain's version when a publish lost to it, and counts the conflict", function()
  local clash = assert(io.open(publishing .. "/post/clash.md", "w"))
  clash:write("# Clash, mine\n")
  clash:close()
  answering("Yes")
  vim.cmd("edit " .. publishing .. "/post/clash.md")
  vim.cmd("Brain publish")
  wait_for("the buffer read again", function()
    return vim.api.nvim_buf_get_lines(0, 0, 1, false)[1] == "# Clash, the brain's"
  end)
  wait_for("the conflict counted", function()
    return brain.status():find("1 conflict", 1, true) ~= nil
  end)
  assert(told("was also changed in your brain"), "not told")
end)

test("publishes nothing on a no, from a note, or with unsaved changes", function()
  local before = #sent_publish()
  answering("No")
  vim.cmd("edit " .. publishing .. "/post/brewing.md")
  vim.cmd("Brain publish")
  vim.wait(300)
  assert(#sent_publish() == before, "published on a no")

  answering("Yes")
  notices = {}
  vim.cmd("edit " .. publishing .. "/tea.md")
  vim.cmd("Brain publish")
  wait_for("told only entries publish", function()
    return told("Only an entry in a type's folder, such as a post, a deck or a project, is published")
  end)

  vim.cmd("edit " .. publishing .. "/post/brewing.md")
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "more" })
  vim.cmd("Brain publish")
  wait_for("told to save first", function()
    return told("Save brewing first")
  end)
  vim.wait(300)
  assert(#sent_publish() == before, "published with unsaved changes")
  vim.cmd("set nomodified")
end)

test("says the brain command is too old to publish", function()
  local old = made_folder("old")
  vim.fn.mkdir(old .. "/post", "p")
  restart(old)
  answering("Yes")
  vim.cmd("edit " .. old .. "/post/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  notices = {}
  vim.cmd("Brain publish")
  wait_for("told to update", function()
    return told("bun add -g @rizom/brain")
  end)
  brain.setup({})
end)

-- Links between entries: [[type/id|words]], as the brain writes them.
local links = require("rizom-brain.links")
local linking

local function write(path, text)
  vim.fn.mkdir(vim.fs.dirname(path), "p")
  local file = assert(io.open(path, "w"))
  file:write(text)
  file:close()
end

test("knows the entries of a folder, each by type, id and title", function()
  linking = made_folder("linking")
  write(linking .. "/tea.md", "---\ntitle: Tea\n---\n# Tea\n")
  write(linking .. "/untitled-thought.md", "Just a thought.\n")
  write(linking .. "/post/brewing.md", "---\ntitle: On brewing\n---\nSteep it.\n")
  write(linking .. "/Conflicts/tea 1.md", "# Mine\n")
  write(linking .. "/.rizom-brain/state.json", "{}")
  write(linking .. "/links.md", "# Links\n\nSee [[post/brewing|On brewing]] and [[note/tea|Tea]].\nAlso [[tea]] and [[elsewhere-id]].\n")
  restart(linking)
  local entries = links.entries(linking)
  local by = {}
  for _, entry in ipairs(entries) do
    by[entry.type .. "/" .. entry.id] = entry
  end
  assert(by["note/tea"] and by["note/tea"].title == "Tea", vim.inspect(by["note/tea"]))
  assert(by["post/brewing"] and by["post/brewing"].title == "On brewing", vim.inspect(by["post/brewing"]))
  assert(by["note/untitled-thought"] and by["note/untitled-thought"].title == "untitled-thought", vim.inspect(by["note/untitled-thought"]))
  -- Conflict copies and hidden files are not entries.
  for key in pairs(by) do
    assert(not key:find("Conflicts", 1, true) and not key:find("rizom-brain", 1, true), key)
  end
end)

--- Put the cursor inside the text on the line that holds it.
local function cursor_on(text)
  for number, line in ipairs(vim.api.nvim_buf_get_lines(0, 0, -1, false)) do
    local at = line:find(text, 1, true)
    if at then
      vim.api.nvim_win_set_cursor(0, { number, at })
      return
    end
  end
  error("no " .. text)
end

test("follows a link to the entry's file, with gf", function()
  vim.cmd("edit " .. linking .. "/links.md")
  cursor_on("post/brewing")
  vim.cmd("normal gf")
  assert(vim.api.nvim_buf_get_name(0) == linking .. "/post/brewing.md", vim.api.nvim_buf_get_name(0))

  vim.cmd("edit " .. linking .. "/links.md")
  cursor_on("note/tea")
  vim.cmd("normal gf")
  assert(vim.api.nvim_buf_get_name(0) == linking .. "/tea.md", vim.api.nvim_buf_get_name(0))

  -- A short link to an entry the folder holds.
  vim.cmd("edit " .. linking .. "/links.md")
  cursor_on("[[tea]]")
  vim.cmd("normal ll")
  vim.cmd("normal gf")
  assert(vim.api.nvim_buf_get_name(0) == linking .. "/tea.md", vim.api.nvim_buf_get_name(0))
end)

test("says where a link goes that the folder does not hold", function()
  vim.cmd("edit " .. linking .. "/links.md")
  cursor_on("elsewhere-id")
  notices = {}
  vim.cmd("normal gf")
  assert(vim.api.nvim_buf_get_name(0) == linking .. "/links.md", "it left the note")
  wait_for("told", function()
    return told("elsewhere-id is not in this folder")
  end)
end)

test("lists what links to the note here, in the quickfix list", function()
  vim.cmd("edit " .. linking .. "/post/brewing.md")
  vim.cmd("Brain backlinks")
  local list = vim.fn.getqflist()
  assert(#list == 1, vim.inspect(list))
  assert(vim.api.nvim_buf_get_name(list[1].bufnr) == linking .. "/links.md" and list[1].lnum == 3, vim.inspect(list[1]))

  vim.cmd("edit " .. linking .. "/tea.md")
  vim.cmd("Brain backlinks")
  -- [[note/tea|Tea]] and the short [[tea]], on two lines.
  assert(#vim.fn.getqflist() == 2, vim.inspect(vim.fn.getqflist()))
end)

test("completes a link by title after [[", function()
  vim.cmd("edit " .. linking .. "/links.md")
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "More on [[bre" })
  vim.api.nvim_win_set_cursor(0, { vim.api.nvim_buf_line_count(0), #"More on [[bre" })
  local start = links.omnifunc(1, "")
  assert(start == #"More on [[", tostring(start))
  local items = links.omnifunc(0, "bre")
  assert(#items >= 1 and items[1].word == "post/brewing|On brewing]]", vim.inspect(items))
  assert(items[1].abbr == "On brewing", vim.inspect(items[1]))
  -- By title too, not only by id.
  local by_title = links.omnifunc(0, "On br")
  assert(by_title[1] and by_title[1].word == "post/brewing|On brewing]]", vim.inspect(by_title))
  assert(vim.bo.omnifunc == "v:lua.require'rizom-brain.links'.omnifunc", vim.bo.omnifunc)
  vim.cmd("set nomodified")
end)

test("offers the same completion to nvim-cmp", function()
  local source = require("rizom-brain.cmp").new()
  vim.cmd("edit " .. linking .. "/links.md")
  assert(source:is_available(), "not available in a note")
  assert(vim.tbl_contains(source:get_trigger_characters(), "["), "no [ trigger")
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "And [[te" })
  vim.api.nvim_win_set_cursor(0, { vim.api.nvim_buf_line_count(0), #"And [[te" })
  local got
  source:complete({ context = { cursor_before_line = "And [[te" } }, function(result)
    got = result
  end)
  local words = vim.tbl_map(function(item)
    return item.insertText
  end, got.items or got)
  assert(vim.tbl_contains(words, "note/tea|Tea]]"), vim.inspect(words))
  vim.cmd("set nomodified")
  brain.setup({})
end)

test("reads links as the brain does: a heading, .md, the last slash", function()
  local f = made_folder("parsing")
  write(f .. "/post/notes.md", "---\ntitle: Notes\n---\n")
  write(f .. "/site-content/landing/hero.md", "# Hero\n")
  write(f .. "/book/b1/s1.md", "# Section one\n")
  write(f .. "/topic/ideas.yaml", "title: Ideas\n")
  write(f .. "/post/hello.md", "# Hello\n")
  write(f .. "/post/hello.fr.md", "# Bonjour\n")
  restart(f)
  assert(links.target(f, "post/notes#Steps|steps") == f .. "/post/notes.md", "heading")
  assert(links.target(f, "post/notes.md") == f .. "/post/notes.md", ".md")
  assert(links.target(f, "site-content/landing:hero|Hero") == f .. "/site-content/landing/hero.md", "nested id")
  -- A contained type lives in its container's folder: found by its id.
  assert(links.target(f, "book-section/b1:s1|One") == f .. "/book/b1/s1.md", "contained")
  assert(links.target(f, "topic/ideas") == f .. "/topic/ideas.yaml", "yaml")
  local keys = vim.tbl_map(function(entry)
    return entry.type .. "/" .. entry.id
  end, links.entries(f))
  assert(vim.tbl_contains(keys, "site-content/landing:hero"), vim.inspect(keys))
  assert(vim.tbl_contains(keys, "topic/ideas"), vim.inspect(keys))
  -- A language version is not an entry of its own.
  assert(not vim.tbl_contains(keys, "post/hello.fr"), vim.inspect(keys))
  vim.cmd("edit " .. f .. "/site-content/landing/hero.md")
  local here = links.entry_here()
  assert(here and here.type == "site-content" and here.id == "landing:hero", vim.inspect(here))
end)

test("writes a title into a link as the brain does, and reads quoted titles", function()
  local f = made_folder("titles")
  write(f .. "/post/odd.md", "---\ntitle: 'It''s a | b ]] c'\n---\n")
  write(f .. "/post/quoted.md", '---\ntitle: "Say \\"hi\\""\n---\n')
  restart(f)
  local by = {}
  for _, item in ipairs(links.candidates(f, "")) do
    by[item.menu] = item
  end
  assert(by["post/odd"].word == "post/odd|It's a b c]]", by["post/odd"].word)
  assert(by["post/quoted"].abbr == 'Say "hi"', by["post/quoted"].abbr)
end)

test("counts as a backlink only what resolves to the entry, outside code", function()
  local f = made_folder("backs")
  write(f .. "/post/notes.md", "# Post notes\n")
  write(f .. "/topic/notes.md", "# Topic notes\n")
  write(f .. "/topic/solo.md", "# Solo\n")
  write(
    f .. "/a.md",
    table.concat({
      "[[notes]] is ambiguous.",
      "`[[topic/solo]]` is code.",
      "```",
      "[[topic/solo]] in a fence",
      "```",
      "![[topic/solo]] is an embed.",
      "[[solo]] and [[topic/solo#Part|part]] count.",
    }, "\n") .. "\n"
  )
  restart(f)
  local found = links.backlinks(f, f .. "/topic/solo.md")
  assert(#found == 1 and found[1].lnum == 7, vim.inspect(found))
  -- An id several types share names neither.
  assert(#links.backlinks(f, f .. "/post/notes.md") == 0, "ambiguous counted")
  assert(links.target(f, "notes") == nil, "ambiguous resolved")
end)

test("does not close a link twice when ]] already follows", function()
  local f = made_folder("pairs")
  write(f .. "/tea.md", "# Tea\n")
  restart(f)
  vim.cmd("edit " .. f .. "/x.md")
  vim.api.nvim_buf_set_lines(0, 0, -1, false, { "See [[te]]" })
  vim.api.nvim_win_set_cursor(0, { 1, #"See [[te" })
  local items = links.omnifunc(0, "te")
  assert(items[1].word == "note/tea|Tea", vim.inspect(items[1]))
  local got
  require("rizom-brain.cmp").new():complete({ context = { cursor_before_line = "See [[te", cursor_after_line = "]]" } }, function(result)
    got = result
  end)
  assert(got.items[1].insertText == "note/tea|Tea" and got.isIncomplete == false, vim.inspect(got))
  vim.cmd("set nomodified")
end)

test("keeps a buffer's own gf and omnifunc, and says why gf finds nothing", function()
  local f = made_folder("own")
  write(f .. "/tea.md", "# Tea\n\nno link here\n")
  restart(f)
  local own = 0
  vim.api.nvim_create_autocmd("BufReadPost", {
    pattern = "*.md",
    once = true,
    callback = function(args)
      vim.bo[args.buf].omnifunc = "v:lua.my_omnifunc"
      vim.keymap.set("n", "gf", function()
        own = own + 1
      end, { buffer = args.buf })
    end,
  })
  vim.cmd("edit " .. f .. "/tea.md")
  vim.cmd("doautocmd BufEnter")
  assert(vim.bo.omnifunc == "v:lua.my_omnifunc", vim.bo.omnifunc)
  vim.api.nvim_win_set_cursor(0, { 3, 0 })
  vim.api.nvim_feedkeys("gf", "x", false)
  assert(own == 1, "the buffer's own gf did not run")
  vim.cmd("enew")
  write(f .. "/bare.md", "nothing\n")
  vim.cmd("edit " .. f .. "/bare.md")
  notices = {}
  vim.api.nvim_feedkeys("gf", "x", false)
  wait_for("told", function()
    return told("E447") or told("No file")
  end)
end)

test("sees a note made since it last looked", function()
  local f = made_folder("fresh")
  write(f .. "/tea.md", "# Tea\n")
  restart(f)
  assert(#links.entries(f) == 1)
  vim.cmd("edit " .. f .. "/coffee.md")
  vim.api.nvim_buf_set_lines(0, 0, -1, false, { "# Coffee" })
  vim.cmd("write")
  assert(#links.entries(f) == 2, vim.inspect(links.entries(f)))
  brain.setup({})
end)

test("picks what links to the note here in Telescope", function()
  restart(linking)
  local pickers = stand_in_telescope()
  vim.cmd("edit " .. linking .. "/tea.md")
  shown_picker = nil
  pickers.backlinks()
  assert(shown_picker, "no picker")
  local rows = vim.tbl_map(function(item)
    return shown_picker.finder.entry_maker(item)
  end, shown_picker.finder.results)
  assert(#rows == 2, vim.inspect(rows))
  assert(rows[1].filename == linking .. "/links.md" and rows[1].lnum == 3, vim.inspect(rows[1]))
  assert(rows[1].display:find("links.md:3", 1, true), rows[1].display)
  assert(shown_picker.previewer == "grep previewer", tostring(shown_picker.previewer))
  brain.setup({})
end)

-- A new entry of a type, from the brain's template.
local creating

--- Answer pickers and prompts with these, in order.
local function answers(list)
  local select, input = vim.ui.select, vim.ui.input
  local index = 0
  local function next_answer()
    index = index + 1
    return list[index]
  end
  vim.ui.select = function(items, _, on_choice)
    local wanted = next_answer()
    for _, item in ipairs(items) do
      if item == wanted then
        on_choice(item)
        return
      end
    end
    on_choice(nil)
  end
  vim.ui.input = function(_, on_confirm)
    on_confirm(next_answer())
  end
  return function()
    vim.ui.select, vim.ui.input = select, input
  end
end

test("makes a new entry of a type from the brain's template, and opens it", function()
  creating = made_folder("creating")
  restart(creating)
  vim.cmd("edit " .. creating .. "/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local done = answers({ "post", "On Brewing: Tea & Time" })
  vim.cmd("Brain create")
  local file = creating .. "/post/on-brewing-tea-time.md"
  wait_for("the entry opened", function()
    return vim.api.nvim_buf_get_name(0) == file
  end)
  done()
  local text = table.concat(vim.fn.readfile(file), "\n")
  assert(text:find('title: "On Brewing: Tea & Time"', 1, true), text)
  wait_for("sent up", function()
    return has(received(creating), { type = "saved", path = "post/on-brewing-tea-time.md" })
  end)
end)

test("makes a note at the top, with a type named, under the next free name", function()
  -- The first sync brought tea.md: the next free names follow it.
  local done = answers({ "Tea" })
  vim.cmd("Brain create note")
  wait_for("the note opened", function()
    return vim.api.nvim_buf_get_name(0) == creating .. "/tea-2.md"
  end)
  done()
  done = answers({ "Tea" })
  vim.cmd("Brain create note")
  wait_for("the second opened", function()
    return vim.api.nvim_buf_get_name(0) == creating .. "/tea-3.md"
  end)
  done()
end)

test("says why no entry can be made", function()
  notices = {}
  local done = answers({ "Hello" })
  vim.cmd("Brain create deck")
  wait_for("told the brain has no such type", function()
    return told("Your brain has no type deck")
  end)
  done()
  -- Named by the brain's id for the title, in any script.
  done = answers({ "日本語のメモ" })
  vim.cmd("Brain create note")
  wait_for("the note opened", function()
    return vim.api.nvim_buf_get_name(0) == creating .. "/日本語のメモ.md"
  end)
  done()
  -- Asked with the day as Neovim sees it.
  local asked_date
  for _, line in ipairs(received(creating)) do
    if line.type == "template" then
      asked_date = line.date
    end
  end
  assert(asked_date == os.date("%Y-%m-%d"), tostring(asked_date))
  local old = made_folder("old")
  restart(old)
  vim.cmd("edit " .. old .. "/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  done = answers({ "Hello" })
  notices = {}
  vim.cmd("Brain create note")
  wait_for("told to update", function()
    return told("bun add -g @rizom/brain")
  end)
  done()
  brain.setup({})
end)

test("searches the brain, into the quickfix list and a Telescope picker", function()
  local seeking = made_folder("seeking")
  restart(seeking)
  vim.cmd("edit " .. seeking .. "/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.fn.setqflist({}, " ")
  vim.cmd("Brain search green tea")
  wait_for("the quickfix list", function()
    return vim.fn.getqflist({ title = 0 }).title == "Brain search: green tea"
  end)
  local list = vim.fn.getqflist()
  -- Only what the folder holds can be opened; what it does not is said.
  assert(#list == 1 and vim.api.nvim_buf_get_name(list[1].bufnr) == seeking .. "/tea.md", vim.inspect(list))
  assert(list[1].text:find("Steep it", 1, true), list[1].text)
  wait_for("told of the rest", function()
    return told("1 more found is not in this folder")
  end)
  vim.cmd("cclose")

  local pickers = stand_in_telescope()
  local input = vim.ui.input
  vim.ui.input = function(_, on_confirm)
    on_confirm("tea")
  end
  shown_picker = nil
  pickers.search()
  vim.ui.input = input
  wait_for("the picker", function()
    return shown_picker ~= nil
  end)
  local rows = vim.tbl_map(function(item)
    return shown_picker.finder.entry_maker(item)
  end, shown_picker.finder.results)
  assert(#rows == 2 and rows[1].path == seeking .. "/tea.md" and rows[2].path == nil, vim.inspect(rows))
  assert(rows[1].display:find("Tea", 1, true), rows[1].display)
  brain.setup({})
end)

test("searches across brains with a bang, marking each other brain's entries and opening their pages", function()
  local seeking = made_folder("seeking-across")
  restart(seeking)
  vim.cmd("edit " .. seeking .. "/a.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local open = vim.ui.open
  local opened = {}
  vim.ui.open = function(url)
    table.insert(opened, url)
  end
  vim.fn.setqflist({}, " ")
  vim.cmd("Brain search! green tea")
  wait_for("the quickfix list", function()
    return vim.fn.getqflist({ title = 0 }).title == "Brain search across brains: green tea"
  end)
  assert(sent(seeking, { type = "search", id = 1, query = "green tea", limit = 20, brains = "all" }), vim.inspect(received(seeking)))
  local list = vim.fn.getqflist()
  -- This brain's first, then the other brain's, each marked with its brain.
  assert(#list == 3 and vim.api.nvim_buf_get_name(list[1].bufnr) == seeking .. "/tea.md", vim.inspect(list))
  assert(list[2].text:find("@yeehaa.io  Tea Ceremonies", 1, true), list[2].text)
  assert(list[3].text:find("@yeehaa.io  Kettle", 1, true), list[3].text)
  wait_for("told who did not answer", function()
    return told("Not answering: slow.example.") and told("Busy, ask again later: busy.example.")
  end)
  -- Enter on another brain's entry opens its page, or says it has none.
  vim.api.nvim_win_set_cursor(0, { 2, 0 })
  vim.cmd('execute "normal \\<CR>"')
  assert(vim.deep_equal(opened, { "https://yeehaa.io/essays/tea" }), vim.inspect(opened))
  vim.api.nvim_win_set_cursor(0, { 3, 0 })
  vim.cmd('execute "normal \\<CR>"')
  assert(told("Kettle on @yeehaa.io has no page to open."))
  vim.cmd("cclose")

  local pickers = stand_in_telescope()
  shown_picker = nil
  pickers.search({ query = "tea", across = "true" })
  wait_for("the picker", function()
    return shown_picker ~= nil
  end)
  local rows = vim.tbl_map(function(item)
    return shown_picker.finder.entry_maker(item)
  end, shown_picker.finder.results)
  assert(#rows == 4 and rows[3].display == "@yeehaa.io  Tea Ceremonies", vim.inspect(rows))
  assert(rows[4].display == "@yeehaa.io  Kettle  (no page)", rows[4].display)
  vim.ui.open = open
  brain.setup({})
end)

-- What the brain relates to the note you are in, in a pane that follows it.
local function pane_text()
  for _, window in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
    local buffer = vim.api.nvim_win_get_buf(window)
    if vim.api.nvim_buf_get_name(buffer):find("brain://related", 1, true) then
      return table.concat(vim.api.nvim_buf_get_lines(buffer, 0, -1, false), "\n"), window
    end
  end
  return nil
end

-- Links to another brain's entry: [[@yeehaa.io/post/x|words]].
local function searches(folder)
  return vim.tbl_filter(function(line)
    return line.type == "search"
  end, received(folder))
end

local function words_of_items(items)
  return vim.tbl_map(function(item)
    return item.word
  end, items)
end

test("completes a link to another brain's entry after [[@: its brains, then its entries", function()
  local f = made_folder("linking-across")
  restart(f)
  vim.cmd("edit " .. f .. "/x.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.api.nvim_buf_set_lines(0, 0, -1, false, { "See [[@" })
  vim.api.nvim_win_set_cursor(0, { 1, #"See [[@" })
  assert(links.omnifunc(1, "") == #"See [[", "not after [[")
  local all = links.omnifunc(0, "@")
  assert(vim.deep_equal(words_of_items(all), { "@rizom.ai/", "@yeehaa.io/" }), vim.inspect(all))
  assert(all[2].abbr == "Yeehaa" and all[2].menu == "@yeehaa.io", vim.inspect(all[2]))
  -- By domain or by name.
  assert(vim.deep_equal(words_of_items(links.omnifunc(0, "@yee")), { "@yeehaa.io/" }))
  assert(vim.deep_equal(words_of_items(links.omnifunc(0, "@riz")), { "@rizom.ai/" }))

  -- Its entries, from at least two characters on.
  assert(#links.omnifunc(0, "@yeehaa.io/t") == 0, "asked with one character")
  assert(#searches(f) == 0, vim.inspect(searches(f)))
  local entries = links.omnifunc(0, "@yeehaa.io/tea")
  assert(entries[1] and entries[1].word == "@yeehaa.io/post/tea|Tea Ceremonies]]", vim.inspect(entries))
  assert(entries[1].abbr == "Tea Ceremonies" and entries[1].menu == "@yeehaa.io/post/tea", vim.inspect(entries[1]))
  -- Only that brain is searched, and only its entries are offered.
  local asked = searches(f)
  assert(#asked == 1 and asked[1].brains == "yeehaa.io" and asked[1].query == "tea", vim.inspect(asked))
  for _, item in ipairs(entries) do
    assert(item.word:sub(1, #"@yeehaa.io/") == "@yeehaa.io/", item.word)
  end
  vim.cmd("set nomodified")
end)

test("offers another brain's entries to nvim-cmp as you type, asking once you pause", function()
  local f = made_folder("cmp-across")
  restart(f)
  vim.cmd("edit " .. f .. "/x.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local source = require("rizom-brain.cmp").new()
  assert(vim.tbl_contains(source:get_trigger_characters(), "@"), "no @ trigger")
  local brains_got
  source:complete({ context = { cursor_before_line = "See [[@" } }, function(result)
    brains_got = result
  end)
  wait_for("the brains", function()
    return brains_got ~= nil
  end)
  local labels = vim.tbl_map(function(item)
    return item.label
  end, brains_got.items)
  assert(vim.deep_equal(labels, { "Rizom", "Yeehaa" }), vim.inspect(brains_got))
  assert(brains_got.items[2].insertText == "@yeehaa.io/", vim.inspect(brains_got.items[2]))

  local first, last
  source:complete({ context = { cursor_before_line = "See [[@yeehaa.io/te" } }, function(result)
    first = result
  end)
  source:complete({ context = { cursor_before_line = "See [[@yeehaa.io/tea", cursor_after_line = "]]" } }, function(result)
    last = result
  end)
  wait_for("the entries", function()
    return last ~= nil
  end)
  -- What was typed before the pause is not asked about.
  assert(first and #first.items == 0, vim.inspect(first))
  assert(last.items[1].insertText == "@yeehaa.io/post/tea|Tea Ceremonies" and last.isIncomplete == true, vim.inspect(last))
  local asked = searches(f)
  assert(#asked == 1 and asked[1].query == "tea", vim.inspect(asked))
  vim.cmd("set nomodified")
end)

test("opens another brain's entry in the browser with gf, or says why not", function()
  local f = made_folder("following-across")
  write(
    f .. "/links.md",
    "See [[@yeehaa.io/post/tea|Tea]], [[@yeehaa.io/post/draft]] and [[@slow.example/post/x#Start]].\n"
  )
  restart(f)
  vim.cmd("edit " .. f .. "/links.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local open = vim.ui.open
  local opened = {}
  vim.ui.open = function(url)
    table.insert(opened, url)
  end
  cursor_on("yeehaa.io/post/tea")
  vim.cmd("normal gf")
  wait_for("the page opened", function()
    return #opened == 1
  end)
  assert(opened[1] == "https://yeehaa.io/essays/tea", vim.inspect(opened))
  assert(vim.api.nvim_buf_get_name(0) == f .. "/links.md", "it left the note")
  assert(sent(f, { type = "resolve", id = 1, address = "@yeehaa.io/post/tea", readable = true }), vim.inspect(received(f)))

  cursor_on("post/draft")
  vim.cmd("normal gf")
  wait_for("told there is none", function()
    return told("@yeehaa.io shows no such entry")
  end)
  cursor_on("slow.example")
  vim.cmd("normal gf")
  wait_for("told it does not answer", function()
    return told("@slow.example does not answer")
  end)
  assert(#opened == 1, vim.inspect(opened))
  vim.ui.open = open
  brain.setup({})
end)

test("opens another brain's entry taken into this brain at its address, read-only", function()
  local f = made_folder("taken-copy")
  vim.fn.mkdir(f .. "/@yeehaa.io/post", "p")
  write(f .. "/@yeehaa.io/post/tea.md", "---\ntitle: Tea\n---\nSteep it.\n")
  write(f .. "/links.md", "See [[@yeehaa.io/post/tea|Tea]].\n")
  restart(f)
  vim.cmd("edit " .. f .. "/links.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local open = vim.ui.open
  local opened = {}
  vim.ui.open = function(url)
    table.insert(opened, url)
  end
  cursor_on("yeehaa.io/post/tea")
  vim.cmd("normal gf")
  assert(vim.api.nvim_buf_get_name(0) == f .. "/@yeehaa.io/post/tea.md", vim.api.nvim_buf_get_name(0))
  assert(#opened == 0, vim.inspect(opened))
  assert(vim.bo.readonly and not vim.bo.modifiable, "the copy can be edited")
  vim.ui.open = open
  vim.cmd("bwipeout!")
  brain.setup({})
end)

test("shows the text of an entry a trusted brain shares, read-only, in a buffer named by its address", function()
  local f = made_folder("following-shared")
  write(f .. "/links.md", "See [[@yeehaa.io/note/pricing|Pricing]] and [[@yeehaa.io/note/kettle]].\n")
  restart(f)
  vim.cmd("edit " .. f .. "/links.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  cursor_on("note/pricing")
  vim.cmd("normal gf")
  wait_for("the text shown", function()
    return vim.api.nvim_buf_get_name(0) == "brain://@yeehaa.io/note/pricing"
  end)
  local lines = vim.api.nvim_buf_get_lines(0, 0, -1, false)
  assert(vim.deep_equal(lines, { "---", "title: Pricing", "---", "What we charge." }), vim.inspect(lines))
  assert(vim.bo.readonly and not vim.bo.modifiable, "the text can be edited")
  assert(vim.bo.filetype == "markdown", vim.bo.filetype)
  vim.cmd("buffer " .. vim.fn.fnameescape(f .. "/links.md"))

  -- A copy the brain holds that this folder has not synced yet.
  notices = {}
  cursor_on("note/kettle")
  vim.cmd("normal gf")
  wait_for("told where the copy is", function()
    return told("Kettle is kept in your brain at @yeehaa.io/note/kettle.md")
  end)
  assert(vim.api.nvim_buf_get_name(0) == f .. "/links.md", "it left the note")
  brain.setup({})
end)

test("says the brain command is too old to link to other brains", function()
  local f = made_folder("old")
  write(f .. "/links.md", "See [[@yeehaa.io/post/tea|Tea]].\n")
  restart(f)
  vim.cmd("edit " .. f .. "/links.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  cursor_on("yeehaa.io")
  vim.cmd("normal gf")
  wait_for("told", function()
    return told("bun add -g @rizom/brain")
  end)
  vim.api.nvim_buf_set_lines(0, -1, -1, false, { "And [[@" })
  vim.api.nvim_win_set_cursor(0, { vim.api.nvim_buf_line_count(0), #"And [[@" })
  assert(#links.omnifunc(0, "@") == 0)
  vim.cmd("set nomodified")
  brain.setup({})
end)

test("shows what the brain relates to the note here, and follows the note", function()
  local relating = made_folder("relating")
  restart(relating)
  vim.cmd("edit " .. relating .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local coffee = assert(io.open(relating .. "/coffee.md", "w"))
  coffee:write("# Coffee\n")
  coffee:close()
  vim.cmd("Brain related")
  wait_for("the pane with Coffee", function()
    local text = pane_text()
    return text and text:find("Coffee", 1, true) and text:find("On brewing", 1, true)
  end)
  -- It follows the note: one the brain does not hold says why.
  vim.cmd("edit " .. relating .. "/new.md")
  wait_for("the pane following", function()
    local text = pane_text()
    return text and text:find("does not hold this note yet", 1, true)
  end)
  -- Enter on an entry the folder holds opens it beside the pane.
  vim.cmd("edit " .. relating .. "/tea.md")
  wait_for("back on tea", function()
    local text = pane_text()
    return text and text:find("Coffee", 1, true)
  end)
  local _, window = pane_text()
  vim.api.nvim_set_current_win(window)
  for number, line in ipairs(vim.api.nvim_buf_get_lines(0, 0, -1, false)) do
    if line:find("Coffee", 1, true) then
      vim.api.nvim_win_set_cursor(0, { number, 0 })
    end
  end
  vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes("<CR>", true, false, true), "x", false)
  wait_for("coffee opened", function()
    return vim.api.nvim_buf_get_name(0) == relating .. "/coffee.md"
  end)
  -- Asked again, it closes.
  vim.cmd("Brain related")
  assert(pane_text() == nil, "the pane stayed")
  brain.setup({})
end)

local function related_asks(folder_path)
  return #vim.tbl_filter(function(line)
    return line.type == "related"
  end, received(folder_path))
end

test("the related pane: a scratch pane again after :bdelete, per tab, asked once per note, notes only, opening entries beside", function()
  local f = made_folder("panes")
  restart(f)
  for name, text in pairs({ ["coffee.md"] = "# Coffee\n", ["pic.png"] = "PNG" }) do
    local h = assert(io.open(f .. "/" .. name, "w"))
    h:write(text)
    h:close()
  end
  vim.cmd("edit " .. f .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.cmd("Brain related")
  wait_for("the pane", function()
    return (pane_text() or ""):find("Coffee", 1, true) ~= nil
  end)
  local asks = related_asks(f)

  -- Into the pane and back: the same note, not asked again.
  local _, window = pane_text()
  vim.api.nvim_set_current_win(window)
  vim.cmd("wincmd p")
  vim.wait(400)
  assert(related_asks(f) == asks, "asked again for the same note")

  -- A file that is no note is not asked about.
  vim.cmd("edit " .. f .. "/pic.png")
  vim.wait(400)
  assert(related_asks(f) == asks, "asked about a picture")
  vim.cmd("edit " .. f .. "/tea.md")

  -- Enter opens beside, never in the quickfix list.
  vim.fn.setqflist({ { filename = f .. "/tea.md", lnum = 1, text = "x" } })
  vim.cmd("copen")
  _, window = pane_text()
  vim.api.nvim_set_current_win(window)
  for number, line in ipairs(vim.api.nvim_buf_get_lines(0, 0, -1, false)) do
    if line:find("Coffee", 1, true) then
      vim.api.nvim_win_set_cursor(0, { number, 0 })
    end
  end
  vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes("<CR>", true, false, true), "x", false)
  wait_for("coffee opened", function()
    return vim.api.nvim_buf_get_name(0) == f .. "/coffee.md"
  end)
  assert(vim.bo.buftype == "", "opened in " .. vim.bo.buftype)
  vim.cmd("cclose")

  -- In another tab, it opens there.
  vim.cmd("tabnew")
  vim.cmd("edit " .. f .. "/tea.md")
  vim.cmd("Brain related")
  local here = pane_text()
  assert(here ~= nil, "no pane in this tab")
  vim.cmd("Brain related")

  -- After :bdelete, a scratch pane with its keys again.
  vim.cmd("Brain related")
  _, window = pane_text()
  local buffer = vim.api.nvim_win_get_buf(window)
  vim.cmd("bdelete " .. buffer)
  vim.cmd("Brain related")
  _, window = pane_text()
  buffer = vim.api.nvim_win_get_buf(window)
  assert(vim.bo[buffer].buftype == "nofile", "buftype " .. vim.bo[buffer].buftype)
  local keys = vim.tbl_map(function(map)
    return map.lhs
  end, vim.api.nvim_buf_get_keymap(buffer, "n"))
  assert(vim.tbl_contains(keys, "<CR>"), vim.inspect(keys))
  vim.cmd("Brain related")
  vim.cmd("tabonly")
  brain.setup({})
end)

local function across_asks(folder_path)
  return vim.tbl_filter(function(line)
    return line.type == "related" and line.brains ~= nil
  end, received(folder_path))
end

--- Set up with Related across brains on, in a folder of its own.
local function across(name, on)
  local f = made_folder(name)
  brain.setup({})
  vim.cmd("silent! %bwipeout!")
  asked = {}
  notices = {}
  brain.setup({ vaults = { { folder = f } }, cmd = fake, related = { other_brains = on } })
  local coffee = assert(io.open(f .. "/coffee.md", "w"))
  coffee:write("# Coffee\n")
  coffee:close()
  vim.cmd("edit " .. f .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  return f
end

test("related across brains is off by default: no other brain is asked, and the pane has no such section", function()
  local f = across("across-off", nil)
  vim.cmd("Brain related")
  wait_for("the pane", function()
    return (pane_text() or ""):find("Coffee", 1, true) ~= nil
  end)
  vim.wait(2600)
  assert(#across_asks(f) == 0, vim.inspect(across_asks(f)))
  assert(not (pane_text() or ""):find("Other brains", 1, true), pane_text())
  -- Saving asks this brain again, still no other.
  vim.cmd("write")
  vim.wait(2600)
  assert(#across_asks(f) == 0, vim.inspect(across_asks(f)))
  vim.cmd("Brain related")
  brain.setup({})
end)

test("related across brains, when on: asked after 2 s on a note, kept until it is saved, busy shown and not asked again", function()
  local f = across("across-on", true)
  vim.cmd("Brain related")
  wait_for("this brain's entries", function()
    return (pane_text() or ""):find("Coffee", 1, true) ~= nil
  end)
  -- Not before the note has been open for 2 s.
  vim.wait(1200)
  assert(#across_asks(f) == 0, "asked at once")
  assert((pane_text() or ""):find("Other brains", 1, true), pane_text())
  wait_for("other brains' entries", function()
    local text = pane_text() or ""
    return text:find("Tea Ceremonies", 1, true) ~= nil
  end)
  local text = pane_text()
  assert(text:find("Coffee", 1, true) < text:find("Other brains", 1, true), text)
  assert(text:find("@yeehaa.io", 1, true), text)
  assert(text:find("Busy: busy.example", 1, true), text)
  assert(text:find("Not answering: slow.example", 1, true), text)
  local first = across_asks(f)[1]
  assert(#across_asks(f) == 1 and first.path == "tea.md" and first.brains == "all", vim.inspect(across_asks(f)))

  -- A note left within 2 s is not asked about; one come back to is not asked again.
  vim.cmd("edit " .. f .. "/coffee.md")
  vim.wait(800)
  vim.cmd("edit " .. f .. "/tea.md")
  wait_for("tea's from what was kept", function()
    return (pane_text() or ""):find("Tea Ceremonies", 1, true) ~= nil
  end)
  vim.wait(2600)
  assert(#across_asks(f) == 1, vim.inspect(across_asks(f)))

  -- Saved, it is asked again, after 2 s.
  vim.cmd("write")
  vim.wait(1000)
  assert(#across_asks(f) == 1, "asked again at once on save")
  wait_for("asked again after the save", function()
    return #across_asks(f) == 2
  end)

  -- Enter on another brain's entry opens it by its address.
  local open = vim.ui.open
  local opened = {}
  vim.ui.open = function(url)
    table.insert(opened, url)
  end
  wait_for("other brains' entries again", function()
    return (pane_text() or ""):find("Tea Ceremonies", 1, true) ~= nil
  end)
  local _, window = pane_text()
  vim.api.nvim_set_current_win(window)
  for number, line in ipairs(vim.api.nvim_buf_get_lines(0, 0, -1, false)) do
    if line:find("Tea Ceremonies", 1, true) then
      vim.api.nvim_win_set_cursor(0, { number, 0 })
    end
  end
  vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes("<CR>", true, false, true), "x", false)
  wait_for("the page opened", function()
    return opened[1] == "https://yeehaa.io/essays/tea"
  end)
  vim.ui.open = open
  vim.cmd("wincmd p")
  vim.cmd("Brain related")
  brain.setup({})
end)

test("related across brains: an answer that comes after a save is not kept for the note as it was saved", function()
  local f = across("across-late", true)
  vim.cmd("Brain related")
  wait_for("the ask", function()
    return #across_asks(f) == 1
  end)
  -- Saved before the brain answers, and left before it is asked again.
  vim.cmd("write")
  vim.wait(1200)
  vim.cmd("edit " .. f .. "/coffee.md")
  vim.wait(400)
  vim.cmd("edit " .. f .. "/tea.md")
  wait_for("asked about the note as it was saved", function()
    return #across_asks(f) == 2
  end)
  vim.cmd("Brain related")
  brain.setup({})
end)

test("related across brains says when the brain is from before it could ask other brains", function()
  local f = across("before", true)
  vim.cmd("Brain related")
  wait_for("said", function()
    return (pane_text() or ""):find("from before it could ask other brains", 1, true) ~= nil
  end)
  assert(#across_asks(f) == 1)
  vim.cmd("Brain related")
  brain.setup({})
end)

test("asks about the lines selected, quoted under the question", function()
  local passage = made_folder("passage")
  restart(passage)
  vim.cmd("edit " .. passage .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.api.nvim_buf_set_lines(0, 0, -1, false, { "# Tea", "Steep it for", "three minutes.", "The end." })
  vim.cmd("2,3Brain ask Is that long enough?")
  local asked_now
  wait_for("the question sent", function()
    for _, line in ipairs(received(passage)) do
      if line.type == "question" then
        asked_now = line
      end
    end
    return asked_now ~= nil
  end)
  assert(asked_now.question == "Is that long enough?\n\nAbout this passage:\n> Steep it for\n> three minutes.", vim.inspect(asked_now.question))
  assert(asked_now.path == "tea.md", vim.inspect(asked_now))
  wait_for("the passage in the chat", function()
    return chat_text():find("> three minutes.", 1, true) ~= nil
  end)
  vim.cmd("set nomodified")
  brain.setup({})
end)

-- Comments on a passage of a note.
local commenting
local NOTE = { "# Tea", "", "café — 茶 steeps for three minutes.", "The end." }

local function sent_comments(type_name)
  return vim.tbl_filter(function(line)
    return line.type == type_name
  end, received(commenting))
end

--- The list of comments in this tab: its text, its window and its lines.
local function comments_list()
  for _, window in ipairs(vim.api.nvim_tabpage_list_wins(0)) do
    local buffer = vim.api.nvim_win_get_buf(window)
    if vim.api.nvim_buf_get_name(buffer) == "brain://comments" then
      local lines = vim.api.nvim_buf_get_lines(buffer, 0, -1, false)
      return table.concat(lines, "\n"), window, lines
    end
  end
  return nil
end

local function listed(text)
  return (comments_list() or ""):find(text, 1, true) ~= nil
end

--- The passages marked in a buffer: { row, col, end_row, end_col, highlight }.
local function marked(buffer)
  local namespace = vim.api.nvim_get_namespaces().rizom_brain_comments
  return vim.tbl_map(function(mark)
    return { mark[2], mark[3], mark[4].end_row, mark[4].end_col, mark[4].hl_group }
  end, vim.api.nvim_buf_get_extmarks(buffer, namespace, 0, -1, { details = true }))
end

--- Select from a byte of a line over as many characters more, as v does.
local function select_characters(line, col, more)
  vim.api.nvim_win_set_cursor(0, { line, col })
  vim.cmd("normal! v" .. (more > 0 and (more .. "l") or "") .. "\27")
end

--- Answer what is asked for with this, and keep what it asked.
local function typing(text)
  local prompts = {}
  vim.ui.input = function(options, on_confirm)
    table.insert(prompts, options.prompt)
    on_confirm(text)
  end
  return prompts
end

--- Press a key in the list, on the line that holds this text.
local function press(key, on)
  local _, window, lines = comments_list()
  vim.api.nvim_set_current_win(window)
  for number, line in ipairs(lines) do
    if line:find(on, 1, true) then
      vim.api.nvim_win_set_cursor(window, { number, 0 })
      break
    end
  end
  vim.api.nvim_feedkeys(vim.api.nvim_replace_termcodes(key, true, false, true), "x", false)
end

test("comments on the words selected, and lists the thread beside the note with its passage marked", function()
  commenting = made_folder("commenting")
  restart(commenting)
  vim.cmd("edit " .. commenting .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  local note = vim.api.nvim_get_current_buf()
  -- Not saved: a passage is kept by its words, wherever they are by then.
  vim.api.nvim_buf_set_lines(note, 0, -1, false, NOTE)
  select_characters(3, 25, 12)
  local prompts = typing("Long enough?")
  vim.cmd("'<,'>Brain comment")
  wait_for("the comment sent", function()
    return #sent_comments("comment") == 1
  end)
  assert(vim.deep_equal(prompts, { "Comment on these words: " }), vim.inspect(prompts))
  local sent_now = sent_comments("comment")[1]
  assert(sent_now.path == "tea.md", vim.inspect(sent_now))
  assert(
    vim.deep_equal(sent_now.action, {
      act = "open",
      buffer = table.concat(NOTE, "\n") .. "\n",
      -- Bytes of the line: "café — 茶 steeps for " is 25 of them.
      selection = { line = 3, col = 25, endLine = 3, endCol = 38 },
      text = "Long enough?",
    }),
    vim.inspect(sent_now.action)
  )
  wait_for("the thread listed", function()
    return listed("> three minutes")
  end)
  local _, window, lines = comments_list()
  assert(lines[1] == "# Comments on tea.md", lines[1])
  assert(lines[2]:find("<CR> go to the passage · r reply · x resolve or reopen", 1, true), lines[2])
  assert(listed("Writer · " .. os.date("%H:")), comments_list())
  assert(listed("\n  Long enough?"), comments_list())
  assert(vim.bo[vim.api.nvim_win_get_buf(window)].buftype == "nofile")
  -- The list is beside the note, which keeps the cursor.
  assert(vim.api.nvim_get_current_buf() == note, "the list took the cursor")
  assert(vim.deep_equal(marked(note), { { 2, 25, 2, 38, "RizomBrainComment" } }), vim.inspect(marked(note)))
  local highlight = vim.api.nvim_get_hl(0, { name = "RizomBrainComment" })
  assert(highlight.link == "DiffText" and highlight.default, vim.inspect(highlight))
end)

test("counts a selection in bytes, to the end of its last character, and whole lines when lines were selected", function()
  -- "— 茶": three characters, seven bytes, from byte 6 of the line.
  select_characters(3, 6, 2)
  typing(nil)
  vim.cmd("'<,'>Brain comment What is this?")
  wait_for("the second comment sent", function()
    return #sent_comments("comment") == 2
  end)
  local second = sent_comments("comment")[2].action
  assert(vim.deep_equal(second.selection, { line = 3, col = 6, endLine = 3, endCol = 13 }), vim.inspect(second.selection))
  assert(second.text == "What is this?", second.text)
  wait_for("both listed, in the order of their passages", function()
    local text = comments_list() or ""
    local first = text:find("> — 茶", 1, true)
    local last = text:find("> three minutes", 1, true)
    return first and last and first < last
  end)

  -- Lines selected, or named: whole lines.
  vim.api.nvim_win_set_cursor(0, { 3, 4 })
  vim.cmd("normal! Vj\27")
  typing("Both lines?")
  vim.cmd("'<,'>Brain comment")
  vim.cmd("4,4Brain comment The last line?")
  wait_for("the lines sent", function()
    return #sent_comments("comment") == 4
  end)
  local all = sent_comments("comment")
  assert(vim.deep_equal(all[3].action.selection, { line = 3, col = 0, endLine = 4, endCol = 8 }), vim.inspect(all[3].action.selection))
  assert(vim.deep_equal(all[4].action.selection, { line = 4, col = 0, endLine = 4, endCol = 8 }), vim.inspect(all[4].action.selection))
  wait_for("four threads marked", function()
    return #marked(0) == 4
  end)
end)

test("goes from a thread to its passage, where it is now", function()
  local note = vim.api.nvim_get_current_buf()
  -- Typed above since the list was read: the mark went along.
  vim.api.nvim_buf_set_lines(note, 0, 0, false, { "Above." })
  press("<CR>", "> three minutes")
  assert(vim.api.nvim_get_current_buf() == note, "not in the note")
  assert(vim.deep_equal(vim.api.nvim_win_get_cursor(0), { 4, 25 }), vim.inspect(vim.api.nvim_win_get_cursor(0)))
  vim.api.nvim_buf_set_lines(note, 0, 1, false, {})
end)

test("replies in a thread, resolves it and reopens it, reading the list again each time", function()
  local note = vim.api.nvim_get_current_buf()
  local prompts = typing("For green tea, yes.")
  press("r", "Long enough?")
  wait_for("the reply listed", function()
    return listed("\n  For green tea, yes.")
  end)
  assert(vim.deep_equal(prompts, { "Reply: " }), vim.inspect(prompts))
  local answers_sent = vim.tbl_filter(function(line)
    return line.action.act == "answer"
  end, sent_comments("comment"))
  assert(vim.deep_equal(answers_sent[1].action, { act = "answer", threadId = "t1", text = "For green tea, yes." }), vim.inspect(answers_sent))

  press("x", "> three minutes")
  wait_for("listed as resolved", function()
    return listed("## Resolved (1)") and listed("_Resolved by Writer · ")
  end)
  -- Under its own heading, after the open ones, and no longer shown in the note.
  local text = comments_list()
  assert(text:find("## Resolved (1)", 1, true) < text:find("> three minutes", 1, true), text)
  assert(text:find("> — 茶", 1, true) < text:find("## Resolved (1)", 1, true), text)
  local shown = vim.tbl_filter(function(mark)
    return mark[5] == "RizomBrainComment"
  end, marked(note))
  assert(#marked(note) == 4 and #shown == 3, vim.inspect(marked(note)))

  press("x", "> three minutes")
  wait_for("open again", function()
    return not listed("## Resolved")
  end)
  -- Nothing typed: nothing sent.
  local before = #sent_comments("comment")
  typing("  ")
  press("r", "Long enough?")
  typing(nil)
  press("r", "Long enough?")
  vim.wait(200)
  assert(#sent_comments("comment") == before, "an empty reply was sent")
end)

test("removes a thread after a yes, and passes on the brain's reason when it refuses", function()
  local confirm = vim.fn.confirm
  local asked_now = {}
  local choice = 2
  vim.fn.confirm = function(question, choices, default)
    table.insert(asked_now, { question, choices, default })
    return choice
  end
  local before = #sent_comments("comment")
  press("D", "Both lines?")
  vim.wait(200)
  assert(#sent_comments("comment") == before, "removed on Keep")
  assert(vim.deep_equal(asked_now[1], { "Remove this thread for everyone?", "&Remove\n&Keep", 2 }), vim.inspect(asked_now))

  choice = 1
  press("D", "Both lines?")
  wait_for("the thread gone", function()
    return not listed("Both lines?")
  end)
  press("D", "The last line?")
  wait_for("that one gone", function()
    return not listed("The last line?")
  end)

  -- A colleague's thread, as the brain tells it: read again, not removed.
  local threads = vim.json.decode(table.concat(vim.fn.readfile(commenting .. "/.rizom-brain/threads.json"), "\n"))
  table.insert(threads, {
    id = "t9",
    entityType = "note",
    entityId = "tea",
    passage = { quote = "The end", before = "", after = "" },
    created = "2026-01-02T10:00:00.000Z",
    remarks = { { by = "usr_colleague", name = "Colleague", at = "2026-01-02T10:00:00.000Z", text = "Is it?\nReally?" } },
  })
  vim.fn.writefile({ vim.json.encode(threads) }, commenting .. "/.rizom-brain/threads.json")
  vim.fn.writefile({ vim.json.encode({ events = { { type = "comments-changed" } } }) }, commenting .. "/.rizom-brain/next.json")
  brain.sync()
  wait_for("the colleague's thread listed when the brain says comments changed", function()
    return listed("> The end") and listed("\n  Is it?\n  Really?")
  end)
  -- Made another day: the day, not the time.
  assert((comments_list() or ""):find("Colleague · %d+ %a+"), comments_list())
  notices = {}
  press("D", "> The end")
  wait_for("the brain's reason", function()
    return told("Only who opened this thread, or an admin, removes it.")
  end)
  assert(listed("> The end"), "removed all the same")
  vim.fn.confirm = confirm
end)

test("lists a thread whose words are gone as lost, and attaches it to the words selected", function()
  local note = vim.fn.bufnr(commenting .. "/tea.md")
  vim.api.nvim_set_current_win(vim.fn.win_findbuf(note)[1])
  vim.api.nvim_buf_set_lines(note, 2, 3, false, { "café — 茶 steeps for a while." })
  vim.cmd("Brain comments")
  wait_for("listed as lost", function()
    return listed("_These words are no longer in the note. Select the words this is about now, then press a here._")
  end)
  -- After the threads that are still in the note, and not marked.
  local text = comments_list()
  assert(text:find("> The end", 1, true) < text:find("> three minutes", 1, true), text)
  assert(#marked(note) == 2, vim.inspect(marked(note)))
  notices = {}
  press("<CR>", "> three minutes")
  wait_for("told the words are gone", function()
    return told("These words are no longer in the note.")
  end)
  -- Only a lost thread is attached again.
  press("a", "> The end")
  wait_for("told it is not lost", function()
    return told("Its words are still in the note")
  end)

  vim.api.nvim_set_current_win(vim.fn.win_findbuf(note)[1])
  select_characters(3, 25, 6)
  press("a", "> three minutes")
  wait_for("attached to the words selected", function()
    return listed("> a while") and not listed("no longer in the note")
  end)
  local attached = vim.tbl_filter(function(line)
    return line.action.act == "attach"
  end, sent_comments("comment"))
  assert(attached[1].action.threadId == "t1", vim.inspect(attached))
  assert(vim.deep_equal(attached[1].action.selection, { line = 3, col = 25, endLine = 3, endCol = 32 }), vim.inspect(attached))
  assert(#marked(note) == 3, vim.inspect(marked(note)))
end)

test("closes the list with q, and takes the marks out of the note", function()
  local note = vim.fn.bufnr(commenting .. "/tea.md")
  press("q", "# Comments on")
  assert(comments_list() == nil, "the list stayed")
  assert(#marked(note) == 0, vim.inspect(marked(note)))
  -- Closed as any window is: the same.
  vim.api.nvim_set_current_win(vim.fn.win_findbuf(note)[1])
  vim.cmd("Brain comments")
  wait_for("listed again", function()
    return #marked(note) == 3
  end)
  local _, window = comments_list()
  vim.api.nvim_win_close(window, true)
  wait_for("the marks gone", function()
    return #marked(note) == 0
  end)
  vim.cmd("set nomodified")
end)

test("lists what the brain suggests above the threads, adds one to the comments and dismisses another", function()
  local note = vim.fn.bufnr(commenting .. "/tea.md")
  vim.api.nvim_set_current_win(vim.fn.win_findbuf(note)[1])
  local function suggested(id, quote, text, proposed)
    return {
      id = id,
      entityType = "note",
      entityId = "tea",
      passage = { quote = quote, before = "", after = "" },
      created = "2026-01-02T10:00:00.000Z",
      proposed = proposed,
      remarks = { { by = "usr_writer", name = "Colleague", at = "2026-01-02T10:00:00.000Z", text = text } },
    }
  end
  local threads = vim.json.decode(table.concat(vim.fn.readfile(commenting .. "/.rizom-brain/threads.json"), "\n"))
  table.insert(threads, suggested("p1", "steeps", "Or brews?", { place = "Tea club" }))
  -- Said somewhere without a name people know it under.
  table.insert(threads, suggested("p2", "Tea", "Which tea?", vim.empty_dict()))
  vim.fn.writefile({ vim.json.encode(threads) }, commenting .. "/.rizom-brain/threads.json")
  vim.cmd("Brain comments")
  wait_for("the suggestions listed", function()
    return listed("## Suggested from conversations") and listed("> — 茶")
  end)
  local text, _, lines = comments_list()
  assert(lines[2]:find("D remove · + add a suggestion to the comments · - dismiss a suggestion · q close", 1, true), lines[2])
  local head = text:find("## Suggested from conversations", 1, true)
  local first = text:find("_From the conversation in Tea club_\n> steeps\nColleague · %d+ %a+[^\n]*\n  Or brews%?")
  local second = text:find("_From a conversation_\n> Tea\n", 1, true)
  assert(first and second and head < first and first < second and second < text:find("> — 茶", 1, true), text)
  -- A suggestion's passage is found, and not shown until it is gone to.
  local function shown(at)
    return vim.tbl_filter(function(mark)
      return mark[5] == "RizomBrainComment" and (at == nil or vim.deep_equal(mark, at))
    end, marked(note))
  end
  assert(#marked(note) == 5 and #shown() == 3, vim.inspect(marked(note)))
  press("<CR>", "> steeps")
  assert(vim.api.nvim_get_current_buf() == note, "not in the note")
  assert(vim.deep_equal(vim.api.nvim_win_get_cursor(0), { 3, 14 }), vim.inspect(vim.api.nvim_win_get_cursor(0)))
  assert(#shown() == 4 and #shown({ 2, 14, 2, 20, "RizomBrainComment" }) == 1, vim.inspect(marked(note)))
  -- The other one gone to: only that one is shown.
  press("<CR>", "> Tea")
  assert(#shown() == 4 and #shown({ 0, 2, 0, 5, "RizomBrainComment" }) == 1, vim.inspect(marked(note)))

  -- A suggestion is no thread yet: nothing is done with it as with one.
  local before = #sent_comments("comment")
  notices = {}
  typing("Never sent")
  press("r", "Which tea?")
  press("x", "Which tea?")
  press("D", "Which tea?")
  wait_for("told it is a suggestion", function()
    return told("This is a suggestion: add it to the comments with + first, or dismiss it with -.")
  end)
  press("+", "> — 茶")
  wait_for("told it is a thread", function()
    return told("Only a suggestion is added to the comments or dismissed.")
  end)
  assert(#sent_comments("comment") == before, "a suggestion was treated as a thread")

  press("+", "> steeps")
  wait_for("added to the comments", function()
    return listed("> steeps") and not listed("Tea club")
  end)
  assert(listed("## Suggested from conversations") and listed("_From a conversation_"), comments_list())
  press("-", "Which tea?")
  wait_for("dismissed", function()
    return not listed("Suggested from conversations")
  end)
  assert(not listed("Which tea?") and listed("\n  Or brews?"), comments_list())
  local sent_now = sent_comments("comment")
  assert(vim.deep_equal(sent_now[#sent_now - 1].action, { act = "accept", threadId = "p1" }), vim.inspect(sent_now[#sent_now - 1]))
  assert(vim.deep_equal(sent_now[#sent_now].action, { act = "dismiss", threadId = "p2" }), vim.inspect(sent_now[#sent_now]))
  -- A thread like any other from here on.
  assert(#marked(note) == 4 and #shown() == 4, vim.inspect(marked(note)))
  press("q", "# Comments on")
  vim.api.nvim_set_current_win(vim.fn.win_findbuf(note)[1])
  vim.cmd("set nomodified")
end)

test("says why a note cannot be commented on", function()
  -- Nothing selected, and a selection without words.
  notices = {}
  vim.cmd("Brain comment")
  wait_for("told to select", function()
    return told("Select the words to comment on first, then :'<,'>Brain comment.")
  end)
  typing("About nothing")
  vim.cmd("2,2Brain comment")
  wait_for("told it holds no words", function()
    return told("The passage holds no words.")
  end)
  -- A note the brain does not hold yet.
  vim.cmd("edit " .. commenting .. "/new.md")
  vim.cmd("Brain comments")
  wait_for("the list says why", function()
    return listed("# Comments on new.md") and listed("> Your brain does not hold this note yet: comment on it once it has gone up.")
  end)
  vim.api.nvim_buf_set_lines(0, 0, -1, false, { "New words." })
  vim.cmd("1,1Brain comment Which?")
  wait_for("told why", function()
    return told("Your brain does not hold this note yet")
  end)
  vim.cmd("set nomodified")
  -- Outside the folders, and a file that is no note.
  notices = {}
  vim.cmd("edit " .. vim.fn.tempname() .. ".md")
  vim.cmd("Brain comments")
  wait_for("told to open a note", function()
    return told("Open a note in one of the folders first.")
  end)
  -- A brain command from before comments.
  local old = made_folder("old")
  restart(old)
  vim.cmd("edit " .. old .. "/tea.md")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  vim.cmd("Brain comments")
  wait_for("the list says to update", function()
    return listed("Your brain command is too old to ask this: update it with bun add -g @rizom/brain.")
  end)
  press("q", "# Comments on")
  brain.setup({})
end)

-- The brain command itself failing: told, never silent.
local version = require("rizom-brain.version")

--- How often brain vault was started in a folder.
local function starts(folder_path)
  return #vim.tbl_filter(function(line)
    return line.type == "started"
  end, received(folder_path))
end

--- How many notices hold a text.
local function told_times(text)
  return #vim.tbl_filter(function(notice)
    return notice:find(text, 1, true) ~= nil
  end, notices)
end

test("orders versions as @rizom/brain numbers them", function()
  assert(version.of("brain v0.2.0-alpha.931\n") == "0.2.0-alpha.931")
  assert(version.of("no version here") == nil)
  assert(version.of("Bun 1.4.0") == nil)
  assert(version.of("brain v0.2.0") == "0.2.0")
  assert(version.of("brain v0.2.0-alpha.1058") == "0.2.0-alpha.1058")
end)

test("offers No first when brain vault asks, and passes the no on", function()
  local careful = made_folder("careful")
  restart(careful)
  local offered
  local select = vim.ui.select
  vim.ui.select = function(items, _, on_choice)
    offered = items
    on_choice(items[1])
  end
  vim.cmd("edit " .. careful .. "/a.md")
  wait_for("the question", function()
    return offered ~= nil
  end)
  vim.ui.select = select
  assert(vim.deep_equal(offered, { "No", "Yes" }), vim.inspect(offered))
  wait_for("the no", function()
    return sent(careful, { type = "answer", id = 1, yes = false })
  end)
  brain.setup({})
end)

test("says so when brain vault dies: its exit code and last words, once", function()
  local dying = made_folder("dying")
  restart(dying)
  vim.env.FAKE_BRAIN_DIES = "1"
  vim.cmd("edit " .. dying .. "/a.md")
  wait_for("the death told", function()
    return told("exit code 3")
  end)
  assert(told("error: the folder could not be read"), vim.inspect(notices))
  -- The last of what it wrote, not all of it.
  assert(not told("noise 1\n"), "all it wrote was told")
  assert(told_times("exit code 3") == 1, vim.inspect(notices))
  assert(brain.state() == "failed", brain.state())
  assert(brain.status() == "Brain: stopped, see :messages", brain.status())
  vim.env.FAKE_BRAIN_DIES = nil
  brain.setup({})
end)

test("combines a failed job's message, exit code and stderr in one error", function()
  local failed = made_folder("failed")
  restart(failed)
  vim.env.FAKE_BRAIN_DONE_ERROR = "1"
  vim.cmd("edit " .. failed .. "/a.md")
  wait_for("failure", function()
    return told("Could not open the folder.")
  end)
  vim.env.FAKE_BRAIN_DONE_ERROR = nil
  assert(#notices == 1, vim.inspect(notices))
  assert(levels[notices[1]] == vim.log.levels.ERROR, vim.inspect(notices))
  assert(told("exit code 1") and told("read error"), vim.inspect(notices))
  brain.setup({})
end)

test("stops starting a brain vault that keeps dying, and says how to start it again", function()
  local dying = made_folder("dying-again")
  restart(dying)
  vim.env.FAKE_BRAIN_DIES = "1"
  for count, name in ipairs({ "a.md", "b.md", "c.md" }) do
    vim.cmd("edit " .. dying .. "/" .. name)
    wait_for("death " .. count, function()
      return told_times("exit code 3") == count
    end)
  end
  assert(told(":Brain start tries again"), vim.inspect(notices))
  assert(told_times(":Brain start tries again") == 1, vim.inspect(notices))
  -- Not started on its own any more.
  vim.cmd("edit " .. dying .. "/d.md")
  vim.wait(500)
  assert(starts(dying) == 3, "started " .. starts(dying) .. " times")
  -- By hand it is, and a start that works is started on its own again.
  vim.env.FAKE_BRAIN_DIES = nil
  vim.cmd("Brain start")
  wait_for("in step", function()
    return brain.state() == "in-step"
  end)
  assert(starts(dying) == 4, "started " .. starts(dying) .. " times")
  brain.stop()
  vim.cmd("edit " .. dying .. "/e.md")
  wait_for("started on its own", function()
    return starts(dying) == 5
  end)
  brain.setup({})
end)

test("does not start a brain command that is too old, and says which it needs", function()
  local olden = made_folder("olden")
  restart(olden)
  vim.env.FAKE_BRAIN_VERSION = "0.2.0-alpha.700"
  vim.cmd("edit " .. olden .. "/a.md")
  wait_for("told it is too old", function()
    return told("0.2.0-alpha.700")
  end)
  assert(told(version.min_brain_cli .. " or later"), vim.inspect(notices))
  assert(told("bun add -g @rizom/brain"), vim.inspect(notices))
  assert(brain.state() == "failed", brain.state())
  -- Told once: another file opened does not ask or tell again.
  vim.cmd("edit " .. olden .. "/b.md")
  vim.wait(500)
  assert(told_times("0.2.0-alpha.700") == 1, vim.inspect(notices))
  assert(starts(olden) == 0, "brain vault was started")
  -- Updated meanwhile: by hand it starts.
  vim.env.FAKE_BRAIN_VERSION = nil
  vim.cmd("Brain start")
  wait_for("started", function()
    return starts(olden) == 1
  end)
  brain.setup({})
end)

test("says why when the brain command cannot tell its version", function()
  local broken = made_folder("broken")
  restart(broken)
  vim.env.FAKE_BRAIN_VERSION_FAILS = "1"
  vim.cmd("edit " .. broken .. "/a.md")
  wait_for("told", function()
    return told("error: brain needs Bun 1.5.0 or later")
  end)
  vim.env.FAKE_BRAIN_VERSION_FAILS = nil
  assert(told("exit code 1"), vim.inspect(notices))
  assert(starts(broken) == 0, "brain vault was started")
  assert(brain.state() == "failed", brain.state())
  brain.setup({})
end)

test("says how to install the brain command when there is none", function()
  local none = made_folder("none")
  brain.setup({})
  vim.cmd("silent! %bwipeout!")
  notices = {}
  brain.setup({ vaults = { { folder = none } }, cmd = { "/nowhere/brain" } })
  vim.cmd("edit " .. none .. "/a.md")
  wait_for("told", function()
    return told("/nowhere/brain")
  end)
  assert(told("bun add -g @rizom/brain"), vim.inspect(notices))
  assert(brain.state() == "failed", brain.state())
  brain.setup({})
end)

test("does not accept an unreadable version as a compatible command", function()
  local unknown = made_folder("unknown")
  restart(unknown)
  vim.env.FAKE_BRAIN_VERSION = "not-a-version"
  vim.cmd("edit " .. unknown .. "/a.md")
  wait_for("the version check", function()
    return brain.state() == "failed" or starts(unknown) > 0
  end)
  vim.env.FAKE_BRAIN_VERSION = nil
  assert(starts(unknown) == 0, "brain vault was started")
  assert(told("--version") and told(version.min_brain_cli), vim.inspect(notices))
  brain.setup({})
end)

test("checks the command once per folder, since a project can pin its own brain", function()
  local first = made_folder("first")
  local second = made_folder("second")
  local log = vim.fn.tempname()
  vim.env.FAKE_BRAIN_VERSION_LOG = log
  restart({ { folder = first }, { folder = second } })
  vim.cmd("edit " .. first .. "/a.md")
  wait_for("the first in step", function()
    return brain.state() == "in-step"
  end)
  brain.stop()
  brain.start()
  wait_for("first restarted", function()
    return starts(first) == 2
  end)
  assert(#vim.fn.readfile(log) == 1, vim.inspect(vim.fn.readfile(log)))
  vim.env.FAKE_BRAIN_VERSION = "0.1.0"
  vim.cmd("edit " .. second .. "/a.md")
  wait_for("second checked", function()
    return brain.state() == "failed" or starts(second) > 0
  end)
  vim.env.FAKE_BRAIN_VERSION_LOG = nil
  vim.env.FAKE_BRAIN_VERSION = nil
  assert(starts(second) == 0, "ran a project-pinned old brain")
  assert(#vim.fn.readfile(log) == 2, vim.inspect(vim.fn.readfile(log)))
  brain.setup({})
end)

vim.fn.delete(folder, "rf")
if failures > 0 then
  print(failures .. " failed")
  os.exit(1)
end
print("all passed")
os.exit(0)
