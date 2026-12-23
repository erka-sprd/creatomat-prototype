---
name: handoff-page
description: Rules for building and editing the handoff/QA pages under /handoff in creatomat-prototype — how a section is structured, how demos are built from the real rail, and when a drawn cursor is required. Use when adding a handoff, adding or changing a section, or building a demo of a designer behaviour.
---

# Handoff pages

Handoffs live in this repo as routes, not as artifacts, so they can use the real
components, icons, fonts, catalogue data and pricing code.

```
app/handoff/page.tsx                    index of documents
app/handoff/<slug>/page.tsx             one document (server, exports metadata)
app/handoff/handoff.css                 --ho-* tokens, demo keyframes
components/handoff/handoff-entries.tsx  the documents' list: title, picture, tint, updated
components/handoff/handoff-index.tsx    the index list
components/handoff/handoff-ui.tsx       shell, nav, section chrome, code-tip drawer
components/handoff/rail-replica.tsx     the product replicas and their demos
components/handoff/<slug>.tsx           the document body (client)
```

## The document

Two typographic worlds share the page and must stay distinguishable: the
document (grey ground, mono kickers, Tailwind green accent — the `--ho-*`
tokens plus `green-400` / `green-700` / `green-100` classes)
and the product replicas inside it, which keep the app's own classes. Never
style a replica with document tokens, and never let document CSS reach into one.

## The brief

Problem, Hypothesis, What win looks like, Result — `Brief` and `BriefCard`.

- **Problem** from the user's point of view: what they do and what happens to
  them ("Users enlarge… without knowing…"), not what the product allows.
- **What win looks like is always a table** — `WinTable`, two columns, **Win**
  and **Signals**. A win is an outcome we want to be true ("Fewer blurry
  prints reach our customers"), not a count ("we know how often…"); its
  signals are what would show it. Plain language on both sides: no event
  names, no formulas, no numbers. Say "conversion rate" for orders. Each
  statement about 10 words (5–15) — e.g. "How often the message comes back
  for the same upload".
- Only signals that can actually be measured.

## Inventory the behaviour before planning sections

A developer rebuilds only what the handoff shows. The details that are easy to
miss are the ones that make the feature feel right, so before choosing
sections, read the feature's code and list everything someone would have to
reproduce. Look in the component, its CSS (`app/globals.css` keyframes, and
the `animate-in`, `transition-*`, `duration-*`, `delay-*` and `ease-*` classes)
and the feature's commit messages (`git log -S<ComponentName>`).

Check every one of these:

- **Motion:** what enters and leaves, in what order, after what delay, and
  with what easing. Overshoot or bounce, staggering, blur, and content that
  eases between sizes (a pill fitting a longer or shorter label).
- **Reduced motion:** what the feature shows instead.
- **State it keeps or drops:** for example, a selection that survives a tap
  on the control, or a value that resets on reopen.
- **Gates:** where the feature is hidden or disabled (product types, modes,
  versions, breakpoints) and what shows in its place.
- **Edge states:** unavailable, empty, loading, too long, and a confirmation
  before a change that can't be undone.

Each item gets its own section, a step in a walkthrough, or a clause in a
section's line. None is dropped silently. A deliberate motion detail, such as
"waits a beat, then rises and bounces", is worth its own section.

Motion shorter than about half a second can't be followed at full speed. Show
it slowed: set `playbackRate` on the real animations (`getAnimations()`), not
on a redrawn copy, and say the speed in the line ("shown at a fifth of its
speed"). A motion section shows only what moves, plus the thing that triggers
it: no phone frame, header or other chrome around it. Keep only the edge it
moves from. Loop the trigger and the motion together.

## The index card's picture

The card loops one characteristic change, simply. It shows only the pieces
that change (no product shot unless the product is the change), large enough
to read, and it moves the way the product does. If the real control eases its
width to fit new content, so does the picture's. Keyframes go in
`handoff.css` as `ho-art-<slug>-*`, with a reduced-motion state that shows the
end of the change.

## A section

Sections are terse by default. Unless asked for more, a section is exactly:

1. `<Kicker>` — `§n · Short label`
2. `<SectionHead title="…" />` — names the change, no trailing explainer
3. one line of copy in a `<p>` — a sentence, not a paragraph
4. one `<Demo>` holding the thing itself

No chips, no gesture callouts, no file links, no code tips unless the user asks
for them. When a section loses its last code-tip button, delete the tip from the
`TIPS` record too, and drop imports that fall out of use.

Standard demo frame: `<Demo padding="px-3.5 py-[46px]" className="overflow-x-auto">`
wrapping `<div className="flex justify-center">`. The rail is `RAIL_WIDTH_PX`
(470) wide — its real width, so the swatch grid resolves to its real cell size —
and `RAIL_HEIGHT_PX` (600) tall.

A panel that hangs off the rail in the product should hang off the demo frame
here too — `className="overflow-visible"` rather than `-auto`. Escaping the
white frame is the honest geometry; laying the panel out beside the rail to make
it fit is not.

Keep the left nav labels in step with the section headings.

## Demos are the real thing

- Markup and class names are lifted verbatim from `components/designer.tsx`.
- The product comes from `loadCatalog()`, with a fallback so an unreachable
  catalogue host degrades instead of breaking the page.
- Money is computed by the app's own code — `lib/print-area-pricing.ts`,
  `lib/volume-discount.ts`. **Never type a number into a handoff.** If the copy
  mentions a percentage or a price, derive it too.
- One implementation per piece. If a demo and a live surface both need the size
  sheet, extract the shared part (`SizeSheetBody`, `SizeTrigger`, `TierHint`,
  `StagedRail`) rather than copying markup that will drift.
- State the few things that are faked, in a comment at the top of the file.

## Cursors — required for any fixed hover state

**If a demo shows something that only appears on hover, and shows it fixed
rather than animated, it must carry a drawn cursor.** Without one the reader
takes the tooltip or panel to be permanently visible.

Use `<ParkedCursor>`; in the replicas, passing `pinned` already draws it, so
that the two cannot come apart.

**Which glyph: mirror the product.** Read `components/designer.tsx` and find
what the element actually sets:

| Product's cursor | Glyph |
|---|---|
| `cursor-pointer` (buttons, swatches, the size trigger, steppers) | `CursorHand` |
| default / `cursor-default` (the sold-out list, the tier chevron span) | `CursorArrow` |

Two known cases: the sold-out size list and the volume-discount chevron are both
plain spans at `cursor: default` — arrow, not hand. Check before assuming; a
hand on something that isn't clickable is a lie about the interface.

**Put the cursor ON the target, not beside it.** A cursor parked under or next
to an element reads as pointing at nothing. `ParkedCursor` offsets the glyph so
its *tip* lands where you position it — the arrow's tip sits at (4,2) inside its
24px box, the hand's fingertip near (11,3) — so position the tip somewhere
inside the element's box. Anywhere on it will do; it need not be the centre.

## Scripted walkthroughs

When a section shows a sequence rather than a state:

- 1–2 seconds of stillness on each beat — a developer has to be able to follow.
- Loop, and reset cleanly at the top.
- Nothing interactive: `[&_*]:pointer-events-none` on the container. A
  half-driven surface that also accepts clicks fights its own script.
- **Measure the pointer's targets at runtime** (`data-demo`, `data-demo-row`
  hooks + `getBoundingClientRect`). Hardcoded coordinates go stale silently the
  first time a padding value moves.
- A plain panel, not a Radix portal, so the drawn cursor can sit above it
  without a stacking-context fight.
- Honour `prefers-reduced-motion` for CSS-driven loops.
- Give a long loop an **Auto play** switch (`KitSwitch`, under the demo).
  Switching it off stops the loop where it stands rather than resetting it — a
  reader who paused to study something should keep looking at it.
- Light the "If → Then" steps strictly in order, 1 → 2 → 3, in one pass.
  Never replay earlier steps within a loop; if a rule needs a second
  run-through, give it its own section. One rule per section once a section
  gets crowded.

## Mobile versions

Every scripted demo of something that also exists on a phone gets a Desktop /
Mobile switch (`DeviceDemo`), its mobile version rendered in a narrow iframe
(`app/handoff-frame/<slug>/[scene]`) so the designer's own mobile components
lay out as on a phone.

- **The phone is always an iPhone 12 mini: 375 × 812** — `PhoneFrame`
  (`components/handoff/phone-frame.tsx`), its size in `lib/handoff-phone.ts`.
  Never draw a phone of another size, and never type the size in a scene;
  derive the canvas height from `PHONE_VIEWPORT_H`, the page's height.
- The frame draws the status bar around the Dynamic Island on top and Safari's compact
  tab bar (iOS 26: back, address pill, more) over the home indicator at the
  bottom; scenes never draw them.
- Inside it: the site header, then the designer's real mobile header, view
  dots and dock; panels open as the bottom drawer; a fingertip replaces the
  cursor.
- A phone has no hover: drop hover steps from the mobile version, and give a
  hover-only rule no Mobile tab at all — say so in the section's line.

## Traps already hit

- `app/handoff/handoff.css` is **not** in a Tailwind layer, so it outranks
  utility classes wherever it reaches. Keep prose rules to direct children
  (`.ho-prose > :where(p)`), or they resize text inside the replicas.
- `--ho-*` tokens live on `:root`, not on `.handoff` — Radix portals render
  outside the wrapper and would resolve none of them.
- Scripted triggers have no Radix `data-state`, so `data-[state=open]:` styling
  never fires. State the open look from the prop as well.
- Tailwind v4 compiles `translate-x` and `rotate-180` to standalone properties:
  `transition-[translate]` / `transition-[rotate]`, never `transition-transform`.
- House style is semicolon-free. A bare `npx prettier` run adds them — there is
  no config in this repo.

## Before handing it over

- Refresh the document's `updated` date and time in
  `components/handoff/handoff-entries.tsx` — the nav card's lip and the index
  card both show it.
- `./node_modules/.bin/next build` from the repo root (the working directory can
  drift — check `pwd`).
- Never commit or push unless asked in that moment.
