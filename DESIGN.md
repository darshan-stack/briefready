# DESIGN — BriefReady

## Visual point of view
An editorial project desk: precise, calm, direct. The interface should feel like a well-typeset working document, not a generic AI chat or analytics dashboard. The serif display voice gives the product a recognisable editorial character; the task UI remains quietly functional.

## Typography
- Display and section titles: Georgia / Times New Roman system serif stack, normal weight, modest negative tracking.
- Product UI, form labels, metadata and controls: system sans-serif stack.
- Body prose: 16–18px with a readable 65–75 character measure.
- Do not use the display serif for controls, tiny labels or dense data.

## Color tokens
- Paper: `#F7F7F2`
- Surface: `#FFFFFF`
- Ink: `#1E2B28`
- Muted ink: `#52605A`
- Hairline: `#DCE2DC`
- Forest accent: `#245B4A`
- Forest hover: `#194838`
- Confirmed: `#176448`
- Unclear: `#865B12`
- Missing: `#9A3939`
- Focus: `#245B4A`

Status always includes text; color is never the only signal. Body and placeholder contrast must meet WCAG AA. Avoid pale text on saturated backgrounds.

## Composition
- Spacious document-like canvas with generous outer margins and clear section breaks.
- One primary task per screen: paste and analyse a request.
- Source evidence and generated output are visually paired.
- Full borders, subtle paper tints and understated shadows; no one-sided accent bars, nested cards, decorative gradients or glass.
- Responsive structure collapses to one column without hiding the original source or action controls.

## Interaction
- Controls need default, hover, focus, active, disabled, loading, error and success states.
- Keyboard-first navigation, visible focus, explicit labels, live announcements for async work.
- Motion is limited to short state feedback and respects reduced-motion preference.
- Empty states should show what to do next.
- All generated brief content remains editable before it is copied or downloaded.

## Icons
Lucide outline icons at consistent 18–20px sizes. No emoji or Unicode symbols as icons.

## Craft reference
Design implementation follows the principles in https://github.com/pbakaus/impeccable: product-specific UI, restrained color semantics, legible typography, complete states, keyboard and responsive quality. A later visual audit should inspect real rendered screenshots at desktop and mobile widths.
