# Release 14.1 — Consulting Cards & Footer Icon Contrast

Base source: GitHub `main` at `d75d8da3d3f1673ae6cbb6ef8f165d29f7e4acfa`.
Feature branch: `fix/consulting-cards-footer-icons`.

## Install
1. Extract this ZIP into the repository root (the folder containing `package.json`).
2. Run `node install-release-14.1.cjs` once from that root.
3. Run `node scripts/test-ui-icon-contrast.cjs`.
4. Review the diff in `app/layout.tsx`; only one stylesheet import should be added.

## Changes
- Gives the consulting process steps distinct charcoal card surfaces, visible borders, rounded corners, depth, readable typography, and a restrained gold top accent.
- Makes step icons clearer in their normal state and gives hover a bright gold badge with a dark glyph.
- Keeps existing consulting copy, IDs, anchors, booking CTA, editable content, icon mappings, and card order.
- Forces footer social glyphs to a high-contrast dark color on the existing gold buttons. This prevents public Icon Studio inline color settings from blending the glyph into the button. Brand artwork and admin settings are preserved.
- Respects reduced-motion preferences.
- No dependency, environment variable, Firestore schema, or migration changes.

## Files
- `app/ui-icon-contrast.css`
- `scripts/test-ui-icon-contrast.cjs`
- `install-release-14.1.cjs`
- `RELEASE-14.1-UI-ICON-REPAIR.md`

## Suggested regression commands
```bash
node scripts/test-ui-icon-contrast.cjs
node scripts/test-consulting.cjs
node scripts/test-footer-hierarchy.cjs
node scripts/test-smart-icons.cjs
node scripts/test-social-brand-icons.cjs
node scripts/test-universal-icon-studio.cjs
npx tsc --noEmit
npm run build
```

Social icons still require enabled, valid profile URLs in the existing site settings. This patch improves icon visibility; it does not invent missing profile links.

This is a source patch, not a claim that the full production audit has passed. Verify the Vercel preview, responsive rendering, form delivery, provider integrations, authenticated admin workflows, and production smoke tests before merging.
