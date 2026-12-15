export const DIRECTING_CSS = `
.ps-editor .ps-stagehead {display:flex; align-items:center; gap:.5rem; min-width:0;}
.ps-editor .ps-stagehead__screen {min-width:0;flex:1;max-width:26rem;}
.ps-lens,.ps-lens div,.ps-film-fold {display:flex; align-items:center; gap:.2rem;}
.ps-lens button,.ps-film-fold,[data-example-copy] button,.ps-cues [data-dismiss] {font:600 .82rem/1.2 var(--font-sans,system-ui);border:0;cursor:pointer;color:inherit;background:none;}
.ps-lens button {min-width:2.65rem;height:2.65rem;border:1px solid var(--ps-line-strong);border-radius:var(--ps-r-control);padding:0 .4rem;display:grid;place-items:center;}
.ps-lens svg {width:1.25rem;height:1.25rem;}
.ps-lens [aria-pressed=true],.ps-lens button:hover {color:var(--ps-accent);background:var(--ps-accent-soft);}
.ps-lens [hidden],.ps-cues [hidden],.ps-life[hidden],.ps-hold[hidden],.ps-wire[hidden],.ps-ghost[hidden] {display:none;}
.ps-editor [data-example-copy]:not([hidden]) {font-size:.88rem; line-height:1.35; background:var(--ps-accent-soft);color:inherit;padding:.52rem 3.3rem .52rem 1.1rem;position:relative;}
[data-example-copy] button {color:var(--ps-accent);text-decoration:underline;text-underline-offset:3px;}
[data-example-copy] button:last-child {position:absolute;right:.6rem;top:50%;transform:translateY(-50%);font-size:1.3rem;text-decoration:none;min-width:2.5rem;height:100%;}
.ps-editor__stage .is-invited:not(.is-picked) > .ps-body > img {outline:2px dashed var(--ps-accent,#b8410c);outline-offset:6px;border-radius:45%;}
@media(prefers-reduced-motion:no-preference){.ps-editor__stage .is-invited:not(.is-picked) > .ps-body > img{animation:ps-invite 1.3s ease-in-out 2}}
@keyframes ps-invite {50% {outline-offset:12px}}
.ps-editor__stage .is-receiving > .ps-body > img {outline:3px solid var(--ps-accent);outline-offset:4px;}
.ps-editor__watch .ps-ghost,.ps-editor__watch .ps-wire {position:absolute;pointer-events:none;z-index:3;}
.ps-ghost {opacity:.32;outline:1px dashed currentColor;object-fit:contain;}
.ps-wire {height:2px;transform-origin:left;background:var(--ps-accent);box-shadow:0 0 0 1px #fff9;}
.ps-editor .ps-handles [data-tie] {display:grid;place-items:center;position:absolute;bottom:50%;right:-2.55rem;transform:translateY(50%);width:2rem;height:2rem;pointer-events:auto;touch-action:none;cursor:crosshair;border-radius:50%;border:1px solid var(--ps-accent);background:var(--ps-sheet);color:var(--ps-accent);font:700 .76rem/1 monospace;padding:0;box-shadow:0 2px 6px #18132a24;}
.ps-editor .ps-handles [data-tie].on-left {right:auto;left:-2.55rem;}
.ps-editor .is-placing .ps-handles [data-tie]{display:none;}
.ps-editor .ps-editor__watch .ps-inline {position:absolute;z-index:7;margin:0;padding:.65rem;background:var(--ps-sheet);color:inherit;box-sizing:border-box;border:2px solid var(--ps-accent);border-radius:.3rem;font:500 1rem/1.35 var(--font-sans,system-ui);resize:none;box-shadow:0 .3rem 1rem #18132a24;outline-offset:2px;}
.ps-editor__watch .ps-block :is(h1,h2,h3,p,li){cursor:text;}
.ps-hold {display:flex;align-items:center;gap:1rem;font-size:.87rem;margin:.55rem 0;}
.ps-hold select {flex:1;min-width:0;width:8rem;}
.ps-cues {margin:auto;box-sizing:border-box; color:var(--color-text,#18132a); background:var(--ps-sheet); padding:1.2rem 1.4rem; width:min(26rem,94vw);max-height:90dvh;overflow:auto; border:1px solid var(--ps-line-strong); border-radius:var(--ps-r-card);box-shadow:0 1rem 3.5rem #18132a44;}
.ps-cues::backdrop {background:#15112669;}
.ps-cues :is(header,footer) {display:flex;justify-content:space-between;align-items:center;gap:1rem;}
.ps-cues h2 {font:700 1.45rem/1.15 var(--ps-serif);margin:0;}
.ps-cues [data-dismiss] {font-size:1.5rem;height:2.65rem;width:2.65rem;}
.ps-cues [data-options] button {width:100%;display:flex;align-items:center;gap:.95rem;background:none;color:inherit;cursor:pointer;text-align:left;border:0;border-top:1px solid var(--ps-line);padding:.68rem .4rem;font:600 1rem/1.25 var(--font-sans,system-ui);}
.ps-cues [data-options] button:hover {background:var(--ps-accent-soft);}
.ps-cues [data-options] i {min-width:2.5rem;text-align:center;color:var(--ps-accent);font:700 1.18rem/1 var(--ps-serif);}
.ps-cues small,.ps-cues [role=status] {display:block;font-size:.82rem;font-weight:400;color:var(--ps-soft);margin-top:.17rem;}
.ps-cues [role=status] {margin:.7rem 0 1.2rem;}
.ps-cues label {display:block;margin-top:.75rem;font-size:.9rem;}
.ps-cues .ps-field,.ps-hold select {display:block;box-sizing:border-box;font-size:1rem;margin-top:.3rem;height:2.8rem;}
.ps-cues .ps-field {width:100%;}
.ps-editor .ps-life,.ps-editor .ps-stage__screens {grid-column:1/-1;min-width:0;}
.ps-editor .ps-life {margin:.1rem 0 .7rem;border-block:1px solid var(--ps-line);}
.ps-life summary,.ps-stage__screens summary {padding:.65rem .1rem;cursor:pointer;font-size:.88rem;font-weight:600;}
.ps-life summary span {color:var(--ps-accent);margin-left:.25rem;}
.ps-life summary small,.ps-life p {margin-left:.5rem;color:var(--ps-soft);font-size:.78rem;font-weight:400;}
.ps-life [data-rails] {position:relative;isolation:isolate;overflow:auto;max-height:14rem;--label:min(33vw,10rem);--slot:2.55rem;}
.ps-life [data-rails]>div {position:relative;display:grid;grid-template-columns:var(--label) repeat(var(--slots),var(--slot));min-width:max-content;height:2.35rem;align-items:center;border-bottom:1px solid var(--ps-line);}
.ps-life [data-rails]>div::after {content:'';position:absolute;top:0;bottom:0;left:calc(var(--label) + var(--current)*var(--slot) + var(--slot)*.5);width:1px;background:var(--ps-accent);pointer-events:none;}
.ps-life button,.ps-life strong {font:500 .81rem/1.1 var(--font-sans,system-ui);padding:0;border:none;cursor:pointer;background:transparent;color:inherit;height:100%;}
.ps-life [data-rails] .ps-life__head {position:sticky;top:0;background:var(--color-bg,#f4ede0);z-index:2;}
.ps-life .ps-life__head::after{display:none;}
.ps-life :is(.ps-life__name,strong) {box-sizing:border-box;position:sticky;left:0;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:.65rem .35rem .6rem 0;background:var(--color-bg,#f4ede0);z-index:1;}
.ps-life .ps-life__name {color:var(--ps-soft);}
.ps-life .ps-life__bar {position:relative; color:var(--ps-soft);background:linear-gradient(currentColor,currentColor) center / calc(100% - .5rem) 3px no-repeat;opacity:.6;}
.ps-life .is-standing .ps-life__bar {opacity:1;}
.ps-life :is(.is-selected,.is-standing) .ps-life__name {font-weight:700;color:inherit;}
.ps-life .is-selected :is(.ps-life__bar,.ps-life__name),.ps-life button:hover {color:var(--ps-accent);opacity:1;}
.ps-life .ps-life__bar i {position:absolute;top:50%;transform:translate(-50%,-50%) rotate(45deg);width:.55rem;height:.55rem;background:currentColor;}
.ps-life button[aria-current=true] {background:var(--ps-accent-soft);color:var(--ps-accent);font-weight:bold;}
.ps-editor__stage {transform-origin:0 0;}
.ps-editor .ps-editor__frame.is-wide {grid-template:'bar' auto 'head' auto 'watch' minmax(0,1fr) 'info' auto / minmax(0,1fr);}
.ps-editor .ps-editor__frame.is-wide :is(.ps-where,.ps-editor__write,.ps-editor__notice,.ps-editor__copy,.ps-modes,.ps-editor__info>:not(.ps-step)) {display:none;}
.ps-editor .ps-editor__frame.is-wide .ps-editor__watch {box-sizing:border-box;max-width:100%;max-height:100%;width:min(100%, calc((100dvh - 12rem)*16/9));min-width:0;margin:0;place-self:center;}
.ps-editor .ps-editor__frame.is-wide .ps-editor__info {padding:.35rem .8rem;display:block;}
.ps-editor .ps-editor__frame.is-wide .ps-step {margin:0;}
.ps-editor .ps-editor__frame.is-wide .ps-stagehead {justify-content:space-between;padding:.35rem .8rem;}
.ps-editor .ps-editor__frame.is-wide .ps-stagehead__kind {display:none;}
.ps-editor .ps-editor__frame.is-wide .ps-thread svg {transform:scale(calc(1 / var(--ps-lens,1)));transform-origin:0 0;}
.ps-draft-state {color:var(--ps-soft);font-size:.78rem;line-height:1.2;white-space:nowrap;}
.ps-editor .ps-share-info {color:var(--ps-soft);font-size:.8rem;line-height:1.4;margin:.3rem 0;}
@media (max-width:700px),(max-height:500px){
 .ps-editor .ps-editor__frame.is-wide .ps-thread svg {transform:scale(calc(1 / var(--ps-lens,1) / var(--ps-preview-scale,.6)));}
 .ps-life {margin-inline:1rem!important;}
 .ps-editor .ps-editor__frame.is-wide .ps-stagehead__screen {display:none;}
 .ps-editor .ps-editor__frame.is-wide .ps-lens {justify-content:space-between;width:100%;}
 .ps-editor .ps-editor__frame.is-wide .ps-editor__watch {width:100%;}
 .ps-editor .ps-editor__frame.is-wide .ps-stagehead {gap:0;}
 .ps-editor .ps-editor__frame.is-wide .ps-editor__inspector {max-height:45%;}
 .ps-editor .ps-life summary {padding:.8rem 0;}
 .ps-editor .ps-life [data-rails]>div {height:2.8rem;}
 .ps-editor .ps-editor__frame > .ps-bar .ps-draft-state {display:none;}
}
@media(max-width:700px){
 .ps-editor .ps-editor__frame > .ps-bar .ps-bar__primary {display:inline-flex;font-size:.78rem;padding:0 .6rem;min-height:2.5rem;}
 .ps-editor .ps-editor__frame > .ps-bar {flex-wrap:nowrap;}
 .ps-modes [data-draft-state] {display:block;text-align:center;margin-top:.4rem;}
 .ps-editor .ps-editor__frame.is-wide .ps-step {flex-wrap:nowrap;}
 .ps-editor .ps-editor__frame.is-wide {background:var(--color-bg-muted,#e7dcc9);}
 .ps-editor .ps-editor__frame.is-wide .ps-editor__watch {height:100%;aspect-ratio:auto;}
 .ps-editor .ps-editor__frame.is-wide .ps-stagehead,.ps-editor .ps-editor__frame.is-wide .ps-editor__info {background:var(--color-bg,#f4ede0);}
 .ps-editor .ps-editor__frame.is-wide .ps-ghost {object-fit:contain;}
 .ps-editor .ps-editor__frame > .ps-bar [data-talk] {display:none;}
 .ps-editor .ps-editor__frame .ps-step {gap:.35rem;}
 .ps-editor .ps-editor__frame .ps-step__label {white-space:nowrap;}
 .ps-editor .ps-editor__frame .ps-step [data-undo-move] {font-size:.8rem;}
 .ps-editor .ps-editor__frame .ps-stagehead__kind {display:none;}
 .ps-editor .ps-editor__frame .ps-stagehead__screen {max-width:none;}
 .ps-editor .ps-editor__copy:not([hidden]) {font-size:.79rem;}
 .ps-editor .ps-editor__info .ps-stage__screens {padding-block:0;}
 .ps-cues {margin:auto 0 0;width:100%;max-width:none;border-radius:1rem 1rem 0 0;padding-bottom:calc(1rem + env(safe-area-inset-bottom));}
 .ps-editor .ps-handles__how {top:auto;bottom:.45rem;}
 .ps-editor .ps-handles [data-tie] {width:2.4rem;height:2.4rem;right:-2.85rem;}
 .ps-editor .ps-handles [data-tie].on-left {right:auto;left:-2.85rem;}
}
@media(max-width:370px){
 .ps-editor .ps-editor__frame > .ps-bar {padding-inline:.48rem;gap:.12rem;}
 .ps-editor .ps-editor__frame > .ps-bar .ps-bar__mark {font-size:1rem;}
 .ps-editor .ps-editor__frame > .ps-bar .ps-bar__primary {margin:0;padding:0 .38rem;font-size:.74rem;}
 .ps-editor .ps-editor__frame > .ps-bar :is(.ps-icon,.ps-editor__play) {width:2.5rem;}
}
.ps-modes [data-draft-state]:empty {display:none;}
@media(max-height:500px) and (orientation:landscape){
 .ps-editor .ps-editor__frame.is-wide .ps-editor__watch {aspect-ratio:16/9;height:auto;}
 .ps-editor .ps-editor__frame.is-wide .ps-editor__info .ps-step {flex-wrap:wrap;}
 .ps-modes [data-draft-state]{display:none;}
 .ps-editor .ps-editor__frame.is-wide {grid-template:'watch head' auto 'watch info' minmax(0,1fr) / minmax(0,1fr) 7.5rem;}
 .ps-editor .ps-editor__frame.is-wide > .ps-bar {display:none;}
 .ps-editor .ps-editor__frame.is-wide .ps-editor__watch {width:min(100%,calc(100dvh*16/9));}
 .ps-editor .ps-editor__frame.is-wide :is(.ps-lens,.ps-lens div,.ps-step) {flex-wrap:wrap;gap:.15rem;}
 .ps-editor .ps-editor__frame.is-wide .ps-step {padding:0;}
 .ps-editor .ps-editor__frame.is-wide .ps-lens [data-expand] {order:-1;}
}
@media(max-width:930px){.ps-editor .ps-editor__frame > .ps-bar .ps-draft-state {display:none;}}
`;
