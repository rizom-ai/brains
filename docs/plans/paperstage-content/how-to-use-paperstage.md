---
title: How to use Paperstage
slug: how-to-use-paperstage
status: published
author: Paperstage
stage: riso
tutorial: true
actionLabel: Make one
actionHref: /write
description: The full tutorial. A paperstage is a markdown outline that plays like a stage of cut-out layers. This one builds a landscape, takes it apart, and builds it back a move at a time.
---

<!-- .actor: id="sky" src="paperstage-sky" alt="A printed sky in pink and blue ink, two clouds" place="top" size="full" depth="far" enter="fade" keep -->

# How to use Paperstage

Every move a paperstage can make, one screen at a time, and the markdown that makes it.

## A stage of layers

<!-- .screen: heading="hidden" -->

<!-- .actor: id="mountains" src="paperstage-mountains" alt="A far range of mountains" place="bottom" size="full" depth="far" enter="rise" keep -->
<!-- .actor: id="moon" src="paperstage-moon" alt="The moon" place="top-right" size="s" depth="far" enter="drop" keep -->
<!-- .actor: id="hills" src="paperstage-hills" alt="Rolling hills" place="bottom" size="full" depth="back" enter="rise" keep -->
<!-- .actor: id="meadow" src="paperstage-meadow" alt="A meadow bank with yellow flowers" place="bottom" size="full" depth="near" enter="rise" keep -->
<!-- .actor: id="pines" src="paperstage-pines" alt="A stand of pines" place="bottom-left" size="l" depth="near" enter="grow" pivot="bottom" keep -->
<!-- .actor: id="grass" src="paperstage-grass" alt="Tall grass" place="bottom" size="full" depth="front" enter="rise" keep -->
<!-- .actor: id="s1" src="paperstage-star" alt="A star" place="top-left" size="xs" enter="pop" keep -->
<!-- .actor: id="s2" src="paperstage-star" alt="A star" place="left" size="xs" enter="pop" keep -->
<!-- .actor: id="s3" src="paperstage-star" alt="A star" place="bottom-left" size="xs" depth="front" enter="pop" keep -->
<!-- .thread: from="s1" to="s2" straight keep id="t1" -->
<!-- .thread: from="s1" to="s3" straight keep id="t2" -->

<!-- .place: top -->

Every piece of this scene is a layer, written in markdown. Let's take it apart.

## Pulled apart

<!-- .screen: heading="hidden" -->

<!-- .remove: grass -->
<!-- .remove: pines -->
<!-- .remove: meadow -->
<!-- .remove: t1 -->
<!-- .remove: t2 -->
<!-- .remove: s1 -->
<!-- .remove: s2 -->
<!-- .remove: s3 -->
<!-- .remove: hills -->
<!-- .remove: moon -->
<!-- .remove: mountains -->
<!-- .remove: sky -->

<!-- .place: center -->

An empty stage. Now build it back, one move at a time.

## Every heading is a screen

<!-- .screen: heading="top" -->

<!-- .actor: src="paperstage-sky" alt="A printed sky in pink and blue ink, two clouds" place="top" size="full" depth="far" enter="fade" keep -->
<!-- .actor: id="mountains" src="paperstage-mountains" alt="A far range of mountains" place="bottom" size="full" depth="far" enter="rise" keep -->

<!-- .place: top -->

```md
## Every heading is a screen
```

A `##` heading starts a screen, and what you write under it comes on as its layers. Press → to go on.

## Pictures are layers too

<!-- .screen: heading="top" -->

<!-- .actor: id="hills" src="paperstage-hills" alt="Rolling hills" place="bottom" size="full" depth="back" enter="rise" keep -->

<!-- .place: top -->

```md
<!-- .actor: src="hills" place="bottom"
     size="full" enter="rise" -->
```

A cut-out, an image with a transparent background, enters with a move: rise, drop, pop, grow, raise or turn.

## Everything has a place

<!-- .screen: heading="top" -->

<!-- .actor: id="moon" src="paperstage-moon" alt="The moon" place="top-right" size="s" depth="far" enter="drop" keep -->

<!-- .place: top -->

```md
<!-- .place: right -->
```

Words and pictures slide in from the edge they are placed at: the sides, the top, the bottom or the corners.

## A beat at a time

<!-- .screen: heading="top" -->

<!-- .actor: id="s1" src="paperstage-star" alt="A star" place="top-left" size="xs" enter="pop" keep -->
<!-- .actor: id="s2" src="paperstage-star" alt="A star" place="left" size="xs" enter="pop" beat="1" keep -->
<!-- .actor: id="s3" src="paperstage-star" alt="A star" place="bottom-left" size="xs" depth="front" enter="pop" beat="2" keep -->

<!-- .place: top -->

```md
<!-- .actor: src="star" beat="1" -->
```

A beat holds a layer back until the next press, so a scene, or an argument, builds the way you tell it.

## Keep a layer in view

<!-- .screen: heading="top" -->

<!-- .actor: id="pines" src="paperstage-pines" alt="A stand of pines" place="bottom-left" size="l" depth="near" enter="grow" pivot="bottom" keep -->

<!-- .place: top -->

```md
<!-- .actor: src="pines" keep -->
```

A kept layer stays through the next screens: that is how this scene comes back.

## Near and far

<!-- .screen: heading="top" -->

<!-- .actor: id="meadow" src="paperstage-meadow" alt="A meadow bank with yellow flowers" place="bottom" size="full" depth="near" enter="rise" keep -->
<!-- .actor: id="grass" src="paperstage-grass" alt="Tall grass" place="bottom" size="full" depth="front" enter="rise" keep -->

<!-- .place: top -->

```md
<!-- .actor: src="grass" depth="front" -->
```

Five depths, far to front. Far layers stand in the air, paler and softer.

## Take one off

<!-- .screen: heading="top" -->

<!-- .actor: id="cloud" src="paperstage-cloud" alt="A cloud in front of the moon" place="top-right" size="m" enter="drop" -->

<!-- .remove: cloud beat="1" -->

<!-- .place: top beat="1" -->

```md
<!-- .remove: cloud -->
```

A remove takes one named layer off, and the stage shows what stood behind it.

## Turn a screen over

<!-- .screen: role="counter" heading="top" -->

<!-- .place: top -->

```md
<!-- .screen: role="counter" -->
```

The front states one side…

<!-- .back -->

<!-- .place: top -->

```md
<!-- .back -->
```

…and the back the other. Keep it for a real contrast.

## Detail behind a screen

<!-- .screen: heading="top" -->

<!-- .place: top -->

```md
### What sits behind
```

A `###` heading holds detail behind its screen, opened only when someone asks. Open it from the bar, or swipe up.

### What sits behind

The figures, the evidence and the long version. The same paperstage runs three minutes or thirty.

## Lines between ideas

<!-- .screen: heading="top" -->

<!-- .thread: from="s1" to="s2" straight keep id="t1" -->
<!-- .thread: from="s1" to="s3" straight keep id="t2" -->

<!-- .place: top -->

```md
<!-- .thread: from="a" to="b" straight -->
```

A thread joins two named layers: a line of light, or, without `straight`, a line that sags like a root.

## Your turn

<!-- .screen: heading="hidden" -->

<!-- .place: top -->

The whole stage is back, and now you know how it was made.

**[Make one →](/write)**

[See the gallery →](/paperstages)
