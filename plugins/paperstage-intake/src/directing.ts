import { SCENE_EDITS } from "./scene-edits";

const additions = [
  ["idea", "A new idea", "Start a screen after this one", "01"],
  ["reveal", "Reveal something", "Bring in words on the next step", "+1"],
  ["picture", "Add a picture", "Browse cutouts or draw one", "✳"],
  ["connect", "Connect two pictures", "Draw a thread that follows them", "○─○"],
  ["counter", "Show the counterargument", "Turn the screen over", "↶"],
  ["detail", "Add optional detail", "Let readers choose to go deeper", "↳"],
];

export function directingTools(): string {
  return `<dialog class="ps-cues" id="ps-cues" aria-labelledby="ps-cues-title"><header><h2 id="ps-cues-title">Add to your talk</h2><button type="button" data-dismiss aria-label="Close">×</button></header>
<div data-options>${additions.map(([id, label, sub, icon]) => `<button type="button" data-action="${id}"><i aria-hidden="true">${icon}</i><span>${label}<small>${sub}</small></span></button>`).join("")}</div>
<div data-compose hidden><label data-prompt><span></span><input class="ps-field" maxlength="500" autocomplete="off"></label>
<div data-ends hidden><label>From<select class="ps-field"></select></label><label>To<select class="ps-field"></select></label></div>
<p role="status" data-cue-help></p><footer><button type="button" class="ps-btn ps-btn--quiet" data-options-back>Back</button><button type="button" class="ps-btn ps-btn--primary" data-apply>Add</button></footer></div></dialog>`;
}

export const DIRECT_SCRIPT: string = String.raw`
${SCENE_EDITS}
  const cues = form.querySelector('#ps-cues');
  const optionsBox = cues.querySelector('[data-options]'), composeBox = cues.querySelector('[data-compose]');
  const cueTitle = cues.querySelector('h2'), promptBox = cues.querySelector('[data-prompt]');
  const cueInput = promptBox.querySelector('input'), endsBox = cues.querySelector('[data-ends]');
  const [firstEnd,secondEnd] = endsBox.querySelectorAll('select');
  const cueHelp = cues.querySelector('[data-cue-help]'), applyCue = cues.querySelector('[data-apply]');
  const stageActors = () => player()?.layers.filter(l=>l.kind==='actor' && l.state==='on') || [];
  const layerLabel = (l) => l.body.querySelector(':scope > img:not([hidden])')?.alt || l.name || 'Picture';
  const cueNames = {idea:'New screen title',reveal:'Words to reveal',counter:'What would someone object to?',detail:'Detail title',connect:'Connect two pictures'};
  let chosenAction = '', ends = [];
  const offerChoices = () => {
    cueTitle.textContent = 'Add to your talk';
    optionsBox.hidden = false;
    composeBox.hidden = true;
    const first = optionsBox.querySelector('[data-action="idea"]');
    if (cues.open) first.focus();
  };
  const offerAction = (action,selected) => {
    if (action === 'picture') { cues.close(); openSheet(drawer); return; }
    chosenAction = action;
    composeBox.hidden = false;
    optionsBox.hidden = true;
    const connect = action === 'connect';
    endsBox.hidden = !connect;
    promptBox.hidden = connect;
    cueInput.value = '';
    const title = optionsBox.querySelector('[data-action="'+action+'"] span');
    cueTitle.textContent = title.firstChild.textContent;
    promptBox.querySelector('span').textContent = cueNames[action];
    cueHelp.textContent = {idea:'A new screen follows this one.',reveal:'Appears at the bottom on the next step of this side.',counter:'The reverse side is revealed on a turn.',detail:'A new heading opens a place for your extra words.',connect:'Or drag the thread handle on a selected picture to another.'}[action];
    applyCue.textContent = connect ? 'Connect' : 'Add';
    applyCue.disabled = false;
    if (connect) {
      ends = stageActors().sort((a,b)=>a.node.clientWidth-b.node.clientWidth);
      for(const field of [firstEnd,secondEnd])field.replaceChildren(...ends.map((l,i)=>new Option((i+1)+'. '+layerLabel(l),String(i))));
      firstEnd.selectedIndex = Math.max(0,ends.findIndex(l=>l.node===selected));
      secondEnd.selectedIndex = firstEnd.selectedIndex ? 0 : 1;
      if(ends.length<2){cueHelp.textContent='Add two pictures to this step first.';applyCue.disabled=true;}
      firstEnd.focus();
    } else cueInput.focus();
  };
  const addMenu = (action) => {
    const selected = pickedActor();
    closeSheets(); closePicture();
    offerChoices();
    cues.showModal();
    addPicture.setAttribute('aria-expanded','true');
    if(action)offerAction(action,selected);
    else optionsBox.querySelector('[data-action]').focus();
  };
  addPicture.addEventListener('click',()=>addMenu());
  cues.addEventListener('close',()=>{
    addPicture.setAttribute('aria-expanded','false');
    resumePreview();
  });
  cues.querySelector('[data-dismiss]').onclick = () => cues.close();
  cues.onclick = (event) => {
    if (event.target !== cues) return;
    const box=cues.getBoundingClientRect();
    if(event.clientX<box.left || event.clientX>box.right || event.clientY<box.top || event.clientY>box.bottom)cues.close();
  };
  cues.querySelector('[data-options-back]').onclick = offerChoices;
  optionsBox.onclick = (event) => {
    const choice = event.target.closest('[data-action]');
    if(choice)offerAction(choice.dataset.action);
  };
  cues.addEventListener('keydown',(event)=>{
    event.stopPropagation();
    if(event.key==='Enter' && event.target===cueInput && !event.isComposing){event.preventDefault();applyCue.click();}
  });
  const joinLayers = (a,b) => {
    const p = player();
    if (!p || !a || !b || a===b || ![a,b].every(l=>p.layers.includes(l) && l.state==='on')) return 'Choose two different pictures on this step.';
    if(a.name && b.name && p.layers.some(l=>l.kind==='thread' && l.state==='on' && l.ends.includes(a.name) && l.ends.includes(b.name))) return 'Those pictures are already connected.';
    const pos=p.position, step=p.step;
    const lasts = (l) => p.steps.some((s,i)=>i>=pos && i<l.off && s.s!==step.s);
    const done=connectPictures(text.value,step,sourceFor(a),sourceFor(b),lasts(a)&&lasts(b));
    if(!done)return 'These pictures cannot be connected here.';
    closePicture();
    rewrite(done.text,done.caret);
    goTo(step.s,pos);
    return '';
  };
  applyCue.onclick = () => {
    const p=player(), step=p?.step;
    if(!step)return;
    if(chosenAction==='connect') {
      const issue=joinLayers(ends[firstEnd.selectedIndex],ends[secondEnd.selectedIndex]);
      if(issue) {cueHelp.textContent=issue;return;}
      cues.close();return;
    }
    const value=cueInput.value.trim();
    if(!value || /<!--|^#{1,6}\s|^-{3,}$/.test(value)){cueHelp.textContent='Enter a line of words without a heading or direction.';cueInput.focus();return;}
    const beat=1+Math.max(...p.steps.filter(s=>s.s===step.s && s.face===step.face).map(s=>s.beat));
    const detail=chosenAction==='detail';
    const title=detail ? value+'\n\nAdd your supporting detail here.' : value;
    const done=extraWords(text.value,step,chosenAction,title,beat);
    if(!done)return;
    cues.close();
    rewrite(done.text,done.caret);
    const where=screenAt(done.text,done.caret);
    const position=player().steps.findLastIndex(s=>s.s===where.screen && s.face===where.face && s.recall===undefined);
    goTo(where.screen,position);
    if(detail){
      const start=done.caret-'Add your supporting detail here.'.length;
      if(!lens.hidden)expandStage(false);
      toWrite(start,true);
      requestAnimationFrame(()=>{const field=fieldNow();field.focus();field.setSelectionRange(placeIn(start),placeIn(done.caret));reveal(start);});
    } else if(chosenAction==='reveal' || chosenAction==='counter')previewArrival();
  };
  const holdUntil = inspector.querySelector('[data-hold]');
  const fillLifetime = () => {
    if(!picked || inspector.hidden || !player())return;
    const p=player(), home=screenAt(text.value,picked.start).screen;
    const l=p.layers.find(l=>l.kind==='actor' && l.node.classList.contains('is-picked'));
    const choices=[new Option('Choose last screen…','')];
    if(l && !(l.turns && !l.face))for(let i=home;i<p.screens.length;i++){
      const screen=p.screens[i];
      if(i>home && (screen.clear || (l.parent && l.parent.off<=screen.arrival) || (l.name && p.layers.some(other=>other!==l && other.name===l.name && other.screen===i))))break;
      if(screen.arrival!==undefined)choices.push(new Option(screenNumber(i)+' · '+labelOf(i),String(i)));
    }
    holdUntil.replaceChildren(...choices);
    holdUntil.parentElement.hidden=choices.length<3;
    if(l && readActor(picked.source).keep && !l.leave)holdUntil.value=String(p.steps[l.off-1]?.s);
  };
  afterInspect.push(fillLifetime);
  holdUntil.onchange=()=>{
    if(!picked || !holdUntil.value)return;
    const source=throughScreen(text.value,picked,Number(holdUntil.value));
    if(!source || source===text.value)return;
    const pos=player().position, s=player().step.s;
    closePicture();rewrite(source,screenHome(source,s));goTo(s,pos);
  };
  // Inline changes edit only an unambiguous source line. Keep Markdown emphasis
  // visible while editing, and don't replace the original line until commit.
  let inlineField = null;
  const editLine = (block) => {
    const p=player(); if(!p || !block || inlineField || !stage.contains(block))return;
    const layer=p.layers.find(l=>l.kind!=='actor' && l.node.contains(block));
    const where={screen:layer?.screen??p.step.s,face:layer?.face??p.step.face,detail:p.detail??-1};
    const span=captionSpan(text.value,where,block.textContent);
    if(!span){
      if(!lens.hidden)expandStage(false);
      return toWrite(wordsAt(text.value,where.screen,block.textContent),true);
    }
    closePicture();
    const box=block.getBoundingClientRect(), bounds=watch.getBoundingClientRect();
    const input=document.createElement('textarea');
    input.className='ps-inline';input.setAttribute('aria-label','Edit this line · Enter to apply, Escape to cancel');
    input.value=text.value.slice(span.start,span.end);
    const width=Math.min(bounds.width-12,Math.max(box.width+26,Math.min(340,bounds.width*.82)));
    const height=Math.min(bounds.height-12,Math.max(74,box.height+28));
    input.style.width=width+'px';input.style.height=height+'px';
    input.style.left=Math.max(6,Math.min(bounds.width-width-6,box.left-bounds.left+(box.width-width)/2))+'px';
    input.style.top=Math.max(6,Math.min(bounds.height-height-6,box.top-bounds.top-10))+'px';
    const original=text.value, pos=p.position, detail=p.detail;
    const finish=(save)=>{
      if(inlineField!==input)return;
      inlineField=null;
      resumePreview();
      const value=input.value.trim().replace(/[\r\n]+/g,' ');
      input.remove();
      if(!save || !value || original!==text.value || value===original.slice(span.start,span.end))return;
      edit(span.start,span.end,value,span.start+value.length);
      goTo(p.steps[pos].s,pos);
      if(detail!=null){detailOpen=detail;showStage(false);}
    };
    input.onblur=()=>finish(true);
    input.onkeydown=(event)=>{
      event.stopPropagation();
      if(!event.isComposing && ['Enter','Escape'].includes(event.key)) {event.preventDefault();finish(event.key==='Enter');}
    };
    inlineField=input;watch.append(input);input.focus({preventScroll:true});input.select();
  };
  stage.addEventListener('dblclick',(event)=>{
    if(event.target.closest('a,button,summary,.ps-actor'))return;
    const block=event.target.closest('h1,h2,h3,h4,p,li,figcaption');
    if(block){event.preventDefault();event.stopPropagation();editLine(block);}
  },true);
  // A small pull-tab makes the same connection as the two keyboard selectors.
  const pin=handles.querySelector('[data-tie]');
  const wire=watch.querySelector('[data-wire]');
  let tying=null;
  const untie=()=>{
    if(!tying)return;
    tying.target?.classList.remove('is-receiving');
    tying=null;wire.hidden=true;
    resumePreview();
  };
  pin.onpointerdown=(e)=>{
    if(e.button!==0 || tying || gesture || !pickedActor())return;
    e.stopPropagation(); e.preventDefault();
    const b=watch.getBoundingClientRect();
    tying={id:e.pointerId,actor:pickedActor(),x:e.clientX,y:e.clientY};
    wire.style.left=e.clientX-b.left+'px';wire.style.top=e.clientY-b.top+'px';
    pin.setPointerCapture(e.pointerId);
  };
  pin.onpointermove=(e)=>{
    if(!tying || e.pointerId!==tying.id)return;
    const dx=e.clientX-tying.x,dy=e.clientY-tying.y;
    if(Math.hypot(dx,dy)<5 && wire.hidden)return;
    wire.hidden=false;
    wire.style.width=Math.hypot(dx,dy)+'px';wire.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
    tying.target?.classList.remove('is-receiving');
    tying.target=pictureAt(e.clientX,e.clientY);
    if(tying.target!==tying.actor)tying.target?.classList.add('is-receiving');
  };
  pin.onpointerup=(e)=>{
    if(!tying || e.pointerId!==tying.id)return;
    const start=tying.actor, end=tying.target, click=wire.hidden;
    untie();
    if(click)return addMenu('connect');
    const layer=(node)=>stageActors().find(l=>l.node===node);
    const issue=joinLayers(layer(start),layer(end));
    if(issue)guideMessage(issue);
  };
  pin.onlostpointercapture=pin.onpointercancel=untie;
  pin.onclick=(event)=>{if(!event.detail)addMenu('connect')};
  window.addEventListener('keydown',event=>{if(tying && event.key==='Escape')untie();},true);
`;
