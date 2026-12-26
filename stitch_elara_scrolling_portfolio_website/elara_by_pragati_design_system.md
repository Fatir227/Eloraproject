---
name: "Elara by Pragati"
description: "Warm editorial luxury jewellery storefront pairing Cormorant Garamond serif typography with espresso brown, antique gold, and ivory sand surfaces."
---

## Overview

Elara by Pragati is an editorial, warm-minimalist demi-fine jewellery storefront. The interface evokes quiet luxury and tactile warmth: generous ivory-cream whitespace, crisp hairline dividers, sharp rectangular buttons, and high-contrast serif headlines with italic gold accents. Designed for effortless browsing across desktop and mobile, it pairs editorial storytelling with scannable product grids, interactive seasonal edits, and community reviews.

## Colors

The palette is anchored in deep espresso brown (`#432A15`) for primary actions, typography, and the footer, set against warm ivory (`#FAF5EB`) and sun-warmed sand (`#F2E4CE`) surfaces. Antique gold (`#A67C3D`) acts as the signature accent for italic display emphasis, active navigation underlines, and star ratings, while terracotta (`#963A2A`) marks percentage discounts.

```yaml
colors:
  accent: "#A67C3D"
  accent-bright: "#D2A360"
  badge-bg: "#523B26"
  badge-text: "#FAF5EB"
  light:
    primary: "#432A15"
    on-primary: "#FFFFFF"
    primary-container: "#F2E4CE"
    on-primary-container: "#432A15"
    secondary: "#7C571B"
    on-secondary: "#FFFFFF"
    secondary-container: "#FFEEDC"
    on-secondary-container: "#442B00"
    error: "#963A2A"
    on-error: "#FFFFFF"
    surface: "#FAF5EB"
    surface-container-lowest: "#FFFDF9"
    surface-container-low: "#F8F3E9"
    surface-container: "#F2E4CE"
    surface-container-high: "#EAE0CE"
    on-surface: "#432A15"
    on-surface-variant: "#6E553D"
    outline: "#81756C"
    outline-variant: "#E4D5BE"
    inverse-surface: "#3D2612"
    inverse-on-surface: "#FAF5EB"
    inverse-primary: "#D2A360"
  dark:
    primary: "#E7BFA1"
    on-primary: "#442B16"
    primary-container: "#432A15"
    on-primary-container: "#FFEEDC"
    secondary: "#F0BE78"
    on-secondary: "#442B00"
    secondary-container: "#614003"
    on-secondary-container: "#FFEEDC"
    error: "#FFB4AB"
    on-error: "#690005"
    surface: "#14130E"
    surface-container-lowest: "#0F0E09"
    surface-container-low: "#1D1C16"
    surface-container: "#21201A"
    surface-container-high: "#2B2A24"
    on-surface: "#E7E2D8"
    on-surface-variant: "#D3C4BA"
    outline: "#9C8E85"
    outline-variant: "#4F453D"
    inverse-surface: "#E7E2D8"
    inverse-on-surface: "#32302A"
    inverse-primary: "#77583F"
```

## Typography

**Cormorant Garamond** brings editorial poise to display titles, section headings, product names, and the brand wordmark, using italic styling in antique gold for expressive phrases. **PT Sans** handles all UI navigation, search inputs, product metadata, prices, and body copy with crisp legibility at small sizes. **PT Mono** is reserved for tabular SKU/order figures if needed.

```yaml
typography:
  display-lg:
    fontFamily: "Cormorant Garamond"
    fontSize: 56px
    fontWeight: 500
    lineHeight: 62px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Cormorant Garamond"
    fontSize: 32px
    fontWeight: 500
    lineHeight: 38px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Cormorant Garamond"
    fontSize: 40px
    fontWeight: 500
    lineHeight: 46px
    letterSpacing: -0.25px
  headline-lg-mobile:
    fontFamily: "Cormorant Garamond"
    fontSize: 28px
    fontWeight: 500
    lineHeight: 34px
    letterSpacing: 0px
  headline-md:
    fontFamily: "Cormorant Garamond"
    fontSize: 28px
    fontWeight: 500
    lineHeight: 34px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Cormorant Garamond"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Cormorant Garamond"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  body-lg:
    fontFamily: "PT Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 26px
    letterSpacing: 0px
  body-md:
    fontFamily: "PT Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 22px
    letterSpacing: 0px
  body-sm:
    fontFamily: "PT Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.2px
  label-lg:
    fontFamily: "PT Sans"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 1.8px
  label-md:
    fontFamily: "PT Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 14px
    letterSpacing: 1.6px
  label-sm:
    fontFamily: "PT Sans"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 12px
    letterSpacing: 1.4px
```

## Layout & Spacing

Desktop uses a centered `1280px` max-width container with `32px` horizontal padding and generous `64px`–`80px` vertical section rhythm, while full-bleed split sections (Hero and About) span edge-to-edge on a 2-column 50/50 grid. Mobile (`390px`) stacks split sections vertically, collapses 4-column product grids to 2 columns with `12px`–`16px` gaps, and keeps a compact sticky header with `16px` horizontal padding.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 64px
  page-margin: 20px
```

## Elevation & Depth

Hierarchy is flat and editorial, relying on **tonal surface shifts** (`#FAF5EB` ivory ground, `#FFFDF9` card surface, `#F2E4CE` sand highlights) and **1px hairline borders** (`#E4D5BE`) rather than drop shadows. Interactive overlays like Quick View bars use crisp white surfaces with subtle opacity.

## Shapes

The system contrasts **sharp architectural rectangles** (`0px`–`2px` radius) for primary CTA buttons, product cards, review cards, and form inputs with **full pills** (`9999px`) for the search bar, category oval portraits, product status badges, and icon counters.

```yaml
rounded:
  none: 0px
  sm: 2px
  DEFAULT: 4px
  md: 8px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Interactions are crisp and understated: button fills, border highlights, and quick-view bars transition in `180ms` with `ease-out`. Nothing bounces or loops decoratively, and all transitions respect `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 180ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Warm, understated, intimate, and refined—never pushy or discount-heavy.
- **Capitalisation:** Display headings use sentence or title case with selective italic emphasis; eyebrows, nav links, category tags, and CTA buttons use tracked uppercase.
- **Currency & numbers:** Indian Rupee (`₹`) with comma grouping (`₹1,299`) and `tabular-nums` on all prices and counts.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
