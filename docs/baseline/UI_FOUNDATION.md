# Global Layout & UI Foundation (M01.7)

## Package
`@affluxa/ui` provides:
- Design tokens (`tokens.css`) consuming branding CSS variables
- Admin shell + navigation primitives aligned to `docs/05_UI_METRICS.md`
- Affiliate nav contract without Leads + `AffiliateShell` reference layout
- Loading / error / empty states
- Form field, table, dialog, button primitives

Expo affiliate shell/screens live in `apps/affiliate` (M05); see `docs/baseline/AFFILIATE_PORTAL.md`.

## Accessibility
- Navigation landmark on admin shell
- Dialog uses `role="dialog"` + `aria-modal`
- Loading uses `aria-live="polite"`; errors use `role="alert"`
- Tables require captions/headers

## Smoke
Admin dashboard renders `AdminShell` after auth. `pnpm --filter admin build` is the smoke/build gate.
