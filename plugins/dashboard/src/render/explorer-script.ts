import { BRANCH_SCRIPT } from "./branch-script";
import { THREADS_SCRIPT } from "./threads-script";

export const EXPLORER_SCRIPT: string = `(function () {
  const visit = document.querySelector('.brain-visit');
  if (!visit) return;
  const all=(parent,selector)=>Array.from(parent.querySelectorAll(selector));
  const menu = document.querySelector('.brain-menu');
  function closeMenu() { if (menu) menu.open = false; }
  document.addEventListener('click', event => {
    if (!menu?.contains(event.target)) closeMenu();
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (menu?.open) {
      closeMenu();
      menu.querySelector('summary').focus();
    } else if (visit.querySelector('.brain-screen:target, #threads:target')) {
      location.hash = 'overview';
    }
  });
  for (const search of all(visit,'.brain-collection input')) {
    const results=search.closest('section').querySelector('.brain-results');
    const links=all(results,'a');
    search.oninput=()=>{
      const term=search.value.trim().toLowerCase();
      for(const link of links) link.hidden=!link.textContent.toLowerCase().includes(term);
      results.querySelector('p').hidden=links.some(link=>!link.hidden);
    };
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
  function navigate() {
    const target=visit.querySelector('.brain-screen:target');
    if(target) target.focus({preventScroll:true});
    if(location.hash==='#threads'||location.hash==='#overview') {
      visit.scrollIntoView();
      const start=location.hash==='#threads'?visit.querySelector('#threads'):visit.querySelector('.brain-voice');
      start?.focus({preventScroll:true});
    }
    if(location.hash==='#ask') {
      const ask=visit.querySelector('.dashboard-ask');
      if(ask) {ask.open=true;ask.scrollIntoView({block:'center'});}
    }
  }
  window.addEventListener('hashchange',navigate);
  navigate();
})();`;
