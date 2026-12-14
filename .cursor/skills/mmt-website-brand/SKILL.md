---
name: mmt-website-brand
description: >-
  Multimeter (mmt.dev) website brand tokens and logo-matched redesign rules.
  Use when editing website/, mmt.dev marketing pages, logo mark components,
  or aligning UI colors/fonts with Multimeter logos.
---

# Multimeter website brand

Site: **https://mmt.dev** · Code: `website/` in the multimeter monorepo.

## Logo source of truth

| Asset | Path | Role |
|-------|------|------|
| Gradient mark | `website/public/logo.svg` | Marketing favicon / nav |
| Flat black mark | `res/logo.svg` | Monochrome / print |
| React mark | `website/src/components/MultimeterLogoMark.tsx` | Must match `logo.svg` |

### Official gradient (`logo.svg`)

- Start: `#818cf8` (indigo)
- End: `#06b6d4` (cyan)
- Shape: rounded square “meter” glyph (not a letter M)

`MultimeterLogoMark` must use **only** this two-stop gradient — no pink/violet extensions.

## Visual direction

**Cool light instrument panel** — precision API measurement, not dark purple SaaS.

One-liner: light cool field, ink type, cyan as the action color, indigo only in the mark and sparse brand accents.

## Tokens (marketing)

```css
--font-display: 'Syne', sans-serif;          /* brand / headlines */
--font-sans: 'IBM Plex Sans', sans-serif;    /* body / UI */
--font-mono: 'IBM Plex Mono', ui-monospace, monospace;

--color-ink: #0b1220;
--color-muted: #5a6b7d;
--color-surface: #f3f6fb;       /* cool paper — not warm cream */
--color-surface-raised: #ffffff;
--color-surface-tint: #e8eef8;
--color-border: #d5dee9;

--color-primary: #0891b2;       /* cyan-600 — CTAs */
--color-primary-light: #06b6d4; /* logo cyan */
--color-primary-dark: #0e7490;
--color-brand-indigo: #818cf8;  /* logo indigo — mark / sparse accent */
--color-accent: #06b6d4;
```

Docs/code blocks may keep a dense dark panel *inside* light chrome. Do not
re-theme the whole marketing site dark to match code panels.

## Typography

- Brand word **Multimeter** in display font, weight 700–800
- Headlines: Syne; body: IBM Plex Sans
- Never Inter / Roboto / Arial as the marketing face

## Layout rules for mmt.dev

- Hero: **Multimeter** as brand signal + one claim + one support line + Install / Watch demo + full-bleed product illustration (`HeroIllustration` / screenshots)
- No “Apache 2.0” pill in the hero eyebrow slot — put license in a quiet line under CTAs or footer
- Features: avoid rainbow Lucide card grids; prefer short labeled rows or screenshot-led splits
- Primary buttons: solid cyan (`primary`), text white; secondary: ink outline on light
- Gradient text: only for a single emphasized word, using logo indigo→cyan — sparingly

## Anti-patterns specific to this repo

- Dark `#0f172a` + indigo glow orbs (`hero-glow`, `glow`)
- `gradient-text` as purple-only solid `#818cf8` without cyan end-stop
- Feature cards with per-tile rainbow `text-*-400` / `bg-*-400/10`
- Purple section eyebrows (`text-purple-400` + Sparkles)

## When changing brand

1. Update `logo.svg` / `MultimeterLogoMark` first
2. Sync `@theme` in `website/src/index.css`
3. Sweep `Navbar`, `Hero`, `Footer`, home `sections/*`, then secondary pages
4. Run `npm run compile` from repo root (or at least website `tsc` / build)
