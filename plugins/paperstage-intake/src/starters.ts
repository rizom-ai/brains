// Small, complete talks, rather than template metadata. The same Markdown is
// handed to the editor, the player and anyone who downloads a copy.
export const STARTS = [
  {
    title: "Explain",
    shape: "Make a connection",
    art: "paperstage-star",
    paper: "#15768b",
    outline: `---
stage: riso
---
<!-- .actor: src="paperstage-sky" alt="Blue and pink printed sky" place="top" size="full" depth="far" keep -->
<!-- .actor: src="paperstage-mountains" alt="Distant hills" place="bottom" size="full" depth="back" keep -->
<!-- .actor: id="star" src="paperstage-star" alt="A paper star" at="50% 72%" width="13%" enter="drop" keep -->

# Finding a pattern

## One point
<!-- .screen: heading="hidden" -->
<!-- .change: star at="25% 64%" -->
<!-- .place: top -->

One point tells us **where**.

<!-- .actor: id="next" src="paperstage-star" alt="A second star" at="72% 50%" width="12%" enter="pop" beat="1" keep -->
<!-- .thread: from="star" to="next" straight beat="1" keep -->
<!-- .place: replace -->

Two give us **a direction**.

## A pattern
<!-- .screen: heading="hidden" -->
<!-- .actor: id="third" src="paperstage-star" alt="A third star" at="46% 73%" width="10%" enter="pop" -->
<!-- .thread: from="next" to="third" straight -->
<!-- .thread: from="third" to="star" straight -->
<!-- .place: top -->

Three make a shape we can recognise.
`,
  },
  {
    title: "Convince",
    shape: "Turn an objection over",
    art: "org-tree",
    paper: "#e17f45",
    outline: `---
stage: riso
---
<!-- .actor: src="org-town-far" alt="Rooftops in the distance" place="bottom" depth="far" size="full" keep -->
<!-- .actor: src="paperstage-grass" alt="A grassy verge" place="bottom" depth="front" size="full" keep -->
<!-- .actor: id="tree" src="org-tree" alt="A spreading tree" at="82% 95%" pivot="bottom" width="26%" keep -->

# A cooler street

## The case
<!-- .screen: role="counter" heading="hidden" -->
<!-- .place: left -->

We need **more shade** on the walk to school.

<!-- .back -->
<!-- .place: left -->

But new trees take years to grow.

## A first step
<!-- .screen: heading="hidden" -->
<!-- .change: tree at="70% 98%" width="45%" -->
<!-- .place: top-left -->

Put up a canopy today. Plant for tomorrow.
`,
  },
  {
    title: "Teach",
    shape: "Reveal, then explore",
    art: "les-hourglass",
    paper: "#383780",
    outline: `---
stage: theatre
---
<!-- .actor: src="les-sky-night" alt="Stars in the night sky" place="top" size="full" depth="far" keep -->
<!-- .actor: src="les-mountains" alt="Mountains on the horizon" place="bottom" size="full" depth="back" keep -->
<!-- .actor: id="time" src="les-hourglass" alt="An hourglass" at="84% 61%" width="12%" enter="rise" keep -->

# A look back in time

## A question
<!-- .screen: heading="hidden" -->
<!-- .change: time at="24% 62%" width="17%" -->
<!-- .place: top -->

How old is the sunlight we see?

<!-- .actor: src="les-sun-2" alt="The Sun" at="72% 60%" width="24%" beat="1" enter="pop" -->
<!-- .place: replace -->

About **eight minutes** old.

### How do we know?

Distance divided by speed: 150 million kilometres at about 300,000 kilometres a second.

## Further away
<!-- .screen: heading="hidden" -->
<!-- .actor: src="les-stars" alt="A cluster of stars" at="70% 60%" width="33%" -->
<!-- .place: top -->

What about the light from another star?
`,
  },
  {
    title: "Pitch",
    shape: "Problem to proof",
    art: "pit-hands",
    paper: "#e9ba56",
    outline: `---
stage: grocer
---
<!-- .actor: src="pit-sky" alt="A sunny morning" place="top" size="full" depth="far" keep -->
<!-- .actor: src="pit-skyline" alt="The city skyline" place="bottom" size="full" depth="back" keep -->
<!-- .actor: id="shelf" src="pit-shelf" alt="A pantry shelf" at="85% 70%" width="19%" keep -->

# A pantry for the block

## The problem
<!-- .screen: heading="hidden" -->
<!-- .change: shelf at="24% 62%" width="24%" -->
<!-- .place: right -->

Good food goes unused, just a door apart.

## The idea
<!-- .screen: heading="hidden" -->
<!-- .actor: src="pit-hands" alt="Two neighbours sharing a jar" at="69% 60%" width="36%" enter="slide-right" -->
<!-- .place: top -->

One shared shelf in the lobby.

## The pilot
<!-- .screen: heading="hidden" -->
<!-- .place: right -->

Try one building for a month. Count the jars that find a home.

### What would success look like?

Fewer unopened jars in the bin.
`,
  },
  {
    title: "Tell a story",
    shape: "Follow a character",
    art: "ag-kite",
    paper: "#c84461",
    outline: `---
stage: riso
---
<!-- .actor: src="paperstage-sky" alt="A bright printed sky" place="top" size="full" depth="far" keep -->
<!-- .actor: src="paperstage-mountains" alt="Distant mountains" place="bottom" size="full" depth="back" keep -->
<!-- .actor: src="paperstage-hills" alt="A pink hill" place="bottom" size="full" depth="near" keep -->
<!-- .actor: id="kite" src="ag-kite" alt="A paper kite" at="15% 46%" width="14%" keep -->

# The runaway kite

## A gust
<!-- .screen: heading="hidden" -->
<!-- .change: kite at="70% 42%" -->
<!-- .place: left -->

The string slipped away.

## Over the hill
<!-- .screen: heading="hidden" -->
<!-- .change: kite at="85% 27%" width="8%" -->
<!-- .place: left -->

For a moment it was a bird.

## Home
<!-- .screen: heading="hidden" -->
<!-- .change: kite at="30% 51%" width="19%" -->
<!-- .place: right -->

Then the wind brought it back.
`,
  },
] as const;

export function intentionCards(): string {
  return `<div class="ps-starts" role="group" aria-label="Start with a structure">${STARTS.map((s, i) => `<button type="button" data-intent="${i}"><span style="--tint:${s.paper}"><img alt="" data-start-art="${s.art}"></span><strong>${s.title}</strong><small>${s.shape}</small></button>`).join("")}</div>`;
}

export const START_SCRIPT: string = String.raw`
  const starts = ${JSON.stringify(STARTS.map((entry) => entry.outline))};
  starter.querySelector('.ps-starts')?.addEventListener('click', (event) => {
    const choice = event.target.closest('[data-intent]');
    if (!choice || starter.hidden || !putOutline(starts[Number(choice.dataset.intent)], "give")) return;
    close();
    baseline = text.value;
    edited = false;
    placeCaret(screenHome(text.value, 0));
    text.scrollTop = 0;
    play();
    if (onPhone()) toStage();
    goTo(0);
    teachFirstEdit();
  });
`;

export const START_CSS = `
.ps-starts { display:grid; grid-template-columns:repeat(5,minmax(0,1fr)); margin: 0 0 1.8rem; gap:.75rem; }
.ps-starts button { color:inherit; background:none; font:inherit; text-align:left; cursor:pointer; border:0; padding:0; min-width:0; }
.ps-starts button span { position:relative; display:grid; place-items:center; height:clamp(5rem,13vh,8rem); overflow:hidden; border-radius:3px; isolation:isolate; background:radial-gradient(#fff3 .8px,transparent 1px) 0 0/4px 4px,var(--tint); box-shadow:0 3px 0 color-mix(in srgb,var(--tint),black 30%); }
.ps-starts button span::before { content:''; position:absolute; inset:65% -20% -55%; background:#160d342a; border-radius:50%; transform:rotate(-10deg); }
.ps-starts button:nth-child(even) span::before { transform:rotate(12deg); }
.ps-starts img { position:absolute; width:78%; height:78%; object-fit:contain; filter:drop-shadow(2px 5px 1px #20133038); }
.ps-starts strong,.ps-starts small {display:block;line-height:1.2;}
.ps-starts strong { font:700 1.12rem/1.2 var(--ps-serif); margin:.72rem 0 .19rem; }
.ps-starts small { color:var(--ps-soft); font-size:.78rem; }
.ps-starts button:is(:hover,:focus-visible) strong {color:var(--ps-accent); text-decoration: underline; text-underline-offset:3px;}
@media(prefers-reduced-motion:no-preference){.ps-starts img{transition:transform .25s ease-out}.ps-starts button:is(:hover,:focus-visible) img{transform:translateY(-4%) rotate(-5deg) scale(1.06)}}
@media(max-width:650px){.ps-starts{display:flex;overflow:auto;scroll-snap-type:x proximity; padding:3px 1rem .5rem; margin:0 -1rem 1.1rem;scrollbar-width:thin}.ps-starts button{flex:0 0 8.3rem;scroll-snap-align:center}.ps-starts small{font-size:.75rem}.ps-starts button span{height:5.6rem}}
`;
