import { ASK_DRAFT_KEY, ASK_FILL_ATTRIBUTE } from "@brains/contracts";

/** In the explorer's closure. Authored examples remain the search corpus;
 * visitor edits live in memory until the visitor explicitly goes to Ask. */
export const DRAFT_SCRIPT: string = `
  const sheet=visit.querySelector('.reading-draft');
  const fields=new Map();
  const drafts=new Map();
  async function copyText(button, field) {
    try {await navigator.clipboard.writeText(field.value);button.textContent='Copied';}
    catch {field.select();button.textContent='Copy selected text';}
  }
  function setExample(key,text) {
    for(const field of fields.get(key)) {
      field.value=text;
      const group=field.closest('.brain-example');
      group.querySelector('button').textContent='Copy';
      const use=group.querySelector('[data-use-example]');
      if(use) use.hidden=!text.trim();
    }
  }
  for(const group of all(visit,'.brain-example')) {
    const example=group.querySelector('p'), button=group.querySelector('button'), key=group.dataset.example;
    const field=document.createElement('textarea');
    field.setAttribute('aria-label','Edit example question');
    field.value=example.textContent;
    field.rows=Math.min(6,Math.ceil(field.value.length/44)+1);
    example.hidden=true;
    example.after(field);
    if(!fields.has(key)) fields.set(key,[]);
    fields.get(key).push(field);
    field.oninput=()=>setExample(key,field.value);
    button.hidden=!navigator.clipboard?.writeText;
    button.onclick=()=>copyText(button,field);
  }
  function suggestion(reading,title) {
    const shared=reading.querySelector('.brain-members mark')?.textContent;
    switch(reading.dataset.collection) {
      case 'topics': return 'What should I read first to understand “'+title+'”, and why?';
      case 'questions': return 'On “'+title+'” — can you give me a concrete example?';
      case 'works': return 'What is the main argument in “'+title+'”?';
      case 'peers': return shared ? 'How does '+title+' describe “'+shared+'”, and how does that compare with your work?' : 'What does '+title+' share publicly about their work?';
      default: return 'Can you help me get started with “'+title+'”?';
    }
  }
  if(sheet && sheet.showModal) {
    const field=sheet.querySelector('textarea'), go=sheet.querySelector('a'), copy=sheet.querySelector('[data-copy-draft]');
    const note=sheet.querySelector('[role=status]'), key='${ASK_DRAFT_KEY}';
    const local=go.origin===location.origin && !go.hash;
    const manual='Copy your question, then paste it into Ask.';
    let current;
    function update() {
      copy.textContent='Copy';
      go.hidden=!field.value.trim();
      if(fields.has(current)) setExample(current,field.value);
      else drafts.set(current,field.value);
    }
    field.oninput=update;
    copy.onclick=()=>copyText(copy,field);
    function close() {
      sheet.close();
      if(history.state?.readingDraft) history.back();
    }
    for(const button of all(sheet,'[data-close-draft]')) button.onclick=close;
    sheet.oncancel=e=>{e.preventDefault();close();};
    window.addEventListener('popstate',()=>{if(sheet.open)sheet.close();});
    document.addEventListener('click',e=>{
      if(e.defaultPrevented || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
      const link=e.target.closest('[data-use-example],[data-try-example],[data-ask-reading]');
      if(!link) return;
      const id=link.dataset.tryExample || link.closest('.brain-example')?.dataset.example;
      const reading=id ? document.getElementById(id.split(':')[0]) : link.closest('.brain-reading');
      if(!reading) return;
      e.preventDefault();
      current=id || reading.id;
      const title=reading.querySelector('h2').textContent;
      sheet.querySelector('h2 span').textContent=title;
      field.value=fields.get(id)?.[0].value ?? drafts.get(current) ?? suggestion(reading,title);
      update();
      note.textContent=ask||local?'Review your question in Ask before sending.':manual;
      history.pushState({readingDraft:true},'');
      sheet.showModal();
      field.focus({preventScroll:true});
      field.setSelectionRange(field.value.length,field.value.length);
    });
    go.onclick=e=>{
      if(e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      e.preventDefault();
      e.stopPropagation();
      const draft=field.value;
      if(!draft.trim()) return;
      if(ask) {
        const root=ask.querySelector('#ask');
        const existing=root.querySelector('textarea')?.value;
        if(existing && existing!==draft && !window.confirm('Replace the unsent question in Ask?')) return;
        window.addEventListener('popstate',()=>{
          root.setAttribute('${ASK_FILL_ATTRIBUTE}',draft);
          openAsk();
        },{once:true});
        close();
        return;
      }
      const target=new URL(go.href);
      if(local && note.textContent!==manual) {
        try {
          target.hash=key+'='+crypto.randomUUID();
          sessionStorage.setItem(key,JSON.stringify({target:target.href,at:Date.now(),draft}));
        } catch {
          note.textContent=manual;
          return;
        }
      }
      // Replace the draft sheet's history entry. Back returns to the reading.
      location.replace(target.href);
    };
  }
`;
