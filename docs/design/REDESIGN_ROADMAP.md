# Affluxa "Sunset" redesign roadmap

Visual reference: the **Affluxa** Claude Design System (tokens v2 — Sunset light / Dusk dark,
Fraunces + Manrope + JetBrains Mono, coral / amber / plum). Ported into `@affluxa/ui`:

- `packages/ui/src/tokens.css` — palette, type stacks, space, radius and shadow tokens; `--brand-*`
  white-label slots feed the palette; legacy `--affluxa-*` names are aliased until every page moves.
- `packages/ui/src/components.css` (`@affluxa/ui/styles.css`) — component classes (`afx-*`).
- Components: `Button`, `ButtonLink`, `Badge`, `TextField`, `Card`, `KeyValueList`, `StatCard`,
  `DataTable`, `DialogFrame`, `LoadingState`, `ErrorState`, `EmptyState`, `PageHeader`, `Mark`,
  `AdminShell`, `AffiliateShell`.

## Rules for every page

1. One page per PR. Change markup and styling only: no changes to server actions, API routes,
   services, Supabase queries, permissions or redirects.
2. Pass `activeHref` to `AdminShell` (plus `user` and the sign-out form in `topbarActions`).
3. Replace inline `style={{…}}` and the `--affluxa-*` / legacy variables with `@affluxa/ui` components and tokens.
4. One coral element per screen (the primary action or the highlighted metric).
5. Money shows its currency (`formatMoney` in `apps/admin/src/lib/format.ts`); ids use `afx-mono`.
6. Check at 1440, 960 and 390 px wide: tables scroll inside their card, actions wrap.

## Phases

| # | Scope | Pages / files | Status |
|---|-------|---------------|--------|
| 0 | Foundation | tokens, component CSS, fonts, `AdminShell` (grouped sidebar, topbar, user card, mobile nav), `PageHeader`, states, `DataTable`, `StatCard` | **This PR** |
| 1 | Dashboard | `/dashboard` | **This PR** |
| 2 | Auth | `/login`, `/reset-password` (`auth.module.css`, `auth-form.tsx`) | Next |
| 3 | Partners | `/affiliates`, `/affiliates/new`, `/affiliates/[id]`, `/assignments`, `/assignments/new` | |
| 4 | Campaigns | `/campaigns`, `/campaigns/new`, `/campaigns/[id]`, `/landing-pages` (+ new, [id]), `/campaign-parameters` | |
| 5 | Traffic | `/leads`, `/leads/[id]`, `/rotators` (+ new, [id]), `/tracking-links`, `/postbacks` | |
| 6 | Messaging | `/whatsapp`, `/notification-logs` | |
| 7 | Finance | `/invoices`, `/invoices/[id]`, `/payments` | |
| 8 | Insight & platform | `/reports`, `/integrations` (+ new, [id]), `/audit-logs`, `/system` (nav item, page not built yet) | |
| 9 | Affiliate app (Expo) | Dashboard, Links, Postbacks, Notifications, Invoices, Profile, Login screens — map tokens to React Native styles | |
| 10 | Clean-up | Remove legacy aliases from `tokens.css` and `globals.css`; optional Dusk theme toggle | |

Shared forms (`affiliate-form`, `campaign-form`, `integration-form`, `landing-page-form`,
`url-macro-hints`, `confirm-submit-button`) move with the first page that uses them.
