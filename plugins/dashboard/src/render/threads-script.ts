// Build an inverted index from visible reading fields, never from raw widgets,
// citations, map neighbours or interface copy. No server query or guest session.
export const THREADS_SCRIPT: string = String.raw`
  function setupThreads() {
    const section=visit.querySelector('#threads');
    if(!section) return;
    const words=section.querySelector('.thread-words'), results=section.querySelector('.thread-results');
    const ignored=new Set('the and for with from this that they their who whose what when where how why are can will does about into not you your our more one have than which other these those all has its out but any also some there use been being would like through should help make using between without just'.split(' '));
    const index=new Map();
    const normalize=word=>word.toLowerCase().replace(/(?<=[a-z]{3})(?<![siu])s$/,'');
    for(const panel of all(visit,'.brain-reading')) {
      const type=panel.dataset.collection;
      const title=panel.querySelector('h2');
      const seen=new Set();
      for(const el of [title,...all(panel,'.brain-tags,.brain-example p,.brain-answer p,:scope > div:first-child > p:not(.brain-tags)')]) {
        const text=el.textContent.trim();
        for(const hit of text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
          const token=hit[0],key=normalize(token);
          if(seen.has(key)||ignored.has(key)||!/[\p{L}]/u.test(token)||key.length<2||key.length>30) continue;
          if(key.length<3 && token!==token.toUpperCase()) continue;
          seen.add(key);
          const entry=index.get(key)??{word:token,types:new Map(),score:0};
          const matches=entry.types.get(type)??[];
          const weight=el===title?5:el.matches('.brain-tags,.brain-example p')?2:1;
          matches.push({label:panel.dataset.label,title:title.textContent,description:panel.querySelector(':scope > div:first-child > p,.brain-answer p')?.textContent,text,offset:hit.index,token,weight,href:'#'+panel.id});
          entry.score+=weight;
          entry.types.set(type,matches);
          index.set(key,entry);
        }
      }
    }
    const ranked=[...index.values()].filter(entry=>entry.types.size>1);
    if(!ranked.length) return;
    ranked.sort((a,b)=>b.types.size-a.types.size||b.score-a.score||a.word.localeCompare(b.word));
    function evidence(el,hit) {
      const {text,offset,token}=hit, end=offset+token.length;
      const start=Math.max(0,offset-56), stop=Math.min(text.length,end+85);
      if(start) el.append('…');
      el.append(text.slice(start,offset));
      const mark=document.createElement('mark');mark.textContent=token;el.append(mark,text.slice(end,stop));
      if(stop<text.length) el.append('…');
    }
    function show(entry,button) {
      for(const word of words.children) word.setAttribute('aria-pressed',String(word===button));
      results.replaceChildren();
      for(const [type,hits] of entry.types) {
        hits.sort((a,b)=>b.weight-a.weight);
        const pack=document.createElement('div');
        pack.className='thread-pack';pack.dataset.type=type;pack.dataset.count=hits.length;
        const label=document.createElement('h3');
        label.textContent=hits[0].label+' · '+hits.length;
        pack.append(label);
        function match(parent,hit) {
          const link=document.createElement('a'), copy=document.createElement('p');
          link.href=hit.href;
          if(hit.weight===5) {
            evidence(link,hit);
            const text=hit.description??'';
            copy.textContent=text.length>135?text.slice(0,135)+'…':text;
          } else {
            link.textContent=hit.title;
            evidence(copy,hit);
          }
          link.append(' →');parent.append(link,copy);
        }
        match(pack,hits[0]);
        if(hits.length>1) {
          const rest=document.createElement('details'), toggle=document.createElement('summary');
          toggle.textContent='Show '+(hits.length-1)+' more';rest.append(toggle);
          for(const hit of hits.slice(1)) match(rest,hit);
          pack.append(rest);
        }
        results.append(pack);
      }
    }
    const related=new Map();
    for(const entry of ranked.slice(0,7)) {
      const button=document.createElement('button');button.type='button';
      button.textContent=entry.word[0].toUpperCase()+entry.word.slice(1);
      button.onclick=()=>show(entry,button);words.append(button);
      for(const hit of entry.types.get('topics')??[]) {
        if(!related.has(hit.href)) related.set(hit.href,button);
      }
    }
    section.hidden=false;
    for(const link of all(visit,'[data-threads-link]')) {
      const topic=link.closest('.brain-reading');
      const button=topic && related.get('#'+topic.id);
      if(topic && !button) continue;
      if(button) {
        link.textContent='Follow “'+button.textContent+'”';
        link.onclick=()=>button.click();
      }
      link.hidden=false;
    }
    words.firstElementChild.click();
  }
`;
