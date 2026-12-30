-- A stand-in for `brain vault <folder> --json`, run with `nvim -l`: it plans
-- and asks the first sync, "downloads" tea.md on a yes, and keeps every
-- line it is sent in .rizom-brain/received for the tests to read.

-- Asked its version, as `brain --version` is: a recent one, unless the test
-- set another, or set it to fail as under a Bun that is too old. Each ask is
-- kept in the file the test named.
if arg[1] == "--version" then
  local log = os.getenv("FAKE_BRAIN_VERSION_LOG")
  if log then
    local asks = assert(io.open(log, "a"))
    asks:write("asked\n")
    asks:close()
  end
  if os.getenv("FAKE_BRAIN_VERSION_FAILS") then
    io.stderr:write("error: brain needs Bun 1.5.0 or later\n")
    os.exit(1)
  end
  io.stdout:write("brain v" .. (os.getenv("FAKE_BRAIN_VERSION") or "0.2.0-alpha.99999") .. "\n")
  os.exit(0)
end

local folder = arg[2]

local function send(event)
  io.stdout:write(vim.json.encode(event) .. "\n")
  io.stdout:flush()
end

local function keep(line)
  vim.fn.mkdir(folder .. "/.rizom-brain", "p")
  local file = assert(io.open(folder .. "/.rizom-brain/received", "a"))
  file:write(line .. "\n")
  file:close()
end

-- Where it was started, for the tests to read.
keep(vim.json.encode({ type = "started", cwd = vim.uv.cwd() }))

-- Set to die: it ends before it says anything, as brain vault does when it
-- throws at its start, with much written as errors and the reason last.
if os.getenv("FAKE_BRAIN_DIES") then
  io.stderr:write("noise 1\n" .. string.rep("noise\n", 800))
  io.stderr:write("error: the folder could not be read\n")
  os.exit(3)
end

if os.getenv("FAKE_BRAIN_DONE_ERROR") then
  send({ type = "done", exitCode = 1, message = "Could not open the folder." })
  io.stderr:write("read error\n")
  os.exit(1)
end

-- Asked to connect: says where to confirm, as brain vault does, and then
-- nothing more while it waits, as brain vault waits for the browser.
if vim.tbl_contains(arg, "--connect") then
  send({ type = "message", text = "Confirm in your brain, in the browser: https://brain.example/studio/workspaces/studio%3Aaccount?connect=vault" })
else
  send({ type = "state", state = "syncing" })
  send({ type = "plan", download = { "tea.md" }, upload = {}, replace = {}, agreed = {}, localOnly = {} })
  send({ type = "ask", id = 1, question = "Make the first sync?" })
end
-- The threads of comments the test set up or made, in .rizom-brain/threads.json.
local threads_file = folder .. "/.rizom-brain/threads.json"

local function kept_threads()
  local kept = io.open(threads_file)
  if not kept then
    return {}
  end
  local threads = vim.json.decode(kept:read("*a"))
  kept:close()
  return threads
end

local function keep_threads(threads)
  local out = assert(io.open(threads_file, "w"))
  out:write(vim.json.encode(threads))
  out:close()
end

--- Where a byte of a buffer's text is: its line from 1, its byte there from 0.
local function place_of(text, offset)
  local before = text:sub(1, offset)
  local _, breaks = before:gsub("\n", "")
  return breaks + 1, #(before:match("[^\n]*$"))
end

--- The byte of a buffer's text a line and a byte of it are at.
local function offset_of(text, line, col)
  local lines = vim.split(text, "\n", { plain = true })
  local offset = 0
  for number = 1, line - 1 do
    offset = offset + #(lines[number] or "") + 1
  end
  return offset + math.min(col, #(lines[line] or ""))
end

--- The words a selection of a buffer holds, without white space around them.
local function selected(action)
  local from = offset_of(action.buffer, action.selection.line, action.selection.col)
  local to = offset_of(action.buffer, action.selection.endLine, action.selection.endCol)
  return vim.trim(action.buffer:sub(from + 1, to))
end

--- The threads as brain vault lists them: each with where its words are in
--- the buffer, word for word; the open ones in that order, those whose words
--- are gone after them, the resolved ones last.
local function placed(threads, buffer)
  local found, lost, resolved = {}, {}, {}
  for _, thread in ipairs(threads) do
    local from, to = buffer:find(thread.passage.quote, 1, true)
    if from then
      local line, col = place_of(buffer, from - 1)
      local end_line, end_col = place_of(buffer, to)
      thread.at = { line = line, col = col, endLine = end_line, endCol = end_col }
      thread.from = from
    end
    table.insert(thread.resolved and resolved or (from and found or lost), thread)
  end
  table.sort(found, function(a, b)
    return a.from < b.from
  end)
  local all = vim.list_extend(vim.list_extend(found, lost), resolved)
  for _, thread in ipairs(all) do
    thread.from = nil
  end
  return all
end

--- What the brain suggests as threads, as brain vault lists it: in the order
--- kept, each with where its words are in the buffer.
local function suggested(threads, buffer)
  local proposals = vim.tbl_filter(function(thread)
    return thread.proposed ~= nil
  end, threads)
  for _, proposal in ipairs(proposals) do
    local from, to = buffer:find(proposal.passage.quote, 1, true)
    if from then
      local line, col = place_of(buffer, from - 1)
      local end_line, end_col = place_of(buffer, to)
      proposal.at = { line = line, col = col, endLine = end_line, endCol = end_col }
    end
  end
  return proposals
end

--- The threads kept that are threads: nobody has to add them first.
local function accepted(threads)
  return vim.tbl_filter(function(thread)
    return thread.proposed == nil
  end, threads)
end

--- Do what a comment command asks with the threads kept; what is answered.
local function commented(command)
  local action = command.action
  local threads = kept_threads()
  local now = os.date("!%Y-%m-%dT%H:%M:%S.000Z")
  if action.act == "open" then
    local quote = selected(action)
    if quote == "" then
      return { status = "no-passage", reason = "The passage holds no words" }
    end
    table.insert(threads, {
      id = "t" .. (#threads + 1),
      entityType = "note",
      entityId = "tea",
      passage = { quote = quote, before = "", after = "" },
      created = now,
      remarks = { { by = "usr_writer", name = "Writer", at = now, text = action.text } },
    })
    keep_threads(threads)
    return { status = "ok", thread = threads[#threads] }
  end
  for index, thread in ipairs(threads) do
    if thread.id == action.threadId then
      if action.act == "accept" then
        thread.proposed = nil
      elseif action.act == "dismiss" then
        table.remove(threads, index)
        keep_threads(threads)
        return { status = "ok" }
      elseif action.act == "remove" then
        -- Only whoever opened a thread removes it: this brain says so.
        if thread.remarks[1].by ~= "usr_writer" then
          return { status = "refused", reason = "Only who opened this thread, or an admin, removes it." }
        end
        table.remove(threads, index)
        keep_threads(threads)
        return { status = "ok" }
      elseif action.act == "answer" then
        table.insert(thread.remarks, { by = "usr_writer", name = "Writer", at = now, text = action.text })
      elseif action.act == "resolve" then
        thread.resolved = { by = "usr_writer", name = "Writer", at = now }
      elseif action.act == "reopen" then
        thread.resolved = nil
      elseif action.act == "attach" then
        thread.passage.quote = selected(action)
      end
      keep_threads(threads)
      return { status = "ok", thread = thread }
    end
  end
  return { status = "refused", reason = "There is no such thread." }
end

-- In a folder named stubborn, it does not stop when asked, nor when its
-- input closes: it is still there ten seconds later.
local stubborn = vim.fs.basename(folder) == "stubborn"

for line in io.stdin:lines() do
  keep(line)
  local command = vim.json.decode(line)
  if command.type == "answer" and command.id == 1 and command.yes then
    local file = assert(io.open(folder .. "/tea.md", "w"))
    file:write("# Tea\n\nFrom the brain.\n")
    file:close()
    send({
      type = "report",
      status = "synced",
      downloaded = { "tea.md" },
      uploaded = {},
      moved = {},
      deletedInBrain = {},
      trashed = {},
      notices = {},
      issues = {},
      localOnly = {},
    })
    send({ type = "state", state = "in-step" })
  elseif command.type == "sync" then
    -- What the test set up for this sync: files renamed or written, then a report.
    local next_file = folder .. "/.rizom-brain/next.json"
    local scripted = io.open(next_file)
    if scripted then
      local plan = vim.json.decode(scripted:read("*a"))
      scripted:close()
      os.remove(next_file)
      for _, move in ipairs(plan.renames or {}) do
        os.rename(folder .. "/" .. move.from, folder .. "/" .. move.to)
      end
      for path, text in pairs(plan.writes or {}) do
        local written = assert(io.open(folder .. "/" .. path, "w"))
        written:write(text)
        written:close()
      end
      send(vim.tbl_extend("force", {
        type = "report",
        status = "synced",
        downloaded = {},
        uploaded = {},
        moved = {},
        deletedInBrain = {},
        trashed = {},
        notices = {},
        issues = {},
        localOnly = {},
      }, plan.report or {}))
      -- What else the brain tells of then, such as that comments changed.
      for _, event in ipairs(plan.events or {}) do
        send(event)
      end
    end
  elseif command.type == "conflicts" or command.type == "settle" then
    -- The conflicts the test set up, in .rizom-brain/conflicts.json.
    local listed_file = folder .. "/.rizom-brain/conflicts.json"
    local listed = io.open(listed_file)
    local conflicts = listed and vim.json.decode(listed:read("*a")) or {}
    if listed then
      listed:close()
    end
    if command.type == "settle" then
      local left = {}
      for _, conflict in ipairs(conflicts) do
        if conflict.copy == command.copy then
          if command.keep == "mine" then
            local copy = assert(io.open(folder .. "/" .. conflict.copy))
            local mine = copy:read("*a")
            copy:close()
            local file = assert(io.open(folder .. "/" .. conflict.path, "w"))
            file:write(mine)
            file:close()
          end
          os.remove(folder .. "/" .. conflict.copy)
          send({ type = "settled", path = conflict.path, copy = conflict.copy, keep = command.keep, done = true })
        else
          table.insert(left, conflict)
        end
      end
      conflicts = left
      local out = assert(io.open(listed_file, "w"))
      out:write(vim.json.encode(conflicts))
      out:close()
    end
    send({ type = "conflicts", conflicts = conflicts, id = command.type == "conflicts" and command.id or nil })
  elseif (command.type == "shapes" or command.type == "template") and vim.fs.basename(folder) == "old" then
    send({ type = "refused", line = line })
  elseif command.type == "shapes" then
    send({ type = "shapes", id = command.id, status = "ok", types = { "note", "post" } })
  elseif command.type == "template" then
    if command.entityType == "note" or command.entityType == "post" then
      send({
        type = "template",
        id = command.id,
        status = "ok",
        content = "---\ntitle: " .. vim.json.encode(command.title) .. "\n---\n\n<!-- Write your content here -->\n",
        -- The brain's id for the title; here, punctuation and spaces made dashes.
        entryId = (command.title:lower():gsub("[%p%s]+", "-"):gsub("^-+", ""):gsub("-+$", "")),
        date = command.date,
      })
    else
      send({ type = "template", id = command.id, status = "unknown-type" })
    end
  elseif command.type == "publish" and vim.fs.basename(folder) == "old" then
    send({ type = "refused", line = line })
  elseif command.type == "publish" then
    -- post/draft.md is refused with the brain's reason; any other entry is published.
    if command.path == "post/clash.md" then
      -- Lost to a newer version in the brain: the brain's goes into the
      -- file, yours into Conflicts/, and the conflict is told.
      vim.fn.mkdir(folder .. "/Conflicts", "p")
      local mine = assert(io.open(folder .. "/post/clash.md")):read("*a")
      assert(io.open(folder .. "/Conflicts/post - clash 1.md", "w")):write(mine)
      local file = assert(io.open(folder .. "/post/clash.md", "w"))
      file:write("# Clash, the brain's\n")
      file:close()
      send({ type = "published", id = command.id, status = "conflict" })
      send({
        type = "conflicts",
        conflicts = { { path = "post/clash.md", copy = "Conflicts/post - clash 1.md", flavor = "text" } },
      })
    elseif command.path == "post/draft.md" then
      send({ type = "published", id = command.id, status = "refused", reason = "It has no cover image yet." })
    else
      send({ type = "published", id = command.id, status = "published", url = "https://brain.example/" .. command.path })
    end
  elseif (command.type == "question" or command.type == "approval") and vim.fs.basename(folder) == "old" then
    send({ type = "refused", line = line })
  elseif command.type == "question" then
    -- One answer to any question, with a source and a change it waits to make;
    -- a question that says "slow" waits a moment first.
    if command.question:find("slow", 1, true) then
      vim.uv.sleep(1500)
    end
    send({
      type = "reply",
      id = command.id,
      status = "ok",
      turn = {
        conversation = "ask-1",
        text = "You steep it.\nThree minutes.",
        sources = {
          { title = "Tea", path = "tea.md", excerpt = "Steep it." },
          { title = "On brewing", path = "post/brewing.md" },
          { title = "Tea Ceremonies", url = "https://yeehaa.io/essays/tea", address = "@yeehaa.io/post/tea" },
        },
        confirmations = { { id = "a1", summary = "Create a link to Tea?" } },
      },
    })
  elseif command.type == "approval" then
    send({
      type = "reply",
      id = command.id,
      status = "ok",
      turn = {
        conversation = command.conversation,
        text = command.confirmed and "Done: linked." or "Left as it is.",
        sources = {},
        confirmations = {},
      },
    })
  elseif (command.type == "brains" or command.type == "resolve") and vim.fs.basename(folder) == "old" then
    send({ type = "refused", line = line })
  elseif command.type == "brains" then
    -- The brains this one is connected with.
    send({
      type = "brains",
      id = command.id,
      status = "ok",
      brains = { { domain = "rizom.ai", name = "Rizom" }, { domain = "yeehaa.io", name = "Yeehaa" } },
    })
  elseif command.type == "resolve" then
    -- yeehaa.io shows its tea essay and no draft; slow.example does not answer.
    -- To an editor that can show text, yeehaa.io shares its pricing note, and
    -- the brain holds a copy of its kettle note.
    if command.readable and command.address == "@yeehaa.io/note/pricing" then
      send({ type = "resolved", id = command.id, status = "shared", title = "Pricing", text = "---\ntitle: Pricing\n---\nWhat we charge.\n" })
    elseif command.readable and command.address == "@yeehaa.io/note/kettle" then
      send({ type = "resolved", id = command.id, status = "copy", title = "Kettle", path = "@yeehaa.io/note/kettle.md", copyId = "yeehaa-io--note--kettle" })
    elseif command.address == "@yeehaa.io/post/tea" then
      send({ type = "resolved", id = command.id, status = "found", title = "Tea Ceremonies", url = "https://yeehaa.io/essays/tea" })
    elseif command.address:find("^@slow%.example/") then
      send({ type = "resolved", id = command.id, status = "not-answering" })
    else
      send({ type = "resolved", id = command.id, status = "not-found" })
    end
  elseif command.type == "search" and vim.fs.basename(folder) == "old" then
    send({ type = "refused", line = line })
  elseif command.type == "search" then
    -- Tea is found in tea.md, which the folder holds, and a post it does not;
    -- across brains, yeehaa.io finds an essay with a page and a note without
    -- one, slow.example does not answer and busy.example is busy.
    local found = {
      type = "found",
      id = command.id,
      status = "ok",
      entries = command.query:find("tea") and {
        { path = "tea.md", title = "Tea", entityType = "note", score = 0.9, excerpt = "Steep it", inVault = true },
        { path = "post/brewing.md", title = "On brewing", entityType = "post", score = 0.5, excerpt = "Brew", inVault = false },
      } or {},
    }
    if command.brains == "all" or command.brains == "yeehaa.io" then
      found.others = {
        {
          brain = "yeehaa.io",
          results = {
            { address = "@yeehaa.io/post/tea", title = "Tea Ceremonies", excerpt = "Whisk it", url = "https://yeehaa.io/essays/tea", score = 0.8 },
            { address = "@yeehaa.io/note/kettle", title = "Kettle", score = 0.4 },
          },
        },
      }
      found.notAnswering = command.brains == "all" and { "slow.example" } or {}
      found.busy = command.brains == "all" and { "busy.example" } or {}
    end
    send(found)
  elseif command.type == "related" and vim.fs.basename(folder) == "old" then
    -- A brain vault from before it could be asked refuses the line.
    send({ type = "refused", line = line })
  elseif command.type == "related" then
    -- What the brain relates to tea.md; any other file is the folder's only.
    -- Across brains, yeehaa.io holds an essay near it, slow.example does not
    -- answer and busy.example is busy; a brain vault in a folder named
    -- before is from before it could ask other brains, and says nothing of them.
    -- In a folder named across-late, other brains take a while.
    if command.brains and vim.fs.basename(folder) == "across-late" then
      vim.uv.sleep(700)
    end
    if command.path == "tea.md" then
      local answer = {
        type = "related",
        id = command.id,
        status = "ok",
        entries = {
          { path = "coffee.md", title = "Coffee", entityType = "note", distance = 0.2, inVault = true },
          { path = "post/brewing.md", title = "On brewing", entityType = "post", distance = 0.4, inVault = false },
        },
      }
      if command.brains and vim.fs.basename(folder) ~= "before" then
        answer.others = {
          {
            brain = "yeehaa.io",
            results = { { address = "@yeehaa.io/post/tea", title = "Tea Ceremonies", url = "https://yeehaa.io/essays/tea", score = 0.8 } },
          },
        }
        answer.notAnswering = { "slow.example" }
        answer.busy = { "busy.example" }
      end
      send(answer)
    else
      send({ type = "related", id = command.id, status = "not-in-brain" })
    end
  elseif (command.type == "comments" or command.type == "comment") and vim.fs.basename(folder) == "old" then
    send({ type = "refused", line = line })
  elseif (command.type == "comments" or command.type == "comment") and command.path ~= "tea.md" then
    -- Only tea.md is in the brain; any other file is the folder's only.
    send({ type = command.type == "comments" and "comments" or "commented", id = command.id, status = "not-in-brain" })
  elseif command.type == "comments" then
    send({
      type = "comments",
      id = command.id,
      status = "ok",
      threads = placed(accepted(kept_threads()), command.buffer),
      proposals = suggested(kept_threads(), command.buffer),
    })
  elseif command.type == "comment" then
    send(vim.tbl_extend("force", { type = "commented", id = command.id }, commented(command)))
  elseif command.type == "stop" and not stubborn then
    break
  end
end
if stubborn then
  vim.uv.sleep(10000)
end

send({ type = "state", state = "stopped" })
send({ type = "done", exitCode = 0 })
