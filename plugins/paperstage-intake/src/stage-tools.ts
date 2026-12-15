/** The strip reads the player's resolved lifetimes, including turns, explicit
 * removals and parent bounds. No copied timeline is saved with the outline. */
export function layerStrip(): string {
  return `<details class="ps-life" data-lifetime><summary>Layers <span data-life-count></span><small>When pictures appear and move</small></summary><div data-rails></div><p>Line: on stage &nbsp; ◆ Change &nbsp; │ Current step</p></details>`;
}

export function lensTools(): string {
  return `<div class="ps-lens"><div data-magnify hidden><button type="button" data-out aria-label="Zoom out">−</button><button type="button" data-fit-stage title="Fit stage">100%</button><button type="button" data-in aria-label="Zoom in">+</button><button type="button" data-pan aria-pressed="false">Pan</button></div><button type="button" data-expand aria-pressed="false" aria-label="Expand stage" title="Expand stage"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6"/></svg></button></div>`;
}

export const STAGE_TOOLS: string = String.raw`
  const lifetime=form.querySelector('[data-lifetime]'), rails=form.querySelector('[data-rails]');
  let lifePlayer=null, lifeRows=[];
  const drawTracks=()=>{
    const p=player();
    if(!p || !stageShown())return;
    const layers=p.layers.filter(l=>l.kind==='actor' && isFinite(l.on));
    // Start with the cutouts that actually change, above the scenery.
    layers.sort((a,b)=>(b.poses?.length??0)-(a.poses?.length??0));
    lifetime.hidden=!layers.length;
    lifetime.querySelector('[data-life-count]').textContent=String(layers.length);
    if(!lifetime.open || !layers.length){
      if (lifePlayer) { lifePlayer=null; lifeRows=[]; rails.replaceChildren(); }
      return;
    }
    if(lifePlayer!==p){
      lifePlayer=p;lifeRows=[];
      const row=document.createElement('div');row.className='ps-life__head';
      const corner=document.createElement('strong');corner.textContent='Steps';row.append(corner);
      rails.style.setProperty('--slots',String(p.steps.length));
      const labels=p.steps.map((step,i)=>{
        const b=document.createElement('button');b.type='button';b.dataset.goto=String(i);
        b.textContent=String(i+1);b.title=labelOf(step.s)+' · Step '+(step.beat+1)+(step.face?' · Back':'');
        b.setAttribute('aria-label','Go to '+b.title);row.append(b);return b;
      });
      rails.replaceChildren(row);
      for(const layer of layers){
        const track=document.createElement('div');
        const label=document.createElement('button');label.type='button';label.className='ps-life__name';
        const desc=layerLabel(layer);
        label.textContent=desc;label.title=desc+' · step '+(layer.on+1)+' to '+layer.off;
        const bar=document.createElement('button');bar.type='button';bar.className='ps-life__bar';
        bar.style.gridColumn=(layer.on+2)+' / '+(layer.off+2);
        bar.setAttribute('aria-label',label.title);
        const changes=(layer.poses??[]).slice(1);
        for(const move of changes){
          const mark=document.createElement('i');mark.style.left=(move.step-layer.on+.5)*100/(layer.off-layer.on)+'%';
          mark.title='Change at step '+(move.step+1);bar.append(mark);
        }
        const choose=(at,direct)=>{
          const line=sourceFor(layer);if(!line)return;
          if(at!==p.position)goTo(p.steps[at].s,at);
          pickPicture(line,direct);
          if(direct)handles.focus({preventScroll:true});
        };
        label.onclick=()=>choose(Math.min(layer.off-1,Math.max(layer.on,p.position)),false);
        bar.onclick=(event)=>{
          const box=bar.getBoundingClientRect();
          const offset=event.detail?Math.floor((event.clientX-box.left)*(layer.off-layer.on)/box.width):0;
          choose(Math.max(layer.on,Math.min(layer.off-1,layer.on+offset)),true);
        };
        track.append(label,bar);rails.append(track);lifeRows.push({track,layer});
      }
      for(const b of labels)b.onclick=()=>{const at=Number(b.dataset.goto);goTo(p.steps[at].s,at);};
    }
    rails.style.setProperty('--current',p.position);
    for(const b of rails.querySelectorAll('[data-goto]'))b.setAttribute('aria-current',String(Number(b.dataset.goto)===p.position));
    for(const {track,layer} of lifeRows){
      track.classList.toggle('is-selected',layer.node.classList.contains('is-picked'));
      track.classList.toggle('is-standing',layer.on<=p.position && p.position<layer.off);
    }
  };
  lifetime.ontoggle=()=>{
    drawTracks();
    if(lifetime.open){
      const b=rails.querySelector('[aria-current="true"]');
      if(b)rails.scrollLeft=Math.max(0,b.offsetLeft-rails.clientWidth*.65);
    }
  };
  afterInspect.push(drawTracks);
  const feedback=form.querySelector('[data-example-copy]');
  let tipsOff=false;
  try { tipsOff=localStorage.getItem('paperstage-hide-tips')==='yes'; } catch {}
  const guideMessage=(message, replay=false)=>{
    feedback.hidden=false;
    feedback.replaceChildren(document.createTextNode(message+' '));
    if(replay){
      const b=document.createElement('button');b.type='button';b.textContent='Replay the change';
      b.onclick=()=>{if(player() && previousMove?.position===player().position)previewArrival();};feedback.append(b);
    }
    const dismiss=document.createElement('button');dismiss.type='button';dismiss.textContent='×';dismiss.setAttribute('aria-label','Dismiss tip');
    dismiss.onclick=()=>{
      if (lesson || replay) {
        tipsOff=true;
        try { localStorage.setItem('paperstage-hide-tips','yes'); } catch {}
      }
      feedback.hidden=true;
      clearGuide();
    };
    feedback.append(dismiss);
  };
  let lesson=null;
  const clearGuide=()=>{lesson?.node?.classList.remove('is-invited');lesson=null;};
  const teachFirstEdit=()=>{
    clearGuide();
    if (tipsOff) { feedback.hidden=true; return; }
    const small=stageActors().filter(l=>l.node.getBoundingClientRect().width<watch.clientWidth*.55 && !l.parent).sort((a,b)=>(b.off-b.on)-(a.off-a.on));
    const actor=small.find(l=>l.name && player().layers.some(t=>t.kind==='thread' && t.state==='on' && t.ends.includes(l.name))) ?? small[0];
    lesson={node:actor?.node,position:player()?.position};
    if(!actor || !stageShown())return guideMessage(onPhone()?'On Stage, tap words or drag a picture to edit your copy.':'Drag a picture or double-click words to edit your copy.');
    actor.node.classList.add('is-invited');
    const name=layerLabel(actor).replace(/^(?:a|an|the) /i,'');
    const target=name.length<=22?'the '+name:'the outlined picture';
    guideMessage('Move '+target+'. '+(actor.name && player().layers.some(t=>t.kind==='thread' && t.state==='on' && t.ends.includes(actor.name))?'Watch the threads follow.':'Drag it anywhere on stage.'));
  };
  const previewArrival=()=>{
    const p=player(),pos=p?.position;
    if(!pos || p.detail!=null)return;
    stopShowing();
    p.go(pos-1,{animate:false});settleStage(p);
    p.go(pos,{animate:true});
    settleHandles();
  };
  const guideMoved=(changed)=>{
    const teach=!!lesson;
    clearGuide();
    // Never insert a new row above the canvas on pointer-up: the picture
    // would appear to jump even though its registration is still correct.
    if (!tipsOff && (teach || !feedback.hidden)) {
      guideMessage(changed?'Earlier steps are unchanged.':'Press Play to see your picture in motion.',changed);
    }
  };
  const updateTools=()=>{
    if (lesson && edited && !previousMove) { clearGuide(); feedback.hidden=true; }
    if (lesson && !gesture && !edited && stageShown() && (!lesson.node?.isConnected || lesson.position!==player()?.position)) {
      if (lesson.position===player()?.position || !lesson.node) teachFirstEdit();
      else {clearGuide();feedback.hidden=true;}
    }
    if(feedback.querySelectorAll('button').length>1 && (previousMove?.position!==player()?.position || previousMove?.after!==text.value)) feedback.hidden=true;
    drawTracks();
  };
  // A magnifier for precision work. Only in expanded mode do two fingers
  // control the camera; in the normal editor a pinch still sizes a picture.
  const expand=form.querySelector('[data-expand]'), lens=form.querySelector('[data-magnify]');
  const hand=lens.querySelector('[data-pan]'), fitStage=lens.querySelector('[data-fit-stage]');
  let zoomLevel=1,panX=0,panY=0,panMode=false;
  const lensPoints=new Map();
  const setLens=(level,x=watch.clientWidth/2,y=watch.clientHeight/2,dx=0,dy=0)=>{
    const next=Math.min(4,Math.max(1,level));
    panX=Math.max(watch.clientWidth*(1-next),Math.min(0,x+(panX-x)*next/zoomLevel+dx));
    const stageHeight=onPhone() ? watch.clientWidth*9/16 : watch.clientHeight;
    const spare=watch.clientHeight-stageHeight*next;
    panY=spare>0 ? spare/2 : Math.max(spare,Math.min(0,y+(panY-y)*next/zoomLevel+dy));
    zoomLevel=next;
    stage.style.scale=lens.hidden?'':String(next);stage.style.translate=lens.hidden?'':panX+'px '+panY+'px';
    stage.style.setProperty('--ps-lens',String(next));
    fitStage.textContent=Math.round(next*100)+'%';
    player()?.routeThreads();frameHandles();
  };
  const expandStage=(on)=>{
    finishMove(false);closeSheets();closePicture();
    form.classList.toggle('is-wide',on);lens.hidden=!on;
    expand.setAttribute('aria-pressed',String(on));
    expand.setAttribute('aria-label',on?'Exit expanded stage':'Expand stage');
    expand.title=expand.getAttribute('aria-label');
    hand.setAttribute('aria-pressed','false');panMode=false;panning=false;lensPoints.clear();
    setLens(1);
    if (on && onPhone() && window.innerHeight>window.innerWidth) setLens(1.5);
    requestAnimationFrame(()=>{setLens(zoomLevel);settleHandles();});
  };
  expand.onclick=()=>expandStage(lens.hidden);
  hand.onclick=()=>{panMode=!panMode;hand.setAttribute('aria-pressed',String(panMode));};
  fitStage.onclick=()=>setLens(1);
  lens.querySelector('[data-in]').onclick=()=>setLens(zoomLevel+.5);
  lens.querySelector('[data-out]').onclick=()=>setLens(zoomLevel-.5);
  const lensPair=()=>{
    const [a,b=a]=lensPoints.values();
    const r=watch.getBoundingClientRect();
    return {x:(a.x+b.x)/2-r.left,y:(a.y+b.y)/2-r.top,d:Math.hypot(a.x-b.x,a.y-b.y)};
  };
  let panning=false;
  window.addEventListener('pointerdown',event=>{
    if(lens.hidden || !watch.contains(event.target) || event.button!==0 || tying)return;
    if(!lensPoints.size && event.target.closest('button,textarea,a'))return;
    lensPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(!panMode && lensPoints.size===1 && !(zoomLevel>1 && !pictureAt(event.clientX,event.clientY)))return;
    panning=true;swipe=null;tapped=null;
    finishMove(false);
    event.preventDefault();event.stopImmediatePropagation();
    for(const id of lensPoints.keys())if(watch.isConnected)watch.setPointerCapture(id);
  },true);
  window.addEventListener('pointermove',event=>{
    if(!lensPoints.has(event.pointerId))return;
    const a=lensPair();lensPoints.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(!panning)return;
    event.stopPropagation();
    const b=lensPair();setLens(zoomLevel*(a.d?b.d/a.d:1),a.x,a.y,b.x-a.x,b.y-a.y);
  },true);
  for(const kind of ['pointerup','pointercancel'])window.addEventListener(kind,event=>{
    if(!lensPoints.delete(event.pointerId))return;
    if(panning)event.stopPropagation();
    if(!lensPoints.size)panning=false;
  },true);
  window.addEventListener('keydown',event=>{
    if(event.key==='Escape' && !lens.hidden && !gesture && !picked && !playing && !cues.open && !inlineField && !panels.some(isOpen))expandStage(false);
  },true);
  window.addEventListener('resize',()=>{if(!lens.hidden)setLens(zoomLevel);});
  new ResizeObserver(()=>{if(!lens.hidden)setLens(zoomLevel);}).observe(watch);
`;
