// Only numerical geometry is generated here. Titles and links come from
// the server's public index. Distance along a fibre has no semantic meaning.
export const BRANCH_SCRIPT: string = String.raw`
  const NS = 'http://www.w3.org/2000/svg';
  function shape(parent, tag, attrs) {
    const el = document.createElementNS(NS,tag);
    for(const [key,value] of Object.entries(attrs)) el.setAttribute(key,value);
    parent.append(el);
    return el;
  }
  function ink(seed) {
    const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
    const roll = () => random()*2-1;
    function strand(group, start, a, b, end, fibres, spread, twigs=0) {
      const [dx,dy]=[end[0]-start[0],end[1]-start[1]];
      const phi=Math.atan2(dy,dx), steps=Math.ceil(Math.hypot(dx,dy)/5)+4;
      for(let k=0;k<fibres;k++) {
        const amp=spread*roll(),amp2=spread*roll(),phase=roll()*Math.PI,knots=1+random()*3;
        let path='';
        for(let j=0;j<=steps;j++) {
          const t=j/steps,u=1-t,env=Math.pow(Math.sin(t*Math.PI),.74);
          const wiggle=env*(u*amp+t*amp2+spread*.27*Math.sin(phase+t*knots*Math.PI)+roll()*.92);
          const [x,y]=start.map((v,i)=>v*u*u*u+3*t*u*u*a[i]+3*t*t*u*b[i]+t*t*t*end[i]+wiggle*(i===0?-Math.sin(phi):Math.cos(phi)));
          path+=(j?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);
          if(k<twigs && j===Math.floor(steps*(.18+.66*((k*1.618)%1)))) {
            let angle=phi+(roll()>0?1:-1)*(.8+random()), twig='M'+x+' '+y;
            for(let h=0;h<9;h++) {
              angle+=roll()*.45;
              twig+='l'+(3.5*Math.cos(angle)).toFixed(1)+' '+(3.5*Math.sin(angle)).toFixed(1);
            }
            shape(group,'path',{d:twig,opacity:.44,'stroke-width':.6});
          }
        }
        shape(group,'path',{d:path,'stroke-width':k%6===0?1:.65,opacity:.29+random()*.48});
      }
    }
    return {random,roll,strand};
  }
  function drawMark(parent,type,r) {
    if(type==='topics') shape(parent,'circle',{r});
    else shape(parent,'rect',{x:-r,y:-r,width:r*2,height:r*2,transform:type==='skills'?'rotate(45)':'',rx:.5});
  }
  function growTree() {
    const graphic=visit.querySelector('.canopy-graphic');
    if(!graphic) return;
    const svg=graphic.querySelector('svg'), output=graphic.querySelector('output');
    const branches=all(visit,'.brain-branch');
    const seed=Array.from(document.title).reduce((s,c)=>s*31+c.codePointAt(0)>>>0,73);
    const {strand,random,roll}=ink(seed);
    const trunk=shape(svg,'g',{class:'fibres'}), tips=shape(svg,'g',{});
    const compact=matchMedia('(pointer: coarse), (max-width: 900px)');
    branches.forEach((branch,j)=>{
      const type=branch.dataset.branch, group=document.getElementById(type);
      const links=all(group,'.brain-results a'), count=links.length;
      const y=(j+.5)*516/branches.length, angle=(y-258)/172;
      const center=[132,y-angle*32], points=[];
      // Best-candidate packing for small crowns, a bounded spiral for dense ones.
      for(let i=0;i<count;i++) {
        let best,score=-1;
        const dense=count>48;
        for(let trial=0;trial<(dense?1:24);trial++) {
          const a=dense?i*2.39996:random()*2*Math.PI;
          const d=Math.sqrt(dense?(i+.5)/count:random());
          const x=243+82*d*Math.cos(a),v=y+63*d*Math.sin(a)+angle*(x-250)*.13;
          const gap=dense||!points.length?x:Math.min(...points.map(([px,py])=>Math.hypot(px-x,py-v)));
          if(gap>score) { best=[x,v];score=gap; }
        }
        points.push(best);
      }
      points.sort((a,b)=>a[1]-b[1]);
      const stem=shape(trunk,'g',{});
      strand(stem,[39,258],[90,258+angle*55],[67,center[1]-angle*32],center,Math.min(36,13+count),18,12);
      const batch=Math.max(7,Math.ceil(count/8));
      const radius=Math.min(4.4,34/Math.sqrt(count));
      let joint;
      points.forEach((end,i)=>{
        if(i%batch===0) {
          const part=points.slice(i,i+batch),mid=part.reduce((s,p)=>s+p[1],0)/part.length;
          joint=[161+random()*24,mid+12*roll()];
          strand(stem,center,[center[0]+23,center[1]],[joint[0]-20,mid],joint,10,11,4);
        }
        const x=(joint[0]+end[0])/2;
        strand(stem,joint,[x-12,joint[1]+roll()*19],[x,end[1]+roll()*15],end,Math.min(12,Math.max(count>70?1:3,Math.round(72/count))),7,count>40?0:2);
        const link=links[i], featured=i===Number(branch.dataset.feature);
        const mark=shape(tips,'a',{class:'canopy-mark'+(featured?' featured':''),href:link.hash,'aria-label':link.textContent,transform:'translate('+end.join(' ')+')'});
        const symbol=shape(mark,'g',{});
        shape(symbol,'circle',{r:Math.min(12,radius*2.5),fill:'transparent'});
        shape(symbol,'circle',{r:radius+2.5,class:'shell'});
        drawMark(symbol,type,radius);
        function preview() {
          output.textContent=link.textContent;
          output.hidden=false;
          branch.classList.add('preview');
        }
        function clear() {output.hidden=true;branch.classList.remove('preview');}
        mark.onpointerenter=mark.onfocus=preview;
        mark.onpointerleave=mark.onblur=clear;
      });
      const target=shape(svg,'a',{class:'branch-target',href:'#'+type,'aria-label':group.dataset.label});
      shape(target,'rect',{x:68,y:j*516/branches.length,width:280,height:516/branches.length,fill:'transparent'});
    });
    function resize(){
      // On touch keep every mark visible; one generous target opens the list.
      tips.setAttribute('aria-hidden',String(compact.matches));
      all(tips,'a').forEach(mark=>mark.setAttribute('tabindex',compact.matches?'-1':'0'));
    }
    resize();compact.addEventListener('change',resize);
    graphic.hidden=false;
    // Stretch the stems to the copy, but keep the tips round even on phones.
    const symbols=all(tips,'a > g');
    new ResizeObserver(([entry])=>{
      const {width,height}=entry.contentRect;
      if(!width || !height) return;
      const aspect=width/349/(height/516);
      const scale=Math.max(.68,Math.min(1.24,Math.sqrt(aspect)));
      for(const symbol of symbols) symbol.setAttribute('transform','scale('+(scale/aspect)+' '+scale+')');
    }).observe(graphic);
  }
  function drawFan(threads) {
    const svg=threads.querySelector('.thread-fan');
    const box=svg.getBoundingClientRect();
    if(!box.width) return;
    svg.replaceChildren();
    const active=threads.querySelector('[aria-pressed=true]').getBoundingClientRect();
    const start=[active.left+active.width/2-box.left,8], h=box.height;
    const {strand}=ink(4124);
    const fibres=shape(svg,'g',{class:'fibres'});
    for(const pack of all(threads,'.thread-pack')) {
      const rect=pack.getBoundingClientRect(),x=rect.left+rect.width/2-box.left;
      const joint=[x,h*.65],n=Number(pack.dataset.count);
      strand(fibres,start,[start[0],h*.61],[x,h*.12],joint,6+Math.min(20,n*2),10,6);
      for(let i=0;i<n;i++) {
        const step=Math.min(28,rect.width*.88/n);
        const tip=[x+(i-(n-1)*.5)*step,h-10-Math.cos((i+1)*2.7)*3];
        strand(fibres,joint,[x,h*.82],[tip[0],h*.72],tip,n>30?1:4,3);
        drawMark(shape(svg,'g',{transform:'translate('+tip.join(' ')+')',fill:i?'var(--color-text)':'var(--color-secondary)'}),pack.dataset.type,Math.min(3.7,step*.4));
      }
    }
    shape(svg,'circle',{cx:start[0],cy:8,r:4,fill:'var(--color-accent-text)'});
  }
`;
