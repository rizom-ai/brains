// Geometry only. Every mark is backed by a server-rendered public reading.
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
      const type=branch.dataset.branch;
      const readings=all(visit,'.brain-reading').filter(el=>el.dataset.collection===type);
      const count=readings.length, dense=count>48;
      const cx=(j+.5)*600/branches.length, side=Math.sign(cx-300);
      const joint=[cx-side*23+roll()*7,side?135:142];
      const stem=shape(trunk,'g',{}), ends=shape(tips,'g',{});
      strand(stem,[300,36],[side?300+side*60:267,side?87:102],[side?cx-side*11:338,side?45:100],joint,24,16,10);
      // Space the tips organically. Dense collections use a bounded spiral
      // rather than comparing each candidate to hundreds of earlier points.
      const points=[];
      for(let i=0;i<count;i++) {
        let best,score=-1;
        for(let trial=0;trial<(dense?1:72);trial++) {
          const a=dense?i*2.39996:random()*2*Math.PI;
          const d=Math.sqrt(dense?(i+.5)/count:random());
          const x=cx+81*d*Math.cos(a),y=190+69*d*Math.sin(a)-side*(x-cx)*.13;
          const gap=dense?1:Math.min(Math.hypot(x-joint[0],y-joint[1]),...points.map(([px,py])=>Math.hypot(px-x,py-y)));
          if(gap>score) {best=[x,y];score=gap;}
        }
        points.push(best);
      }
      const angle=([x,y])=>Math.atan2(x-joint[0],y-joint[1]);
      points.sort((a,b)=>angle(a)-angle(b));
      const batch=Math.ceil(count/(dense?8:3));
      const radius=Math.min(4.2,29/Math.sqrt(count));
      let fork;
      points.forEach(([x,y],i)=>{
        if(i%batch===0) {
          const part=points.slice(i,i+batch);
          const mid=joint.map((_,k)=>part.reduce((s,p)=>s+p[k],0)/part.length);
          fork=[mid[0]*.56+joint[0]*.44+roll()*7,mid[1]*.54+joint[1]*.46+roll()*9];
          strand(stem,joint,[joint[0]+roll()*21,joint[1]+22],[fork[0]-roll()*14,fork[1]-10],fork,12,7,5);
        }
        const dx=x-fork[0],dy=y-fork[1],turn=roll()*.44;
        strand(stem,fork,[fork[0]+dx*.35+dy*turn,fork[1]+dy*.35-dx*turn],[x-dx*.33+roll()*10,y-dy*.33+roll()*11],[x,y],dense?1:6,5,dense?0:3);
        const reading=readings[i], title=reading.querySelector('h2').textContent;
        const featured=i===Number(branch.dataset.feature);
        const mark=shape(ends,'a',{class:'canopy-mark'+(featured?' featured':''),href:'#'+reading.id,'aria-label':title,transform:'translate('+x+' '+y+')'});
        shape(mark,'circle',{r:radius*2.25,class:'shell'});
        drawMark(mark,type,radius);
        mark.onpointerenter=mark.onfocus=()=>{output.textContent=title;output.hidden=false;branch.classList.add('preview');};
        mark.onpointerleave=mark.onblur=()=>{output.hidden=true;branch.classList.remove('preview');};
      });
      function emphasize(active) {
        stem.classList.toggle('highlight',active);
        ends.classList.toggle('highlight',active);
      }
      branch.onpointerenter=branch.onfocus=()=>emphasize(true);
      branch.onpointerleave=branch.onblur=()=>emphasize(false);
    });
    // Phones use full-column links over the drawing instead of tiny marks.
    function resize(){
      tips.setAttribute('aria-hidden',String(compact.matches));
      all(tips,'a').forEach(mark=>mark.setAttribute('tabindex',compact.matches?'-1':'0'));
    }
    resize();compact.addEventListener('change',resize);
    graphic.hidden=false;
  }
`;
