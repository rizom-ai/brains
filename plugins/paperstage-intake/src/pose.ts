/** Source edits shared by pointer, touch and keyboard placement. Offsets refer
 * to the original Markdown, including the directions the Words view hides. */
export const POSE_LOGIC: string = String.raw`
// Change only the requested fields. An alt may itself contain attribute-like
// text, and a bare change target may be named e.g. "left" or "width".
function poseFields(source, fields) {
  const rest = new Map(Object.entries(fields));
  const changed = source.replace(/([\w-]+)=(?:"[^"]*"|'[^']*')/g, (token, key) => {
    if (!rest.has(key)) return token;
    const value = rest.get(key);
    rest.delete(key);
    return key + '="' + value + '"';
  });
  const extra = [...rest].map(([key, value]) => ' ' + key + '="' + value + '"').join('');
  return changed.replace(/\s*-->$/, (end) => extra + end);
}
// The declaration owns the entrance. Later steps are local to a screen
// and side, even when the picture first appeared several screens ago.
function placePose(text, found, step, fields) {
  const actor = readActor(found.source);
  const where = screenAt(text, found.start);
  const same = where.screen === step.s && where.face === step.face;
  const initial = same && (Number(actor.beat) || 0) >= step.beat;
  const part = partAt(text, { screen: step.s, face: step.face, detail: -1 });
  if (!part || where.detail >= 0) return null;
  let name = actor.id;
  let declaration = found.source;
  if (!initial && !name) {
    const used = new Set([...text.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]));
    const base = (actor.src || 'picture').replace(/[^\w-]+/g, '-');
    name = base;
    for (let n = 2; used.has(name); n++) name = base + '-' + n;
    declaration = poseFields(declaration, { id: name });
  }
  const body = directionText(text).slice(part.start, part.end);
  const cues = [...body.matchAll(/<!--\s*\.change:\s*([^\s=]+)\s+([\s\S]*?)-->/g)];
  const cue = name && cues.findLast((m) => m[1] === name && (Number(readActor(m[2]).beat) || 0) === step.beat);
  let start = found.start, end = found.end, next;
  if (cue) {
    start = part.start + cue.index;
    end = start + cue[0].length;
    next = poseFields(text.slice(start, end), fields);
  } else if (initial) {
    next = poseFields(declaration, fields);
  } else {
    // Insert beside the declaration, or before the new face's first words.
    // Never split a paragraph or append to a detail or a speaker note.
    const heading = !part.back && /^(?:#{1,2}[ \t].*|-{3,}[ \t]*)(?:\n|$)/.exec(body);
    const spot = part.start + (heading ? heading[0].length : 0);
    start = end = same ? found.end : spot;
    const beat = step.beat ? ' beat="' + step.beat + '"' : '';
    const line = poseFields('<!-- .change: ' + name + beat + ' -->', fields);
    next = same ? '\n' + line : (part.back || text[start - 1] !== '\n' ? '\n' : '') + line + '\n';
  }
  let value = text.slice(0, start) + next + text.slice(end);
  const shift = declaration.length - found.source.length;
  if (shift) value = value.slice(0, found.start) + declaration + value.slice(found.end);
  const actorStart = found.start + (start < found.start ? next.length - (end - start) : 0);
  return { text: value, actorStart, caret: start + shift + next.indexOf('-->') };
}
function percent(value, min = 0) {
  return Math.round(Math.min(100, Math.max(min, value)) * 10) / 10;
}
function picturePivot(pivot = 'center') {
  if (pivot.includes('%')) return pivot.split(/\s+/).map(parseFloat);
  return [pivot.endsWith('left') ? 0 : pivot.endsWith('right') ? 100 : 50,
    pivot.startsWith('top') ? 0 : pivot.startsWith('bottom') ? 100 : 50];
}
`;
