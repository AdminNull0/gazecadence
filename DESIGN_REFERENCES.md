# DESIGN_REFERENCES.md — GazeCadence (Section 0 Reference-Driven Design Gate)

## Gallery References Inspected
1. **Siiimple** (`https://siiimple.com`) — Warm editorial paper restraint: generous breathing room, calm ivory ground, high-contrast charcoal typography, and quiet `1px` structural hairlines instead of blurred shadows.
2. **Site Inspire** (`https://www.siteinspire.com`) — Asymmetric reading-column hierarchy paired with a slim persistent navigation rail and understated tabular telemetry metadata.
3. **Apple HIG (Accessibility & Reading)** — Dynamic typography scaling, clear `≥ 44×44 px` hit targets, crisp `:focus-visible` outlines, non-punitive visual comfort prompts, and explicit camera-permission transparency.

## Chosen Visual Direction: **Warm Editorial Paper / Swiss Ergonomics**
- Distinct from dark neon dashboards and navy+teal templates: **warm ivory paper** (`oklch(0.98 0.008 82)`), **parchment side rails** (`oklch(0.955 0.011 80)`), **deep espresso-charcoal ink** (`oklch(0.20 0.016 55)`), **single refined botanical-emerald accent** (`oklch(0.42 0.11 162)`), and **warm ochre comfort cue** (`oklch(0.58 0.14 64)`).
- Subtle progressive warmth shift when the Comfort Engine transitions from `standard` → `relaxed` → `rest-suggested` (driven via CSS custom properties).

## Craft Patterns Applied (8 of 16)
1. Layered tonal OKLCH surfaces with zero drop shadows (`1px` hue-tinted hairlines).
2. Asymmetric 3-pane editorial workspace (`248px` chapter rail · fluid reading stage · `312px` signal/comfort rail).
3. Continuous hairline section dividers + numbered chapter indices (`01`..`05`).
4. `font-variant-numeric: tabular-nums` across all pulse, HRV, breathing, blink, and timer readouts.
5. Header-integrated controls (hands-free toggle, focus-line toggle, comfort tier badge, privacy pill).
6. Concentric nested radii (`panel 10px` → `card 8px` → `control 6px`).
7. Domain-authentic signature micro-interaction: live SVG double-blink confirmation ring + GPU-composited (`transform`/`opacity`) breathing trace pulse.
8. Strict CSS Logical Properties (`margin-inline`, `padding-block`, `inset-inline-start`, `text-align: start`) + `prefers-reduced-motion` support.
