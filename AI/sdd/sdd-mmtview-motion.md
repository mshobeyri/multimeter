# SDD: mmtview motion refinement

**Date:** 2026-12-30  
**Status:** Implemented  
**Scope:** Product UI motion in `mmtview/` (primary), VS Code sidebar HTML in `res/` (phase 6). Website marketing motion and generated HTML docs are out of scope for the first implementation.  
**Related:** [sdd-mmtview-ui-chrome.md](./sdd-mmtview-ui-chrome.md), [sdd-panel-responsiveness.md](./sdd-panel-responsiveness.md)

---

## Problem Statement

The custom editor UI feels abrupt in two opposite ways:

1. **Controls change size.** Hover, select, validate, and run sometimes grow or shrink a control. The split sash thickens, the body-error icon scales from zero width, the Send load disc pops in 8px larger than the pill, and active tabs grow a 1px underline while `transition: all` is on. Those size changes read as layout jitter, which is the opposite of a dense editor tool.
2. **New regions appear instantly.** Test and suite Overview boxes mount into the fixed stack as soon as a run starts (`TestTest.tsx`, `SuiteTest.tsx`). Reports, flow extra fields, popups, response status, and swipe-page content do the same. The eye sees a hard cut.

Current motion is also uneven. A few surfaces already fade (`FadePane`, tree-row actions, report copy). Most of the UI has no enter/leave. Timings, easings, and reduced-motion rules are local and incomplete. There is no shared motion vocabulary.

Cursor (and the VS Code workbench it inherits) is the reference: short, quiet, state-changing motion. Hover is a color or opacity change. Menus fade. Controls keep a stable hit area. Decorative loops, scale pops, and hover lifts stay out.

---

## Goals

- One **motion system** for `mmtview`: tokens, primitives, and rules that every panel uses.
- **Stable geometry** for interactive items. Hover, focus, select, run, and validate change paint, not width, height, font-size, or scale.
- **Quiet reveals** for content that currently pops in: Overview, reports, overlays, menus, tab bodies, swipe destinations.
- Refine the motion that already exists so it matches the same tokens and never animates control size.
- Honor VS Code reduce-motion: `body.vscode-reduce-motion` and `prefers-reduced-motion`.
- Keep the webview cheap: CSS first, no animation library, no layout-thrashing height loops on large trees.

## Non-goals

- A marketing motion language. `website/` hero enters, card lifts, and marquee loops stay on the site.
- Generated API docs (`res/doc-template.html`, `core/src/doc/docTemplate.ts`) in the first pass. Those surfaces use longer `all 0.3s` and slide-ins; they can adopt the same tokens later.
- Number-count tweens, chart draw-on, staggered card cascades, spring physics, or Framer Motion.
- Redesigning Overview cards, Send chrome, or suite trees. Motion only.
- Animating Monaco / YAML editor internals.
- Changing run/execution behavior. `flushSync` on test start stays; the Overview reveal is visual.

---

## Design principles

These rules are the acceptance bar. If a proposed animation violates one, it does not ship.

### 1. Controls keep their size

A button, tab, icon slot, tree row, sash hit area, or Send pill has one resting geometry. Hover, active, selected, invalid, and loading paint on top of that geometry.

Allowed paint: `color`, `background`, `border-color`, `opacity`, `box-shadow`.  
Not allowed on controls: `width`, `height`, `max-height`, `flex-basis`, `font-size`, `scale`, `translate` that changes the hit box.

The split sash is a control. It may change color on hover. It keeps a constant layout footprint.

### 2. Regions may appear; items inside them stay put

A new block (Overview, a report body, a menu) may occupy space that was empty. The block fades in. The cards, rows, and glyphs inside it do not scale up from 90% or grow from width 0.

Height reveal of a *region* is allowed only when the alternative is a hard layout jump that is worse than a short clip. Prefer opacity. Use a region clip (`grid-template-rows: 0fr → 1fr`) only for Overview and similar one-shot inserts, 120–160ms, never for per-row tree expand.

### 3. Motion is short and few

| Token | Duration | Use |
|---|---|---|
| `--mmt-motion-instant` | `0ms` | Reduce motion; drag collapse |
| `--mmt-motion-fast` | `80ms` | Hover/focus paint, chevron rotate |
| `--mmt-motion-base` | `120ms` | Fade in/out, overlay, popup |
| `--mmt-motion-nav` | `160ms` | Swipe track, FadePane swap (one way) |

Easing: `--mmt-ease: cubic-bezier(0.2, 0, 0, 1)` for enters and most transitions. `--mmt-ease-exit: cubic-bezier(0.4, 0, 1, 1)` for exits. No bounce, no overshoot.

Nothing in the product chrome lasts longer than 200ms except progress loops (spinner, load disc rotator). Those loops stop under reduce motion and become a static icon.

### 4. Opacity is the default enter

New content: opacity 0 → 1 over `--mmt-motion-base`. Overlay menus may add `translateY(4px)` → `0`. That 4px is paint, not a size change. History’s current 8px drawer slide is the upper bound; product chrome stays at 4px.

### 5. One vocabulary, not per-panel inventions

Panels declare *what* appeared. They do not invent durations. Shared primitives:

| Primitive | Job |
|---|---|
| `FadeIn` | Mount a region with opacity (optional 4px rise). Unmount after fade-out when asked. |
| `FadePane` | Already exists. Shorten, honor reduce motion in JS, reuse outside the API tester. |
| `Presence` | Keep a node mounted through exit fade (menus, overlays, Connect). |
| CSS classes | `.mmt-fade-in`, `.mmt-popup`, `.mmt-chevron`, `.mmt-hover-paint` |

### 6. Reduced motion is a first-class path

When motion is reduced:

- All transitions and keyframe animations become instant.
- JS helpers (`FadePane`, `Presence`) skip delays and swap immediately.
- Spinners become a static loading glyph (or a static arc). The sandbox neon frame stays frozen.
- Color and opacity *end states* still apply. Hover still highlights. Reduced motion is not “no feedback.”

Signals to honor, both:

1. `document.body.classList.contains('vscode-reduce-motion')` — VS Code/Cursor webview contract (`workbench.reduceMotion`).
2. `@media (prefers-reduced-motion: reduce)` — OS preference if the webview runtime exposes it.

A small helper sets `html.mmt-reduce-motion` from both signals so CSS and JS share one flag. Today the code only covers a few `prefers-reduced-motion` islands and ignores `vscode-reduce-motion` entirely.

---

## Current inventory

Styles load from `mmtview/src/App.css` → `styles/{base,forms,panels,apitest,features}.css`. There is no shared duration token. The only motion variables are `--apitest-fade-ms` and `--sandbox-neon-angle`.

### Size-changing motion (must go or be recast)

| Where | What happens today | Why it fails principle 1 |
|---|---|---|
| `base.css` `.Resizer` | Hover/active animates width or height 1px → 4px over 100ms. Margins try to keep a 4px footprint. | The sash still *looks* like it grows. The hit area should be constant; only color should change. |
| `apitest.css` `.bodyview-header-error` | Width 0 → 16px, `scale(0.7)` → `1`, 140ms. | Icon grows and shoves neighboring tools. |
| `SendButton.tsx` | After 50ms a 36px disc mounts over a 28px pill. Comment: “no size animation.” | The control visually jumps size. Fade the disc; do not pop a larger circle. |
| `base.css` `.tab-button` / `.tab-button-small` | `transition: all 0.2s`. Active state adds `border-bottom: 1px`. | Underline changes box size. `all` also interpolates unexpected properties. |
| `apitest.css` `.tree-view-box` | `max-height: 48px` → `.active { max-height: none }` with `transition: max-height 0.25s`. | CSS cannot interpolate to `none`, so expand snaps; collapse is the only half that might move. Drag start forces `max-height: 48px !important`. |
| `TestFlowBox.tsx` | Textarea `height: expanded ? 400 : 24`. | Instant 376px jump. Region reveal, not a control, but still a hard size cut. |
| `TabBar.tsx` | `ResizeObserver` drops labels under ~350px. | Necessary for narrow panels; keep as a breakpoint, not a tween. Do not animate tab width. |
| `OverviewBoxes.tsx` | `ResizeObserver` switches 4 / 2 / 1 columns at 560px / 340px. | Instant reflow of card *layout*. Accept as responsive layout, not an animation. Do not tween grid columns. |
| `features.css` `.notype-type-icon-btn` | Hover `translateY(-1px)`. | Lift, not size, but it is the same family of “item moves under the cursor.” |

### Instant mounts (need a quiet reveal)

| Surface | Evidence | Today |
|---|---|---|
| Test Overview | `test/TestTest.tsx` `{overviewStats && <OverviewBoxes />}` | Pops in when run starts; pushes the step report. |
| Suite Overview | `suite/test/SuiteTest.tsx` same pattern | Same jump. |
| Load-test Overview | `LoadOverviewBoxes` mounts once `fixedMeta` exists | Present from first paint of the run page; live values still snap. |
| Test step reports | `TestStepReportPanel` | Steps append with no fade. |
| Suite row reports | `SuiteTestFileItem.tsx` `shouldShowReports && …` | Full report body inserts under a ~48px row. |
| Report tree expand | `report/ReportPanel.tsx` | Children and steps mount instantly. |
| Report step details | `TestStepReportPanel.tsx` `isDetailsExpanded &&` | Details body appears instantly. |
| Flow extra fields | `TestHttp`, `TestCheck`, `TestJudge`, `TestIf`, `TestFlowBox` | Fields mount; box jumps to full height. |
| Test edit tabs | `TestPanel.tsx` overview / flow / code | Unmount/remount, no `FadePane`. |
| Swipe destinations | Edit/flow pages mount only when current (`TestPanel`, `SuitePanel`, …) | Track slides 180ms; destination content can pop in mid-slide. |
| Popups and tips | `PopupMenu`, Send menu, `RequestModeDrawer`, YAML/unsaved warnings, tree tips | Mount at full opacity. |
| Response overlay / status | `ApiResponsePane.tsx`, `NoResponseYet` | Overlay and duration/status appear instantly. |
| Connect | WebSocket Connect/Disconnect live in the Send more menu | No dedicated Connect button next to Send. |
| YAML error dim | `panels.css` | Overlay appears instantly. |
| Doc elements | `DocElementsDrawer.tsx` | API details mount instantly. Chevrons are `▼`/`▶` characters. |
| Judge engine fields | chevron-up/down swap | Instant glyph swap. |

### Motion that already exists (refine, do not throw away)

| Surface | Today | Target |
|---|---|---|
| API request/response tabs | `FadePane` 100ms out, swap, 100ms in. Parent pins height. | Keep the pin. One 120ms crossfade or 80ms out + 80ms in. Reduce-motion skips the wait. |
| `.split-host` | `mmt-ui-fade-in` 200ms with a 50ms hold at 0 | 120ms opacity, no hold. |
| Tree row actions / report copy | Opacity 0.16s | `--mmt-motion-fast` (80ms). Already the right idea: actions stay in layout. |
| Swipe track | `transform` 180ms ease | `--mmt-motion-nav` (160ms), `--mmt-ease`. Snap under reduce motion. |
| Hover row actions pattern | Opacity, no layout shift | Copy this pattern to `.api-selector-save` (today `display: none` → `flex`). |
| Send / Connect color | 0.5s / 0.2s inline transitions | 80–120ms tokens. 0.5s is slow for this UI. |
| Sandbox neon frame | 28s infinite spin | Keep as the one decorative loop; freeze under reduce motion (already partly done). |
| Codicon / Send spinner | 1s loading spin | Keep; static under reduce motion. |
| History drawer (`res/history.html`) | `drawerOpen` 180ms, 8px rise; chevron rotate 200ms | Closest existing sibling to the target language. Align tokens; drop rise to 4px. |
| Environment focus flash | `env-row-flush` 0.9s | Too long. 120–200ms opacity, or a static highlight. |
| Connections pulse | 1s infinite opacity | Allowed as a connecting indicator; stop under reduce motion (hold full opacity). |
| Start progress bar | `width` 0.25s | Progress fill is a region, not a control. Keep width tween; cap at 160ms; instant under reduce motion. |

### Reduced motion today

Covered only in scattered CSS: report copy, tree-row actions, body-error icon, FadePane opacity, sandbox neon, split-host fade. Swipe, sash, tabs, Send, Connect, popups, and codicon spin are uncovered. `FadePane` still waits `durationMs` when CSS has forced opacity to 1, so reduce-motion currently delays the swap instead of skipping it. `vscode-reduce-motion` is unused anywhere in the repo.

---

## Target motion language

### Tokens (`mmtview/src/styles/base.css` `:root`)

```css
:root {
  --mmt-motion-instant: 0ms;
  --mmt-motion-fast: 80ms;
  --mmt-motion-base: 120ms;
  --mmt-motion-nav: 160ms;
  --mmt-ease: cubic-bezier(0.2, 0, 0, 1);
  --mmt-ease-exit: cubic-bezier(0.4, 0, 1, 1);
}
```

Replace every local `0.2s`, `0.16s`, `140ms`, `180ms`, `0.5s` in product chrome with these tokens. `transition: all` is banned; list properties.

Global reduce-motion override (one rule, not one per selector):

```css
html.mmt-reduce-motion *,
html.mmt-reduce-motion *::before,
html.mmt-reduce-motion *::after {
  animation-duration: 0.01ms !important;
  animation-iteration-count: 1 !important;
  transition-duration: 0.01ms !important;
  scroll-behavior: auto !important;
}
```

Pair with the media query so the preference works even before the body-class helper runs. Spinners under reduce motion: `animation: none` and a static glyph.

### Shared primitives

**`useReduceMotion()`** — `mmtview/src/shared/reduceMotion.ts`. Reads `vscode-reduce-motion`, `prefers-reduced-motion`, and a `MutationObserver` on `document.body`. Toggles `html.mmt-reduce-motion`. `FadePane` and `Presence` call this so JS delays match CSS.

**`FadeIn`** — wrap a newly mounted region. Default: opacity only, `--mmt-motion-base`. Optional `rise` for overlays (4px). Does not animate height.

**`Presence`** — `open` boolean. Mounts, fades in, fades out, then unmounts. Used by popups, Connect, response overlay, YAML dim.

**`FadePane`** — keep. Changes:

- Default duration `--mmt-motion-base`.
- On reduce motion, swap immediately (`durationMs = 0`).
- Move the CSS from `.apitest-fade-pane` to a shared `.mmt-fade-pane` so Test/Suite/Mock/Doc/Env edit tabs can use it. Keep the API tester height pin.

**Chevron** — `TreeChevron` always renders `codicon-chevron-right` and rotates 90° over `--mmt-motion-fast` when open. Same treatment for report chevrons, doc `▶`/`▼`, and judge up/down swaps.

### Region reveal vs reserved space (Overview)

Two valid treatments. **Pick A for test/suite run pages.**

**A. Reveal on first run (recommended).** Keep Overview unmounted until there is run state, so the idle page stays short. Wrap with `FadeIn`. Optionally pair with a one-shot region clip so the report stack eases down instead of jumping. The four cards themselves stay at final size the whole time. Numbers update in place with no tween.

**B. Always reserve Overview.** Show the four boxes at zeros / dashes before any run. Layout never jumps. This is the most size-stable option, and it changes the idle UI. Use it only if A still feels jumpy after the fade.

Load-test Overview already uses B (boxes are there once the page has items). Fade live value changes only if a value *block* swaps; ticking duration stays instant.

### Hover and select (stable hit area)

| Control | Hover / select |
|---|---|
| Buttons, action buttons | Background and/or opacity, 80ms. `.action-button` today jumps opacity with no transition — add the token. |
| Tabs | Opacity and color, 80ms. Underline is a `box-shadow: inset 0 -1px 0` (or a reserved 1px transparent border), never a newly added `border-bottom`. |
| Tree rows | Background. Actions fade opacity (already). Labels fade opacity with the same 80ms (today instant `opacity: 0.8`). |
| Sash | Constant 4px hit area, 1px visible rule via a pseudo-element. Hover/active recolors the rule. No width/height tween. |
| Body error icon | Slot is always 16px. Icon opacity 0 → 1. No width, no scale. |
| Send loading | Disc is the same footprint as the pill, or a ring that fades opacity in. The 36px pop-in goes away. Color still eases, at `--mmt-motion-base`, not 0.5s. |
| Notype type icons | Hover background/opacity. Remove `translateY(-1px)`. |
| API selector save | Same as tree-row actions: always in layout, opacity 0 until hover/focus. |

### Expand / collapse

Tree and report expand stay **instant in height**, matching VS Code lists. Adding a height animation on every suite row is expensive and fights `react-complex-tree`. What we add:

- Chevron rotate.
- Inner report/details body `FadeIn` (opacity only). The row still opens immediately; the content does not hard-cut.

Flow step boxes: drop the broken `max-height` transition. Expand is instant. Extra fields and the JS textarea `FadeIn`. Drag collapse stays instant (`--mmt-motion-instant`) because the tree needs uniform row height while dragging.

### Navigation

- **Swipe:** keep the track translate. Duration `--mmt-motion-nav`. Keep the destination page mounted after first visit (or keep it mounted while the track is moving) so content does not pop in on an empty page.
- **Edit tabs** (Test Overview/Flow/Code, Suite, Load, Mock, Doc, Environment): `FadePane`, same as the API tester.
- **Request/response stacked ↔ side-by-side:** layout change stays instant. Do not animate SplitPane direction.

### Overlays

Menus, kebab, mode list, Send menu, unsaved/YAML popups, hover tips: `Presence` with opacity + 4px rise, 120ms. Tips keep the 280ms delay; the tip itself fades. No scale-from-center.

### Run and network status

- Running row glyph may stay a static `play-circle`. A spinner on every running suite row is noisy. Hierarchy load already spins; that is enough.
- Response overlay: `Presence` fade. In-flight dim uses opacity, not a hard swap.
- Duration and status chips `FadeIn` on first appearance, then update in place.
- Connections “connecting” pulse may stay; reduce motion holds a solid dot.

---

## Implementation order

Each phase is a small, reviewable slice. Compile after each coding slice.

### Phase 1 — Tokens and reduce motion

- Add tokens to `base.css`.
- Add `reduceMotion.ts`; set `html.mmt-reduce-motion`.
- Global reduce-motion CSS.
- Point existing transitions at tokens. Stop using `transition: all`.
- `FadePane` skips delay when reduced.

**Done when:** toggling `workbench.reduceMotion` (or OS reduce motion) freezes product chrome, and a screenshot of idle UI is unchanged.

### Phase 2 — Stop control size animation

- Sash: constant footprint, color only.
- Body error icon: reserved 16px slot, opacity only.
- Tabs: reserved underline, no `all`.
- Send load disc: no size pop; fade the loading treatment.
- Notype hover lift removed.
- `.api-selector-save` opacity instead of `display`.
- `.action-button` and tree labels get 80ms opacity/color.

**Done when:** hovering sash, tabs, Send, body validation, and tree rows never changes a control’s width or height.

### Phase 3 — Overview and run results

- `FadeIn` around test and suite `OverviewBoxes`.
- Optional region clip if the report stack jump is still harsh.
- First-seen step reports and response status fade in.
- Suite/report expanded bodies fade in; height stays instant.
- Response overlay `Presence`.

**Done when:** starting a test or suite no longer hard-cuts Overview into the stack, and the Overview cards never scale.

### Phase 4 — Tabs, swipe, edit pages

- Shared `FadePane` on Test/Suite/Load/Mock/Doc/Environment edit tabs.
- Swipe duration token + keep destination mounted during the slide.
- `split-host` fade uses the base token, no 50ms hold.

**Done when:** switching Overview/Flow/Code and swiping to Edit feel like the API tester tabs, without empty destination frames.

### Phase 5 — Overlays, chevrons, leftover pops

- `Presence` for PopupMenu, Send menu, mode menu, warnings, tips.
- `TreeChevron` rotate; report/doc/judge chevrons match.
- WebSocket Connect/Disconnect sit in the Send more menu (no dedicated Connect button).
- Flow extra fields `FadeIn`; remove `max-height` transition on `.tree-view-box`.
- YAML error dim fade.

**Done when:** opening a menu or expanding a tree node shows chevron/content motion and no control resize.

### Phase 6 — Sidebar HTML (`res/`)

- Copy tokens into `res/common.css`.
- History drawer: 4px rise, shared duration, reduce motion.
- Environment flush: shorter.
- Connections pulse: reduce motion.
- Start progress: token duration.

**Done when:** sidebars follow the same reduce-motion flag and no longer use one-off 0.9s or 8px slides.

---

## File layout

```
mmtview/src/styles/base.css          # tokens + reduce-motion override
mmtview/src/shared/reduceMotion.ts   # body class + media query
mmtview/src/components/FadeIn.tsx
mmtview/src/components/Presence.tsx
mmtview/src/components/FadePane.tsx  # generalized
mmtview/src/components/TreeChevron.tsx
res/common.css                       # phase 6 tokens
```

Call sites stay in the panels that already mount the content (`TestTest`, `SuiteTest`, `TestPanel`, `PopupMenu`, `ApiResponsePane`, …). No new global animation store.

---

## UX rules (checklist)

- Hover never moves or resizes a control.
- Active tab underline does not change tab height.
- Overview cards appear at full size and fade; they do not grow.
- Expand/collapse of trees is instant in height; chevron and inner fade carry the motion.
- Menus fade; they do not scale.
- Durations come from tokens.
- Reduce motion is instant, with the same end state.
- Spinners are the only loops, and they stop when motion is reduced.
- Narrow-panel breakpoints (icon-only tabs, Overview 1/2/4 columns) stay instant reflows. Those are layout, not animation.

---

## Success criteria

- Test and suite Overview no longer appear as a hard cut.
- No interactive item changes width, height, or scale on hover, select, validate, or run.
- Existing fades (API tabs, tree actions, split-host) use the shared tokens.
- Test/Suite/Mock/Doc/Env tab bodies use the same fade as the API tester.
- Popups and the response overlay fade.
- `body.vscode-reduce-motion` and `prefers-reduced-motion` both disable motion, including `FadePane` JS waits.
- Idle layout, density, and VS Code theme tokens are unchanged.
- `npm run compile --silent` is clean after each implementation phase.

## Out of scope follow-ups

- Generated HTML docs (`doc-template`) motion pass.
- Website motion (already has its own reduced-motion rules).
- Optional Overview reserved-space (treatment B) if product later wants zeros visible before the first run.
- Load-test chart enter animation.
- Flowchart node/edge motion (`animated: false` today; leave it).

## Open decisions

Resolved for this implementation:

1. **Overview treatment A.** Test and suite Overview stay unmounted until a run, then `FadeIn` with a one-shot region clip. Cards stay at full size.
2. **Send loading treatment.** A same-size ring fades in on the pill. The 36px pop-in is gone.
3. **Phase 6 timing.** Sidebar HTML shipped with phases 1–5.
