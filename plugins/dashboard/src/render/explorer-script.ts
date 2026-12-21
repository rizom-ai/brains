import { ASK_SHEET_ATTRIBUTE } from "@brains/contracts";
import { BRANCH_SCRIPT } from "./branch-script";
import { THREADS_SCRIPT } from "./threads-script";

export const EXPLORER_SCRIPT: string = `(function () {
  const visit = document.querySelector('.brain-visit');
  if (!visit) return;
  const all=(parent,selector)=>Array.from(parent.querySelectorAll(selector));
  const menu=document.querySelector('.brain-menu');
  const ask=document.querySelector('.dashboard-ask');
  const invite=document.querySelector('.brain-invite');
  function openAsk() {
    ask.open=true;
    ask.querySelector('summary').focus({preventScroll:true});
  }
  if(ask) {
    invite.setAttribute('aria-controls','ask');
    invite.setAttribute('aria-expanded',String(ask.open));
    ask.addEventListener('toggle',()=>invite.setAttribute('aria-expanded',String(ask.open)));
  }
  document.addEventListener('click', event => {
    const link=event.target.closest('a');
    if(menu && (link || !menu.contains(event.target))) menu.open=false;
    if(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if(ask && link?.getAttribute('href')==='#ask') {
      event.preventDefault();
      if(ask.open) ask.open=false;
      else openAsk();
      return;
    }
    // Web Chat can remove the tapped control before the click bubbles here.
    if(ask?.open && !event.composedPath().includes(ask)) ask.open=false;
    // Return to the overview without reloading Web Chat or dropping a draft.
    if(link?.matches('.brain-home')) {
      event.preventDefault();
      location.hash='overview';
    }
  });
  document.addEventListener('keydown', event => {
    // Web Chat owns the full-screen phone sheet, including Back and Escape.
    if(event.key!=='Escape' || event.defaultPrevented || ask?.querySelector('[${ASK_SHEET_ATTRIBUTE}]')) return;
    if(menu?.open) {
      menu.open=false;menu.querySelector('summary').focus();
    } else if(ask?.open) {
      ask.open=false;invite.focus();
    } else if(!event.target.closest('input, textarea, select, .net-mark') && location.hash) {
      location.hash='overview';
    }
  });
  const intro=visit.querySelector('.brain-voice > p');
  if(intro) {
    const more=visit.querySelector('.brain-more');
    intro.classList.add('compact');
    new ResizeObserver(()=>{more.hidden=intro.scrollHeight<=intro.clientHeight+1;}).observe(intro);
  }
  for (const search of all(visit,'.brain-collection input')) {
    const results=search.closest('section').querySelector('.brain-results');
    const links=all(results,'a');
    search.oninput=()=>{
      const term=search.value.trim().toLowerCase();
      for(const link of links) link.hidden=term ? !link.textContent.toLowerCase().includes(term) : link.hasAttribute('data-featured');
      results.querySelector('p').hidden=links.some(link=>!link.hidden);
    };
    search.oninput();
  }
  for(const select of all(visit,'.brain-citations select')) {
    select.parentElement.hidden=false;
    select.onchange=()=>{
      for(const source of all(select.closest('.brain-citations'),'[data-source]'))
        source.hidden=!!select.value && select.value!==source.dataset.source;
    };
  }
  // Drafts stay in this document. Never submit, mutate a chat draft, or index visitor edits.
  for(const button of all(visit,'.brain-example button')) {
    const example=button.previousElementSibling;
    const draft=document.createElement('textarea');
    draft.setAttribute('aria-label','Edit example question');
    draft.value=example.textContent;
    draft.rows=Math.min(6,Math.ceil(draft.value.length/44)+1);
    example.hidden=true;
    example.after(draft);
    button.hidden=!navigator.clipboard?.writeText;
    draft.oninput=()=>{button.textContent='Copy question';};
    button.onclick=async()=>{
      try {
        await navigator.clipboard.writeText(draft.value);
        button.textContent='Copied';
      } catch {draft.select();button.textContent='Copy selected text';}
    };
  }
${BRANCH_SCRIPT}
${THREADS_SCRIPT}
  growTree();
  setupThreads();
  function navigate(event) {
    if(menu) menu.open=false;
    if(location.hash==='#ask' && ask) {openAsk();return;}
    if(ask) ask.open=false;
    const target=document.getElementById(location.hash.slice(1)||'overview');
    if(!target || !visit.contains(target)) return;
    const screen=target.closest('.brain-screen') || target;
    if(screen.classList.contains('brain-reading')) {
      const back=screen.querySelector('.brain-back');
      const previous=event && new URL(event.oldURL).hash;
      if(!back.dataset.home) {
        back.dataset.home=back.hash;
        back.dataset.title=back.textContent;
      }
      const overview=previous==='' || previous==='#overview';
      back.href=overview?'#overview':previous==='#threads'?'#threads':back.dataset.home;
      back.textContent=overview?'← Overview':previous==='#threads'?'← Follow a word':back.dataset.title;
    }
    if(target.id==='system') target.closest('details').open=true;
    screen.focus({preventScroll:true});
    if(target.id==='system'||target.id==='topics'||target.id==='peers') target.scrollIntoView();
    else if(location.hash) window.scrollTo(0,0);
  }
  window.addEventListener('hashchange',navigate);
  if(location.hash) navigate();
})();`;
