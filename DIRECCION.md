# Hearth & Beam Pipeline — Design direction (redesign)

Built with the web-anti-generica skill and its library (Biblioteca Webs Premium v2).
Linear is only the bar for finish; nothing here copies its layout.

## Concept: "Measure twice"
A remodeling crew lives inside construction drawings: sheets, dimension lines, callouts, the tape measure.
The product speaks that language.
- **CRM:** every view is a numbered drawing sheet (A-101 Pipeline, A-102 Today's calls, A-103 Estimate,
  A-104 Capture desk, A-105 Settings) and the chrome carries a title block like a real plan set.
  Money and counts are drawn as dimension strings (the value of each pipeline column sits on a dimension line).
- **Public site:** a house frame drawn in line work, stud by stud. The request form *builds* the house: every
  field completed adds a part of the frame (foundation → walls → roof → door → light in the window).

## Signature moments
1. **Site:** "Frame-up" — the hero house draws itself on load; the form progress completes the same frame.
2. **CRM:** pipeline as a drawing — dimension lines over each column with the column's dollar total, lead cards
   that can be dragged to the next stage (the stage change uses the existing `/api/leads/:id/stage` route).

## Style
Named direction: **Technical panel / HUD + Swiss grid** (estilos.md). Blueprint-night canvas with a faint drafting
grid, white line work, mono callouts, one hi-vis accent. Monumental condensed type for the brand (Santalarch).

## Palette
| Token | Night (default) | Drafting paper (light, CRM) | Meaning |
|---|---|---|---|
| bg | #0A1320 | #F5F7FA | canvas |
| surface | #0F1B2B | #FFFFFF | sheets |
| line | rgba(170,205,255,.11) | rgba(10,19,32,.10) | grid and rules |
| chalk | #CFE3FF | #1E3A5F | drawing lines |
| text | #EAF1F8 | #0A1320 | |
| **hi-vis** | #FF5B1F | #E2470B | the one action colour, hot leads |
| amber / blue | #FFC24B / #7FB5FF | | warm / cold leads |
| ok / danger | #3DDC97 / #FF5A5F | | won / lost |

## Type
- Display: **Big Shoulders Display** 700–800 (construction signage, condensed).
- UI: **IBM Plex Sans** 400/500/600. Numbers, sheet ids, callouts: **IBM Plex Mono**.

## Motion score
| Where | Device | Why |
|---|---|---|
| Site load | Frame draws (studs, then rafters), dimension lines extend, monumental name rises through a mask | signature |
| Site scroll | Services list as a sheet index with a callout that follows the hovered row; process 01–04 numbers on a tape that fills with scroll | reading order |
| Site form | House frame completes per field; submit stamps "IN THE PIPELINE" | signature |
| Chat widget | Panel unfolds from the button like a drawing sheet; typing dots; messages slide in | feels alive |
| CRM load | Logo draws, 3px hi-vis progress bar, skeleton columns | perceived speed |
| CRM pipeline | Dimension lines extend over columns, totals roll; drag a card, columns highlight as drop targets | signature |
| CRM actions | Buttons press; toast with drawn check; drawer slides in as a sheet | feels expensive |
| Keyboard | 1–5 jump to sheets, Esc closes drawer | pro tool |

All under `prefers-reduced-motion` collapse to instant states.

## Rules kept
No API or business-logic change. Same routes, same payloads. Custom SVG icons only, no emojis, no brown/cream,
no gradients behind text. Copy facts kept from the original (18 yrs, free site visit, Austin 787xx, project list);
photos to validate with the client (none were provided, so the site uses line drawings).

## References
Santalarch (monumental type over a visible grid), SPAN (dark premium home-services product), Raycast (dark canvas,
one owned accent), Linear (finish level only).
