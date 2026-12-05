# @rizom/site-hub

## 0.2.0-alpha.20

### Patch Changes

- Updated dependencies [[`e26df4d`](https://github.com/rizom-ai/brains/commit/e26df4db77dbcbe3e1e35f2a7cf70f770da45897)]:
  - @rizom/site@0.2.0-alpha.252

## 0.2.0-alpha.19

### Patch Changes

- Updated dependencies [[`a7b9bcb`](https://github.com/rizom-ai/brains/commit/a7b9bcbf3b33566fbbe98aa12ba1afb5681f079a)]:
  - @rizom/site@0.2.0-alpha.251

## 0.2.0-alpha.18

### Patch Changes

- Updated dependencies [[`7bf513f`](https://github.com/rizom-ai/brains/commit/7bf513f877b031fa3a685ae501393fa8b294aec5)]:
  - @rizom/site@0.2.0-alpha.250

## 0.2.0-alpha.17

### Patch Changes

- [#1173](https://github.com/rizom-ai/brains/pull/1173) [`45147c9`](https://github.com/rizom-ai/brains/commit/45147c9d712b146d49b9b5b93e4c528ec766c92e) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The Rizom Foundation's pages move to rizom.ai: its home at `/foundation`, told beside its drawing, with Common Sense at `/common-sense` and the founding-supporters page at `/support`. They wear the Foundation's moss and ask for founding support in the bar.

  The shared chrome now names two sites, rizom.ai and rizom.work. Its footer has three columns: rizom.ai's platform, the Rizom Foundation's pages on rizom.ai, and rizom.work. rizom.ai's footer names the Foundation as publisher, and its bar links the Foundation.

  rizom.work and the hub link the Foundation on rizom.ai. `@rizom/site-rizom-foundation` is no longer built; its pages, drawing and reading layout are part of `@rizom/site-rizom-ai`.

## 0.2.0-alpha.16

### Patch Changes

- Updated dependencies [[`20470e1`](https://github.com/rizom-ai/brains/commit/20470e18a37d7fc60d82f184b414f2bd8f373a27)]:
  - @rizom/site@0.2.0-alpha.249

## 0.2.0-alpha.15

### Patch Changes

- Updated dependencies [[`127222c`](https://github.com/rizom-ai/brains/commit/127222c3e8256a3e650355284a87cfe7b7673bc4)]:
  - @rizom/site@0.2.0-alpha.248

## 0.2.0-alpha.14

### Patch Changes

- [#1043](https://github.com/rizom-ai/brains/pull/1043) [`a900363`](https://github.com/rizom-ai/brains/commit/a900363d7cf32791efc94fe36acba535350e8de0) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub site's footer links Rizom Work and the Rizom Foundation at their own domains, rizom.work and rizom.foundation, instead of rooms on rizom.ai.

## 0.2.0-alpha.13

### Patch Changes

- Updated dependencies [[`d3c1582`](https://github.com/rizom-ai/brains/commit/d3c158253cce4346b1bb95e17083d2a47e30e725)]:
  - @rizom/site@0.2.0-alpha.247

## 0.2.0-alpha.12

### Patch Changes

- Updated dependencies [[`a6da1fa`](https://github.com/rizom-ai/brains/commit/a6da1fa75278644cf8217d8ddceedcddb5154003)]:
  - @rizom/site@0.2.0-alpha.246

## 0.2.0-alpha.11

### Patch Changes

- Updated dependencies [[`b48235b`](https://github.com/rizom-ai/brains/commit/b48235b1589bfcfe46398086b35a678ae0ac7863)]:
  - @rizom/site@0.2.0-alpha.245

## 0.2.0-alpha.10

### Patch Changes

- Updated dependencies [[`60bd903`](https://github.com/rizom-ai/brains/commit/60bd90309108aaa24bf8597d8245260dbc479e39)]:
  - @rizom/site@0.2.0-alpha.244

## 0.2.0-alpha.9

### Patch Changes

- Updated dependencies [[`804a82c`](https://github.com/rizom-ai/brains/commit/804a82c4759f9301bf3fc38948d4529b7c877251)]:
  - @rizom/site@0.2.0-alpha.243

## 0.2.0-alpha.8

### Patch Changes

- Updated dependencies [[`e760242`](https://github.com/rizom-ai/brains/commit/e76024214dbe73dda4eb588cfb487fee6ab190c4)]:
  - @rizom/site@0.2.0-alpha.242

## 0.2.0-alpha.7

### Patch Changes

- [#802](https://github.com/rizom-ai/brains/pull/802) [`86b4c58`](https://github.com/rizom-ai/brains/commit/86b4c582c2cb4982aef3995f38f054e6cea34d70) Thanks [@yeehaa123](https://github.com/yeehaa123)! - Breaking: a route places a schema-first section by its runtime name, `namespace:name` (`home:hero`), the same form every template has. The dotted `home.hero` was rewritten by `defineSite()` only, so a site exported without it rendered nothing for those sections; it is now rejected with the colon spelling to use. `defineSite()` still makes `content.home.hero` the fallback of the section placed as `home:hero`, and validation messages name sections the same way. The bundled sites use the colon form.
- Updated dependencies [[`86b4c58`](https://github.com/rizom-ai/brains/commit/86b4c582c2cb4982aef3995f38f054e6cea34d70)]:
  - @rizom/site@0.2.0-alpha.241

## 0.2.0-alpha.6

### Patch Changes

- Updated dependencies [[`66de6ee`](https://github.com/rizom-ai/brains/commit/66de6ee6c8c1a29d5b4d9220dcc7375dd5e679b0)]:
  - @rizom/site@0.2.0-alpha.240

## 0.2.0-alpha.5

### Patch Changes

- [#772](https://github.com/rizom-ai/brains/pull/772) [`e8446b7`](https://github.com/rizom-ai/brains/commit/e8446b7a3c9f6840cd28d6333f2dfe4d6c32d3d1) Thanks [@yeehaa123](https://github.com/yeehaa123)! - On a phone, the hub's story keeps its drawing in view: a chapter's card takes at most a little over half the screen and scrolls inside itself if it must, the labs chapter shows only the phase being read, the terms chapter shows only the lit holder, and both let their phases and holders stand for their opening paragraph. A card that grows as its chapter reveals a phase or a holder docks again.

## 0.2.0-alpha.4

### Patch Changes

- [#768](https://github.com/rizom-ai/brains/pull/768) [`d3e751f`](https://github.com/rizom-ai/brains/commit/d3e751ff45fb4fc25a8375e399f7e9d6726b2757) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub's story now keeps the hub at its center. It opens on "Programs come and go. The hub stays.", with cohorts flowing in, circling the hub and flowing out, and its first chapter shows the hub as the intake of a pipeline: the region's best lights move into the hub and on to the center.

- [#768](https://github.com/rizom-ai/brains/pull/768) [`d3e751f`](https://github.com/rizom-ai/brains/commit/d3e751ff45fb4fc25a8375e399f7e9d6726b2757) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub's story sets the hub at the center of what it writes down, with the organizations' Brains around it, its members, Rizom B.V. and the Foundation's commons as a ring around everything, and the split of every lab in one line. The network now spreads out from this hub past every edge of the screen: "Seen from here, this hub sits in the middle. Seen from any other, so does that one." Hovering a holder previews it; clicking pins it.

- [#768](https://github.com/rizom-ai/brains/pull/768) [`d3e751f`](https://github.com/rizom-ai/brains/commit/d3e751ff45fb4fc25a8375e399f7e9d6726b2757) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub's story shows what passes through the hub: an organization's team arrives at a lab beside the hub on its 26-week dial, the hub's members come over to deliver, other labs run beside it, and the lab's Brain goes home with the organization, still tied to the hub.

## 0.2.0-alpha.3

### Patch Changes

- [#766](https://github.com/rizom-ai/brains/pull/766) [`a887b2b`](https://github.com/rizom-ai/brains/commit/a887b2bb16f8713c4e011f04b9bfc3f4cafd5876) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub's story shows how the hub fits into Rizom: the hub, the organizations and the members above Rizom B.V. and the Foundation's roots, each holder lit in turn or as the reader points at it, with what each holds. Then the split of every lab flows, sixty to whoever delivers, fifteen to the hub and twenty-five back to the commons, with delivery moving from Rizom B.V. to the hub's certified people.

- [#766](https://github.com/rizom-ai/brains/pull/766) [`a887b2b`](https://github.com/rizom-ai/brains/commit/a887b2bb16f8713c4e011f04b9bfc3f4cafd5876) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub's story shows a lab: one question inside the hub on a dial of twenty-six weeks, from the audit through the pilot, where the hub brings in the people the question needs and every decision gathers in the lab's Brain, to the Brain in use and the Brain going home with the organization. The phase being read lights in the chapter's card, which closes on the Rizom Lab's price.

- [#766](https://github.com/rizom-ai/brains/pull/766) [`a887b2b`](https://github.com/rizom-ai/brains/commit/a887b2bb16f8713c4e011f04b9bfc3f4cafd5876) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub's story closes on the network and the doors: the view widens until the hub is one of many, each linked to its nearest neighbors with none in the middle, and the reader can tap the field to plant another; then three doors, to book a lab, join the practice or run a program, over the field at rest. The header links to the labs and the doors.

## 0.2.0-alpha.2

### Patch Changes

- [#765](https://github.com/rizom-ai/brains/pull/765) [`2d29cf8`](https://github.com/rizom-ai/brains/commit/2d29cf87ab5cbdbce668f5d53aa9be84588be1c2) Thanks [@yeehaa123](https://github.com/yeehaa123)! - The hub's story tells why a hub is needed, in three chapters over the field of lights: the pipeline draining the region into the center, with a count of who left; the cohorts gathering around one connector and scattering when each program ends, with a button that lets the connector leave; and the hub that remembers, where each cohort leaves contours around the hub's Brain, with a switch to see the hub without it, a sparkline and a readout of what is on record. A rail of chapter numbers follows the reader, and on a phone each chapter's card docks below the drawing.

## 0.2.0-alpha.1

### Patch Changes

- [#764](https://github.com/rizom-ai/brains/pull/764) [`cf0b7d9`](https://github.com/rizom-ai/brains/commit/cf0b7d9142034ddbf57648b0c900bfdbda7927a6) Thanks [@yeehaa123](https://github.com/yeehaa123)! - New site for the Rizom hub in Eindhoven: the landing page opens on the region drawn as a field of lights beside "A place that keeps what its ecosystem learns.", under a header with the wordmark, the place and the theme toggle, and a footer with the commons line and the way back to rizom.ai. It wears the rizom.ai theme.
