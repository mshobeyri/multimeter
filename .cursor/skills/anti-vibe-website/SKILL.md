---
name: anti-vibe-website
description: >-
  Redesigns marketing sites so they do not look like generic AI/vibe-coded
  landings. Use when redesigning a website, landing page, or marketing UI to
  feel designed, brand-led, and non-template — especially when the user says
  vibe-coded, AI-looking, generic SaaS, or "match the logo."
---

# Anti-vibe website redesign

## Goal

Ship a first viewport and section system that reads as a real brand, not a
Tailwind/AI starter.

## Hard rules (always)

1. **One composition** — First viewport is one scene, not a dashboard.
2. **Brand first** — Product/brand name is hero-level. Strip the nav and the
   page must still be recognizable as this brand.
3. **Hero budget** — Brand, one headline, one short support line, one CTA
   group, one dominant product/atmosphere visual. No stats strips, schedules,
   pill clusters, or secondary promos in the first viewport.
4. **Full-bleed hero visual** — Dominant edge-to-edge plane or background.
   No inset hero cards, side-panel heroes, or floating collage blocks unless
   the existing design system requires it.
5. **No hero overlays** — No floating badges, stickers, or info chips on
   media.
6. **Cards are interaction-only** — Default: no cards. Never in the hero.
   If removing border/shadow/radius/background does not hurt understanding,
   remove it.
7. **One job per section** — One purpose, one headline, usually one short
   support sentence.
8. **Expressive type** — No Inter, Roboto, Arial, or system-ui as the brand
   face. Pair a distinctive display with a readable body.
9. **Atmosphere** — Avoid flat single-color fills. Use gradients, imagery, or
   subtle structure tied to the product.
10. **Motion** — 2–3 intentional motions for hierarchy/presence, not noise.

## Ban list (AI defaults)

Do **not** ship these unless the brand assets force a controlled echo:

- Purple-on-white or purple→indigo SaaS gradients as the page theme
- Warm cream `#F4F1EA` + terracotta + high-contrast serif starter look
- Broadsheet hairline / zero-radius newspaper columns
- Default dark slate + indigo glow orb landings
- Glow blobs, multi-layer shadows, rounded-full marketing pills
- Rainbow Lucide icon grids ("everything you need" feature cards)
- Eyebrow + gradient keyword + three CTAs + floating badges

## Process

1. Read brand assets first (logo SVG/PNG, existing mark components).
2. Extract 2–4 true brand colors; pick **one** CTA color; keep the rest for
   accents and the mark.
3. Choose a clear visual direction in one sentence (e.g. "cool light
   instrument panel for API measurement").
4. Rewrite tokens (`@theme` / CSS variables) before restyling components.
5. Redesign hero → nav/footer chrome → home sections → secondary pages.
6. De-card feature walls into lists, split layouts, or product screenshots.
7. Check desktop and mobile first viewport.

## Output checklist

- [ ] Logo colors drive accents; page does not drown in purple glow
- [ ] Brand wordmark/name readable as hero signal
- [ ] No Inter/system default stack for marketing
- [ ] Feature section is not a rainbow icon card grid
- [ ] Docs/code panels can stay denser; marketing chrome stays brand-led
