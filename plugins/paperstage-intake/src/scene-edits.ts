/** Offset-preserving Markdown edits. The client and the tests run these with
 * OUTLINE_LOGIC, MODES_LOGIC and PLACING_LOGIC. No separate scene state. */
export const SCENE_EDITS: string = String.raw`
function spliceAt(source, start, end, replacement) {
  return source.slice(0, start) + replacement + source.slice(end);
}
// A title, caption, short paragraph or list item can be edited directly. Match
// its whole line on the right face. Don't guess at duplicate or complex blocks.
function captionSpan(source, where, words) {
  const part = partAt(source, where);
  if (!part) return null;
  const normalize = (s) => s.replace(/\s+/g, ' ').trim().replace(/[“”]/g, '"').replace(/[’‘]/g, "'");
  const wanted = normalize(words);
  let start = part.start, match = null, fence = '', comment = false, note = false;
  for (const line of source.slice(start, part.end).split('\n')) {
    const at = start;
    start += line.length + 1;
    if (fence) { if (line.trim().startsWith(fence)) fence = ''; continue; }
    const mark = /^\s*(\x60{3,}|~{3,})/.exec(line);
    if (mark) { fence = mark[1]; continue; }
    if (comment || line.includes('<!--')) { comment = !line.includes('-->'); continue; }
    note = /^>\s*note:/i.test(line) || (note && /^>/.test(line));
    if (note || !wanted || normalize(plainLine(line)) !== wanted) continue;
    if (match) return null;
    const prefix = /^\s*(?:#{1,6}\s+|[-*+>]\s+|\d+[.)]\s+)?/.exec(line)[0];
    match = { start: at + prefix.length, end: at + line.trimEnd().length };
  }
  return match;
}
function extraWords(source, step, kind, words, nextBeat) {
  const screen = step.s;
  const part = partAt(source, { screen, face: step.face, detail: -1 });
  if (!part || !words.trim()) return null;
  let at = part.end, prefix = '';
  if (kind === 'idea' || kind === 'detail') {
    at = screenBounds(source, screen).end;
    prefix = kind === 'idea' ? '## ' : (screen === 0 ? '## More\n\n' : '') + '### ';
  } else if (kind === 'reveal') {
    prefix = '<!-- .place: bottom beat="' + nextBeat + '" -->\n\n';
  } else if (kind === 'counter') {
    if (!screen || BACK_LINE.test(directionText(source.slice(part.start, bodyOf(source,screen).end))) || part.back) {
      at = screenBounds(source, screen).end;
      prefix = '## Another side\n\n<!-- .screen: role="counter" -->\n\nWhat if the opposite were true?\n\n<!-- .back -->\n\n';
    } else {
      source = setScreenAttrs(source, part.start, { role: 'counter' }).text;
      at = bodyOf(source, screen).end;
      prefix = '<!-- .back -->\n\n';
    }
  } else return null;
  const end = source.slice(0, at).trimEnd().length;
  const insert = (end ? '\n\n' : '') + prefix + words.trim();
  const tail = source.slice(at);
  return { text: source.slice(0,end) + insert + (tail ? '\n\n' + tail : '\n'), caret: end + insert.length };
}
// Assign names only to the pictures that need them. Apply replacements from
// right to left so a newly named picture can't shift the other one's offsets.
function namePictures(source, lines) {
  const taken = new Set(actorsIn(source, 0, source.length, null).map(actor => actor.id));
  const changes = [];
  const names = lines.map(line => {
    const actor = readActor(line.source);
    if (actor.id) return actor.id;
    let id = 'picture';
    for (let i = 2; taken.has(id); i++) id = 'picture-' + i;
    taken.add(id);
    changes.push({ ...line, value: poseFields(line.source, {id}) });
    return id;
  });
  for (const line of changes.sort((a,b) => b.start - a.start)) source = spliceAt(source,line.start,line.end,line.value);
  return { source, names };
}
function connectPictures(source, step, a, b, keep) {
  if (!a || !b || a.start === b.start || step.recall !== undefined) return null;
  const { source: named, names: [from,to] } = namePictures(source, [a,b]);
  if (from === to || ![from,to].every(id => typeof id === 'string' && /^[\w-]+$/.test(id))) return null;
  const part = partAt(named,{screen:step.s,face:step.face,detail:-1});
  if (!part) return null;
  const end = named.slice(0, part.end).trimEnd().length;
  const thread = '\n\n<!-- .thread: from="' + from + '" to="' + to + '" straight' + (step.beat ? ' beat="' + step.beat + '"' : '') + (keep ? ' keep' : '') + ' -->';
  return { text: spliceAt(named,end,end,thread + (named[end] === '\n' ? '' : '\n')), caret:end+thread.length };
}
// Keep through an inclusive screen. The first screen after it takes the
// picture off. Don't remove authored beat-specific or back-face cues.
function throughScreen(source, line, last) {
  const home = screenAt(source,line.start).screen;
  if (last < home || !screenBounds(source,last)) return null;
  const {source:named,names:[id]} = namePictures(source,[line]);
  if (typeof id !== 'string' || !/^[\w-]+$/.test(id)) return null;
  const actor = actorAt(named,line.start);
  let result = spliceAt(named,actor.start,actor.end,writeActor(actor.source,{keep:true,leave:null}));
  const masked = directionText(result);
  const next = actorsIn(result,line.start+1,result.length,null).find(a=>a.id === id);
  const limit = next?.start ?? result.length;
  for (const cue of masked.matchAll(REMOVE_LINE)) {
    if (cue.index <= line.start || cue.index >= limit || cue[1] !== id || cue[2].trim()) continue;
    const where = screenAt(result, cue.index);
    if (where.screen <= home || where.face || where.detail >= 0) continue;
    // Remove the direction's own line, not the blank line before the caption.
    const end = cue.index + cue[0].length;
    const newline = result[cue.index - 1] === '\n' && (!result[end] || result[end] === '\n');
    result = spliceAt(result, cue.index - Number(newline), end, '');
    break;
  }
  const following = screenBounds(result,last+1);
  if (following && (!next || screenAt(masked,next.start).screen>last)) {
    const lineEnd = result.indexOf('\n',following.start);
    const spot = lineEnd<0 ? result.length : lineEnd;
    result = spliceAt(result,spot,spot,'\n<!-- .remove: '+id+' -->');
  }
  return result;
}
`;
