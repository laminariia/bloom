---
name: Bloom
description: A home arm-rehabilitation game where every recognised movement embroiders a cross-stitch garden.
colors:
  aida: "#e6efe2"
  aida-hole: "#c5d6c3"
  linen: "#f7faf4"
  ink: "#1d3a2a"
  ink-soft: "#46604f"
  leaf: "#2f6b34"
  leaf-deep: "#23542a"
  leaf-soft: "#d6e8cc"
  rose: "#b83a5e"
  rose-soft: "#f6dde4"
  rose-deep: "#7d1f3c"
  sun: "#e9a93a"
  sun-soft: "#fbedc9"
  water: "#2f6fb3"
  water-soft: "#dbe9f7"
  bark: "#6e4a2f"
typography:
  display:
    fontFamily: "Golos Text, system-ui, sans-serif"
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.11
  headline:
    fontFamily: "Golos Text, system-ui, sans-serif"
    fontSize: "1.875rem"
    fontWeight: 700
    lineHeight: 1.2
  title:
    fontFamily: "Golos Text, system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.33
  body-lead:
    fontFamily: "Golos Text, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.4
  body:
    fontFamily: "Golos Text, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Golos Text, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.55
  button:
    fontFamily: "Golos Text, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 650
    lineHeight: 1.4
rounded:
  focus: "0.75rem"
  tile: "1rem"
  button: "1.25rem"
  panel: "1.5rem"
  canvas: "18px"
  pill: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "20px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.leaf}"
    textColor: "#ffffff"
    typography: "{typography.button}"
    rounded: "{rounded.button}"
    padding: "0 32px"
    height: "64px"
  button-primary-hover:
    backgroundColor: "{colors.leaf-deep}"
  button-quiet:
    backgroundColor: "{colors.linen}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.button}"
    padding: "0 32px"
    height: "64px"
  button-quiet-hover:
    backgroundColor: "#ffffff"
  button-stop:
    backgroundColor: "{colors.rose-soft}"
    textColor: "{colors.rose-deep}"
    typography: "{typography.label}"
    rounded: "{rounded.button}"
    padding: "0 20px"
    height: "56px"
  button-stop-hover:
    backgroundColor: "#f1cbd6"
  panel-linen:
    backgroundColor: "{colors.linen}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "24px"
  chip-drops:
    backgroundColor: "{colors.water-soft}"
    textColor: "{colors.water}"
    rounded: "{rounded.pill}"
    padding: "6px 16px 6px 10px"
  chip-tasks:
    backgroundColor: "{colors.leaf-soft}"
    textColor: "{colors.leaf-deep}"
    rounded: "{rounded.pill}"
    padding: "6px 16px 6px 10px"
  nav-item:
    textColor: "{colors.ink-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.tile}"
    padding: "0 20px"
    height: "48px"
  nav-item-active:
    backgroundColor: "{colors.leaf-soft}"
    textColor: "{colors.leaf-deep}"
  list-row:
    backgroundColor: "{colors.aida}"
    rounded: "{rounded.tile}"
    padding: "16px 20px"
---

# Design System: Bloom

## Overview

**Creative North Star: "The Embroidered Sampler"**

Bloom is a cross-stitch sampler worked on pale mint aida. The page itself is the canvas: its hole grid shows through everywhere, and the garden is a framed sampler whose every plant, tree, cloud, drop and fruit is a true X-stitch pattern snapped to the canvas grid. Each recognised arm movement adds stitches, and stitches never come undone. The system refuses both the glossy casual-farm look and the clinical dashboard.

Everything outside the sampler is linen and thread. Panels are pale linen pieces with a dashed running-stitch inner edge instead of borders or shadows; buttons carry the same stitched edge in their own thread colour. Type is one family, Golos Text, set large and plain, because the people using it are often older, recovering from a stroke, with reduced vision and fine-motor control. One obvious action per screen, very large targets, and a safety exit that is always present.

Density is low and the hierarchy is blunt: the embroidered garden fills most of the first viewport, the primary action sits directly under (or, on phones, sticky over) it, and secondary text stays short.

**Key Characteristics:**
- Pale mint aida ground with a visible 14px hole grid on every page.
- Garden drawn as grid-snapped cross-stitch inside a rose dashed sampler border with corner motifs.
- Linen panels with a dashed running-stitch inner edge; no shadows, no solid borders.
- Golos Text only, large and plain; tabular numerals for counts.
- Primary targets 64–80px tall; the safety button is always on screen during a session.
- Stitch-by-stitch growth as the signature motion.

## Colors

A soft botanical palette: pale mint canvas, deep spruce ink, and embroidery-floss accents that each mean one thing.

### Primary
- **Garden Leaf** (leaf): the single action colour. Primary buttons, links, the arm meter fill, the wordmark (in Leaf Deep). Hover deepens to **Leaf Deep**.
- **Leaf Wash** (leaf-soft): active nav item and the tasks counter chip.

### Secondary
- **Sampler Rose** (rose): the thread of the sampler frame, the selection outline around a chosen plot or the tree, and the target mark on the arm meter. Never a fill for large areas.
- **Rose Wash** (rose-soft) with **Rose Thread** (rose-deep) text: the safety button, the emergency notice and the "тест" tag. Rose here means "stop / care", never decoration.

### Tertiary
- **Sunflower** (sun): focus ring, the "changed plot" glow outline, the movement arc in the demo, the hold state of the arm meter. **Sun Wash** (sun-soft): text selection and the storage-error banner.
- **Cornflower Water** (water) on **Water Wash** (water-soft): drops, the in-game currency, everywhere it is counted.
- **Bark** (bark): tree trunks and soil family; reserved for the embroidery.

### Neutral
- **Aida** (aida): page and header background, inner tiles (history rows, reward stage).
- **Aida Hole** (aida-hole): the hole dots of the canvas texture, empty track of the arm meter, scrollbar.
- **Linen** (linen): panels, dialogs, quiet buttons, phone tab bar.
- **Spruce Ink** (ink): all body text; at 35–40% opacity it is the modal scrim.
- **Spruce Ink Soft** (ink-soft): secondary text, inactive nav, the running-stitch edge (at 22% alpha).

### Floss palette
The embroidery uses its own floss table (`src/lib/patterns.ts`, `FLOSS`): two leaf greens and a crown green, chamomile white with yolk yellow, tulip red and pink, cornflower blue and violet, sunflower gold and seed brown, soil and trunk browns, apple red, water blues. Each stitch is two strokes: the under-thread is the floss colour darkened to 80%, the top thread is the floss colour. Floss colours belong to the embroidery only; UI chrome uses the theme tokens.

### Named Rules
**The One Meaning Rule.** Each floss accent carries one meaning: leaf = act, rose = frame / select / stop, sun = attention and focus, water = drops. Do not reuse an accent for a different job.

**The Canvas Shows Through Rule.** The aida hole grid is the background of every screen. Never cover it with a flat full-bleed colour or a gradient.

## Typography

**Display Font:** Golos Text (with system-ui, sans-serif)
**Body Font:** Golos Text
**Label Font:** Golos Text

**Character:** One humanist grotesk with full Cyrillic, set large and plain so it reads at a distance from a laptop on a table. Weight, not size jumps or ornament, carries hierarchy.

### Hierarchy
- **Display** (700, 2.25rem, 1.11): the single question on a step screen ("Какой рукой будем заниматься?"); 1.875rem on phones.
- **Headline** (700, 1.875rem, 1.2): dialog and step titles ("Задание выполнено", "Остановитесь и отдохните").
- **Title** (700, 1.5rem, 1.33): panel headings on the progress page; also the Bloom wordmark (with tight tracking, in Leaf Deep).
- **Body Lead** (400, 1.25rem, 1.4): instructions, dialog copy, reward change line, history row titles (600).
- **Body** (400, 1.125rem, 1.5): base text size for the whole app; nothing reading-critical goes below it except one-word chips.
- **Label** (600, 1.125rem): nav items, safety button, stat captions (400, in Ink Soft).
- **Button** (650, 1.25rem): standard buttons; the garden's start button steps up to 1.5rem.

Counts (drops, tasks, reps, stats) use tabular numerals at 1.25–1.875rem bold.

### Named Rules
**The 18px Floor Rule.** Body text is 1.125rem; instructions are 1.25rem. Do not set running copy smaller.

**The One Family Rule.** Golos Text for everything. No second face, no uppercase tracked labels.

## Layout

The canvas grid is the literal layout armature. The garden is an SVG whose coordinates are counted in canvas cells (10 units per cell); the tree, the plots (11×16 cells each) and every decoration are placed on whole cells.

- **Wide (≥768px):** garden 92×48 cells, tree on the left, 4×2 plots across, decor in the sky and grass row; below it a two-column row: plot info panel (fluid) and the start button column (320px).
- **Phone (<768px):** garden 51×77 cells, tree on top, **4×2 plots** below it so the whole garden fits in the first screen. The start button (80px tall) is fixed above the bottom tab bar, with a one-line hint above it; the page pads its bottom (176px) so nothing hides behind it.
- **Container:** max 72rem (1152px), side padding 16px, 24px from 640px.
- **Rhythm:** 20–24px between blocks, 24px panel padding (32px from 640px), 12px between list rows, 8px inside chips and nav.
- **Header:** sticky, 72px tall, on aida (wordmark, nav, counters). Below 640px the nav moves to a fixed linen tab bar at the bottom, respecting the safe-area inset.
- **Session screens:** single centred column (max 48rem) for choice steps; the play step pairs the camera/game panel with a demo and controls column, with the safety button in the header row at all times.

## Elevation & Depth

Bloom is flat. There are no box-shadows anywhere in the build. Depth comes from material: aida canvas at the bottom, linen pieces laid on it, and thread stitched into both. Dialogs separate from the page with a Spruce Ink scrim at 35–40% opacity, not with a shadow.

### Named Rules
**The Running-Stitch Edge Rule.** A container is defined by a dashed running-stitch line set 7px inside its edge (2px, Spruce Ink Soft at 22%), never by a solid border or a drop shadow.

**The Thread Is the Line Rule.** Every line in the world is a thread: dashed and round-capped. Solid hairlines appear only in the printed chart grid of a locked plot, because a chart is print, not stitching.

## Shapes

Soft, generously rounded pieces of fabric. Panels round at 1.5rem, buttons at 1.25rem, inner tiles at 1rem, chips and the arm meter fully round, the garden canvas at 18px. Every inner stitched edge follows its container's radius minus its inset. Inside the canvas the opposite holds: stitches are square cells, and nothing in the embroidery is curved except what the X-pattern approximates.

## Components

### Buttons
Big, soft and stitched: each button carries a dashed inner edge in its own text colour at 35% opacity, 5px inside.
- **Shape:** gently rounded (1.25rem), inner stitch radius 0.9rem.
- **Primary:** Garden Leaf with white text, 64px minimum height, 32px side padding, 650 weight. The garden's "Начать занятие" is 80px tall and 1.5rem with a filled play icon.
- **Quiet:** Linen with ink text; hover brightens to white. Used for the second choice in a dialog ("Завершить занятие").
- **Stop (safety):** Rose Wash with Rose Thread text and a heart-pulse icon, 56px tall, always present during a session; opens an alert dialog whose only action is to end the session.
- **Hover / Focus / Active:** hover darkens or lightens the fill; press scales to 0.97 over 160ms on the expo-out curve; focus is a 3px Sunflower outline, 3px offset. Disabled is 45% opacity.

### Chips
- **Counters:** pill-shaped, a soft wash with its strong colour as text: drops in Water Wash with a stitched drop icon, tasks in Leaf Wash with a check icon. Numbers are tabular at 1.25rem.
- **Tag:** small Rose Wash pill with Rose Thread text for the "тест" marker.

### Cards / Containers
- **Corner Style:** 1.5rem.
- **Background:** Linen on aida.
- **Shadow Strategy:** none (see Elevation & Depth).
- **Border:** none; the running-stitch inner edge.
- **Internal Padding:** 24px, 32px from 640px. Inner rows sit on aida tiles (1rem radius, 16px × 20px padding).

### Navigation
Wordmark left, two items, counters right. Items are 48px tall, 1.125rem semibold with a 24px outline icon; inactive in Ink Soft with a linen hover, active on Leaf Wash in Leaf Deep with `aria-current`. On phones a fixed linen tab bar holds the same two items as 64px stacked icon-and-label tabs.

### Embroidered Garden (signature)
The sampler: aida canvas (18px radius) inside a rose dashed border (8/6 dash, 55% opacity) with a small rose-and-yolk cross motif in each corner. The tree, plots and decor are X-stitch patterns on the grid. **Free plots** show only stitched soil. **Locked plots** are drawn as printed charts: a pale linen square ruled in a thin chart grid (every fifth line heavier) with a padlock outline, i.e. the pattern not yet stitched. **Selection** is a rose dashed outline; a **changed plot** glows with a pulsing Sunflower dashed outline until it is noticed and re-stitches itself.

### Stitch-by-stitch growth (signature motion)
When a plant changes stage its stitches appear one by one, bottom row first: each cross scales from 0.2 and rotates from -35° over 420ms on the expo-out curve, staggered 6–18ms per stitch. The reward dialog replays this for the changed plot or the earned drop/apple.

### Rep stitches
Reps in a task are a row of cells: done reps are rose X-stitches (the newest one sews itself in), remaining reps are dashed chart squares. Paired with an "N из M" count in 1.5rem bold.

### Movement demo
The arm-exercise figure is drawn as backstitch: thick dashed ink strokes with canvas gaps, the working arm in Garden Leaf, the path as a dashed Sunflower arc. It is deliberately not grid-snapped: continuous rotation is the instruction, and a stepped grid would misteach the movement.

### Arm meter
A 28px pill track in Aida Hole; the fill is Garden Leaf while moving, Sunflower while holding, with a rose target tick that overhangs the track.

## Do's and Don'ts

### Do:
- **Do** keep the aida hole grid visible behind every screen.
- **Do** draw any new garden object as an X-stitch pattern in the floss table, snapped to whole canvas cells.
- **Do** define containers with the dashed running-stitch inner edge on linen (1.5rem radius).
- **Do** keep primary actions at least 64px tall (56px for the safety button and secondary actions in tight rows), and give phone users the start button fixed above the tab bar.
- **Do** keep the safety button on screen for the whole session.
- **Do** pair every reward with its visible garden change, stitched in on screen.
- **Do** honour reduced motion: stitch-in and the plot glow switch off, and framer-motion follows the user setting.

### Don't:
- **Don't** add box-shadows or solid borders to panels or buttons.
- **Don't** grid-snap the movement demo; its continuous rotation is the instruction.
- **Don't** use a second typeface, uppercase tracked labels, or body copy below 1.125rem.
- **Don't** use rose for anything but the frame, selection and stop/care; don't use leaf for anything but the action.
- **Don't** make the garden glossy, gradient-lit or 3D; it is thread on canvas.
